import { Prisma, type AvailabilityStatus, type DayOfWeek } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/error";
import type { AuthUser } from "../../types/auth";
import { DAILY_PERIOD_COUNT, findSchedulePeriod, periodByNumber, SCHEDULE_DAYS } from "./scheduling.grid";
import { autoSchedule, splitHours, validatePlacement, type PlacedSlot, type SchedulerBlock, type SchedulerResult } from "./scheduling.scheduler";
import type {
  AutoFillInput,
  AvailabilitySlotInput,
  CreateScheduleSlotInput,
  SetAvailabilityInput
} from "./scheduling.schema";

const PLAN_NAME = "Default Schedule";

const slotInclude = {
  classroom: { select: { id: true, name: true } },
  course: {
    select: {
      id: true,
      name: true,
      teachers: {
        select: {
          teacher: { select: { id: true, fullName: true } }
        }
      }
    }
  }
} satisfies Prisma.ScheduleSlotInclude;

type ScheduleSlotWithRelations = Prisma.ScheduleSlotGetPayload<{
  include: typeof slotInclude;
}>;

const slotIncludeForConflicts = {
  course: {
    select: {
      teachers: { select: { teacherId: true } }
    }
  }
} satisfies Prisma.ScheduleSlotInclude;

type ConflictSlot = Prisma.ScheduleSlotGetPayload<{
  include: typeof slotIncludeForConflicts;
}>;

function toAvailabilitySlot(row: {
  id: string;
  teacherId: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  status: AvailabilityStatus;
}) {
  return {
    id: row.id,
    teacherId: row.teacherId,
    dayOfWeek: row.dayOfWeek,
    startTime: row.startTime,
    endTime: row.endTime,
    status: row.status
  };
}

export function toScheduleSlot(slot: ScheduleSlotWithRelations) {
  return {
    id: slot.id,
    classroomId: slot.classroomId,
    classroomName: slot.classroom.name,
    courseId: slot.courseId,
    courseName: slot.course?.name ?? null,
    teachers:
      slot.course?.teachers.map((assignment) => ({
        id: assignment.teacher.id,
        fullName: assignment.teacher.fullName
      })) ?? [],
    dayOfWeek: slot.dayOfWeek,
    startTime: slot.startTime,
    endTime: slot.endTime,
    isPinned: slot.isPinned,
    isManualOverride: slot.isManualOverride
  };
}

async function ensurePlan() {
  return prisma.schedulePlan.upsert({
    where: { name: PLAN_NAME },
    update: {},
    create: { name: PLAN_NAME, status: "DRAFT" }
  });
}

function assertManager(requester: AuthUser): void {
  if (requester.role !== "MANAGER") {
    throw new HttpError(403, "Only a manager can modify the schedule", "FORBIDDEN");
  }
}

function assertAvailabilityAccess(requester: AuthUser, teacherId: string): void {
  if (requester.role === "STUDENT") {
    throw new HttpError(403, "Students cannot read teacher availability", "FORBIDDEN");
  }
  if (requester.role === "TEACHER" && requester.id !== teacherId) {
    throw new HttpError(403, "Teachers can only manage their own availability", "FORBIDDEN");
  }
}

async function findTeacher(teacherId: string) {
  const teacher = await prisma.user.findFirst({
    where: { id: teacherId, role: "TEACHER", isActive: true },
    select: { id: true, fullName: true }
  });
  if (!teacher) {
    throw new HttpError(404, "Teacher not found or not active", "TEACHER_NOT_FOUND");
  }
  return teacher;
}

function validateAvailabilityOverlaps(slots: AvailabilitySlotInput[]): void {
  const byDay = new Map<DayOfWeek, AvailabilitySlotInput[]>();
  for (const slot of slots) {
    if (!findSchedulePeriod(slot.startTime, slot.endTime)) {
      throw new HttpError(400, "Time range must match a schedule period", "INVALID_TIME_SLOT");
    }
    const list = byDay.get(slot.dayOfWeek) ?? [];
    list.push(slot);
    byDay.set(slot.dayOfWeek, list);
  }

  for (const list of byDay.values()) {
    const sorted = [...list].sort((a, b) => a.startTime.localeCompare(b.startTime));
    for (let index = 1; index < sorted.length; index += 1) {
      const previous = sorted[index - 1] as AvailabilitySlotInput;
      const current = sorted[index] as AvailabilitySlotInput;
      if (previous.startTime === current.startTime) {
        throw new HttpError(400, "A teacher cannot have duplicate availability for the same period", "DUPLICATE_AVAILABILITY");
      }
      if (previous.endTime > current.startTime) {
        throw new HttpError(400, "Availability time ranges cannot overlap", "OVERLAPPING_AVAILABILITY");
      }
    }
  }
}

export async function getTeacherAvailability(requester: AuthUser, teacherId: string) {
  assertAvailabilityAccess(requester, teacherId);
  const teacher = await findTeacher(teacherId);
  const slots = await prisma.teacherAvailability.findMany({
    where: { teacherId },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }]
  });
  return {
    teacherId,
    fullName: teacher.fullName,
    slots: slots.map(toAvailabilitySlot)
  };
}

export async function setTeacherAvailability(
  requester: AuthUser,
  teacherId: string,
  input: SetAvailabilityInput
) {
  assertAvailabilityAccess(requester, teacherId);
  if (requester.role === "TEACHER" && requester.id !== teacherId) {
    throw new HttpError(403, "Teachers can only manage their own availability", "FORBIDDEN");
  }
  await findTeacher(teacherId);
  validateAvailabilityOverlaps(input.slots);

  await prisma.$transaction(async (tx) => {
    await tx.teacherAvailability.deleteMany({ where: { teacherId } });
    if (input.slots.length > 0) {
      await tx.teacherAvailability.createMany({
        data: input.slots.map((slot) => ({
          teacherId,
          dayOfWeek: slot.dayOfWeek,
          startTime: slot.startTime,
          endTime: slot.endTime,
          status: slot.status
        }))
      });
    }
  });

  return getTeacherAvailability(requester, teacherId);
}

export async function getSchedule(requester: AuthUser) {
  const plan = await ensurePlan();
  const fullPlan = await prisma.schedulePlan.findUnique({
    where: { id: plan.id },
    include: {
      slots: {
        include: slotInclude,
        orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }]
      }
    }
  });
  if (!fullPlan) {
    throw new HttpError(404, "Schedule plan not found", "PLAN_NOT_FOUND");
  }

  let slots = fullPlan.slots;
  if (requester.role === "TEACHER") {
    slots =
      fullPlan.status === "PUBLISHED"
        ? slots.filter((slot) =>
            (slot.course?.teachers ?? []).some(
              (assignment) => assignment.teacher.id === requester.id
            )
          )
        : [];
  } else if (requester.role === "STUDENT") {
    if (fullPlan.status !== "PUBLISHED") {
      slots = [];
    } else {
      const enrollments = await prisma.enrollment.findMany({
        where: { studentId: requester.id },
        select: { classroomId: true }
      });
      const classroomIds = new Set(enrollments.map((enrollment) => enrollment.classroomId));
      slots = slots.filter((slot) => classroomIds.has(slot.classroomId));
    }
  }

  return {
    planId: fullPlan.id,
    planName: fullPlan.name,
    status: fullPlan.status,
    publishedAt: fullPlan.publishedAt,
    slots: slots.map(toScheduleSlot)
  };
}

type CourseForScheduling = {
  id: string;
  name: string;
  classroomId: string;
  teachers: { teacherId: string }[];
};

type CourseConfig = { weeklyHours?: number; blocks?: number[] };

function buildConfigMap(input: AutoFillInput, courses: CourseForScheduling[]): Map<string, CourseConfig> {
  const configMap = new Map<string, CourseConfig>();
  for (const config of input.courses ?? []) {
    if (configMap.has(config.courseId)) {
      throw new HttpError(400, "Duplicate course configuration", "DUPLICATE_COURSE_CONFIG");
    }
    configMap.set(config.courseId, { weeklyHours: config.weeklyHours, blocks: config.blocks });
  }
  const knownCourseIds = new Set(courses.map((course) => course.id));
  for (const courseId of configMap.keys()) {
    if (!knownCourseIds.has(courseId)) {
      throw new HttpError(404, "Course not found", "COURSE_NOT_FOUND");
    }
  }
  return configMap;
}

function availabilityFromRows(
  rows: Array<{
    teacherId: string;
    dayOfWeek: DayOfWeek;
    startTime: string;
    endTime: string;
    status: AvailabilityStatus;
  }>
): Record<string, AvailabilityStatus> {
  const availability: Record<string, AvailabilityStatus> = {};
  for (const row of rows) {
    const period = findSchedulePeriod(row.startTime, row.endTime);
    if (period) {
      availability[`${row.teacherId}:${row.dayOfWeek}:${period.period}`] = row.status;
    }
  }
  return availability;
}

function buildPinnedSlots(rows: ScheduleSlotWithRelations[]): PlacedSlot[] {
  const pinned: PlacedSlot[] = [];
  for (const row of rows) {
    const period = findSchedulePeriod(row.startTime, row.endTime);
    if (!period) {
      throw new HttpError(400, "A pinned slot uses an invalid time period", "INVALID_PINNED_SLOT");
    }
    pinned.push({
      blockId: `pinned:${row.id}`,
      classroomId: row.classroomId,
      courseId: row.courseId ?? "",
      teacherIds: row.course?.teachers.map((assignment) => assignment.teacher.id) ?? [],
      roomId: row.classroomId,
      dayOfWeek: row.dayOfWeek,
      period: period.period,
      groupKey: row.courseId ?? undefined
    });
  }
  return pinned;
}

function countPinnedHours(rows: ScheduleSlotWithRelations[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    if (row.courseId) {
      map.set(row.courseId, (map.get(row.courseId) ?? 0) + 1);
    }
  }
  return map;
}

function resolvePattern(
  config: CourseConfig | undefined,
  blocksSum: number,
  remainingHours: number
): number[] {
  if (remainingHours === 0) {
    return [];
  }
  if (config?.blocks && blocksSum === remainingHours) {
    return config.blocks;
  }
  return splitHours(remainingHours);
}

function buildSchedulerBlocks(
  courses: CourseForScheduling[],
  configMap: Map<string, CourseConfig>,
  pinnedHoursByCourse: Map<string, number>
): SchedulerBlock[] {
  const blocks: SchedulerBlock[] = [];
  for (const course of courses) {
    const config = configMap.get(course.id);
    const blocksSum = (config?.blocks ?? []).reduce((total, hours) => total + hours, 0);
    const weeklyHours = config?.weeklyHours ?? (config?.blocks ? blocksSum : 2);
    if (config?.blocks && blocksSum !== weeklyHours) {
      throw new HttpError(400, "Block pattern must sum to weeklyHours", "INVALID_BLOCK_PATTERN");
    }
    const pinnedHours = pinnedHoursByCourse.get(course.id) ?? 0;
    const remainingHours = Math.max(0, weeklyHours - pinnedHours);
    const pattern = resolvePattern(config, blocksSum, remainingHours);
    pattern.forEach((hours, index) => {
      blocks.push({
        id: `${course.id}#${index}`,
        label: `${course.name} block ${index + 1}`,
        classroomId: course.classroomId,
        courseId: course.id,
        teacherIds: course.teachers.map((assignment) => assignment.teacherId),
        roomId: course.classroomId,
        hours,
        groupKey: course.id
      });
    });
  }
  return blocks;
}

async function persistAutoFill(planId: string, result: SchedulerResult): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.scheduleSlot.deleteMany({ where: { planId, isPinned: false } });
    if (result.placed.length > 0) {
      await tx.scheduleSlot.createMany({
        data: result.placed.map((slot) => {
          const period = periodByNumber(slot.period);
          if (!period) {
            throw new HttpError(500, "Invalid schedule period", "INVALID_SCHEDULE_PERIOD");
          }
          return {
            planId,
            classroomId: slot.classroomId,
            courseId: slot.courseId,
            dayOfWeek: slot.dayOfWeek,
            startTime: period.startTime,
            endTime: period.endTime,
            isPinned: false,
            isManualOverride: false
          };
        })
      });
    }
    await tx.schedulePlan.update({
      where: { id: planId },
      data: { status: "DRAFT", publishedAt: null }
    });
  });
}

function autoFillResponse(plan: { id: string; name: string }, result: SchedulerResult) {
  return {
    planId: plan.id,
    planName: plan.name,
    placedCount: result.placed.length,
    placed: result.placed.map((slot) => {
      const period = periodByNumber(slot.period);
      return {
        classroomId: slot.classroomId,
        courseId: slot.courseId,
        teacherIds: slot.teacherIds,
        dayOfWeek: slot.dayOfWeek,
        period: slot.period,
        startTime: period?.startTime ?? "",
        endTime: period?.endTime ?? ""
      };
    }),
    unplaced: result.unplaced
  };
}

export async function autoFillSchedule(requester: AuthUser, input: AutoFillInput) {
  assertManager(requester);
  const courses = await prisma.course.findMany({
    include: { teachers: { select: { teacherId: true } } },
    orderBy: { createdAt: "asc" }
  });
  const configMap = buildConfigMap(input, courses);
  const plan = await ensurePlan();
  const [availabilityRows, pinnedRows] = await Promise.all([
    prisma.teacherAvailability.findMany(),
    prisma.scheduleSlot.findMany({
      where: { planId: plan.id, isPinned: true },
      include: slotInclude
    })
  ]);
  const blocks = buildSchedulerBlocks(courses, configMap, countPinnedHours(pinnedRows));
  const result = autoSchedule({
    dailyPeriodCount: DAILY_PERIOD_COUNT,
    days: SCHEDULE_DAYS,
    blocks,
    availability: availabilityFromRows(availabilityRows),
    pinned: buildPinnedSlots(pinnedRows)
  });
  await persistAutoFill(plan.id, result);
  return autoFillResponse(plan, result);
}

function conflictSlots(rows: ConflictSlot[]): PlacedSlot[] {
  const result: PlacedSlot[] = [];
  for (const row of rows) {
    const period = findSchedulePeriod(row.startTime, row.endTime);
    if (!period) {
      continue;
    }
    result.push({
      blockId: row.id,
      classroomId: row.classroomId,
      courseId: row.courseId ?? "",
      teacherIds:
        row.course?.teachers.map((assignment) => assignment.teacherId) ?? [],
      roomId: row.classroomId,
      dayOfWeek: row.dayOfWeek,
      period: period.period
    });
  }
  return result;
}

export async function createScheduleSlot(
  requester: AuthUser,
  input: CreateScheduleSlotInput
) {
  assertManager(requester);
  const course = await prisma.course.findUnique({
    where: { id: input.courseId },
    select: {
      id: true,
      classroomId: true,
      teachers: { select: { teacherId: true } }
    }
  });
  if (!course) {
    throw new HttpError(404, "Course not found", "COURSE_NOT_FOUND");
  }
  const period = findSchedulePeriod(input.startTime, input.endTime);
  if (!period) {
    throw new HttpError(400, "Time range must match a schedule period", "INVALID_TIME_SLOT");
  }

  const plan = await ensurePlan();
  const teacherIds = course.teachers.map((teacher) => teacher.teacherId);
  const candidate: PlacedSlot = {
    blockId: "manual",
    classroomId: course.classroomId,
    courseId: course.id,
    teacherIds,
    roomId: course.classroomId,
    dayOfWeek: input.dayOfWeek,
    period: period.period
  };

  // Serialize manual placement so two concurrent requests cannot both pass the
  // conflict check for the same teacher, class or period.
  const created = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('schedule-slot')::bigint)`;
    const [existingRows, availabilityRows] = await Promise.all([
      tx.scheduleSlot.findMany({
        where: { planId: plan.id },
        include: slotIncludeForConflicts
      }),
      teacherIds.length > 0
        ? tx.teacherAvailability.findMany({
            where: { teacherId: { in: teacherIds } }
          })
        : Promise.resolve([])
    ]);
    const conflicts = validatePlacement(candidate, conflictSlots(existingRows), {
      hours: 1,
      availability: availabilityFromRows(availabilityRows)
    });
    if (conflicts.length > 0) {
      throw new HttpError(
        409,
        `Slot conflicts with the existing schedule: ${conflicts.join(", ")}`,
        "SCHEDULE_CONFLICT"
      );
    }

    const slot = await tx.scheduleSlot.create({
      data: {
        planId: plan.id,
        classroomId: course.classroomId,
        courseId: course.id,
        dayOfWeek: input.dayOfWeek,
        startTime: input.startTime,
        endTime: input.endTime,
        isPinned: input.isPinned ?? false,
        isManualOverride: true
      },
      include: slotInclude
    });
    await tx.schedulePlan.update({
      where: { id: plan.id },
      data: { status: "DRAFT", publishedAt: null }
    });
    return slot;
  });

  return toScheduleSlot(created);
}

export async function pinScheduleSlot(
  requester: AuthUser,
  slotId: string,
  isPinned: boolean
) {
  assertManager(requester);
  const slot = await prisma.scheduleSlot.findUnique({
    where: { id: slotId },
    select: { id: true }
  });
  if (!slot) {
    throw new HttpError(404, "Schedule slot not found", "SLOT_NOT_FOUND");
  }
  const updated = await prisma.scheduleSlot.update({
    where: { id: slotId },
    data: { isPinned }
  });
  return { id: updated.id, isPinned: updated.isPinned };
}

export async function deleteScheduleSlot(requester: AuthUser, slotId: string) {
  assertManager(requester);
  const slot = await prisma.scheduleSlot.findUnique({
    where: { id: slotId },
    select: { id: true, planId: true }
  });
  if (!slot) {
    throw new HttpError(404, "Schedule slot not found", "SLOT_NOT_FOUND");
  }
  await prisma.$transaction(async (tx) => {
    await tx.scheduleSlot.delete({ where: { id: slotId } });
    await tx.schedulePlan.update({
      where: { id: slot.planId },
      data: { status: "DRAFT", publishedAt: null }
    });
  });
  return { id: slotId, deleted: true };
}

function findScheduleConflicts(
  rows: ScheduleSlotWithRelations[],
  availability: Record<string, AvailabilityStatus>
): string[] {
  const placed: PlacedSlot[] = [];
  for (const row of rows) {
    const period = findSchedulePeriod(row.startTime, row.endTime);
    if (!period) {
      throw new HttpError(400, "A schedule slot uses an invalid time period", "INVALID_SLOT_TIME");
    }
    placed.push({
      blockId: row.id,
      classroomId: row.classroomId,
      courseId: row.courseId ?? "",
      teacherIds: row.course?.teachers.map((assignment) => assignment.teacher.id) ?? [],
      roomId: row.classroomId,
      dayOfWeek: row.dayOfWeek,
      period: period.period
    });
  }

  const conflicts: string[] = [];
  for (let index = 0; index < placed.length; index += 1) {
    const candidate = placed[index] as PlacedSlot;
    const others = placed.filter((_, otherIndex) => otherIndex !== index);
    conflicts.push(...validatePlacement(candidate, others, { hours: 1, availability }));
  }
  return [...new Set(conflicts)];
}

export async function publishSchedule(requester: AuthUser) {
  assertManager(requester);
  const plan = await ensurePlan();
  const slots = await prisma.scheduleSlot.findMany({
    where: { planId: plan.id },
    include: slotInclude
  });
  if (slots.length === 0) {
    throw new HttpError(400, "An empty schedule cannot be published", "EMPTY_SCHEDULE");
  }
  const teacherIds = [
    ...new Set(
      slots.flatMap((slot) => slot.course?.teachers.map((assignment) => assignment.teacher.id) ?? [])
    )
  ];
  const availabilityRows =
    teacherIds.length > 0
      ? await prisma.teacherAvailability.findMany({ where: { teacherId: { in: teacherIds } } })
      : [];
  const conflicts = findScheduleConflicts(slots, availabilityFromRows(availabilityRows));
  if (conflicts.length > 0) {
    throw new HttpError(
      409,
      `Schedule conflicts must be resolved before publishing: ${conflicts.join(", ")}`,
      "SCHEDULE_CONFLICT"
    );
  }
  const updated = await prisma.schedulePlan.update({
    where: { id: plan.id },
    data: { status: "PUBLISHED", publishedAt: new Date() }
  });
  return {
    planId: updated.id,
    status: updated.status,
    publishedAt: updated.publishedAt,
    slotCount: slots.length
  };
}
