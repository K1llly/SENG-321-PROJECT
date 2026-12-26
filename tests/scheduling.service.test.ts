import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  schedulePlan: { upsert: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  scheduleSlot: {
    findMany: vi.fn(),
    createMany: vi.fn(),
    deleteMany: vi.fn(),
    create: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    count: vi.fn()
  },
  teacherAvailability: { findMany: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn() },
  course: { findMany: vi.fn(), findUnique: vi.fn() },
  user: { findFirst: vi.fn() },
  enrollment: { findMany: vi.fn() },
  $executeRaw: vi.fn(),
  $transaction: vi.fn()
}));

vi.mock("../src/lib/prisma", () => ({ prisma: prismaMock }));

import {
  autoFillSchedule,
  createScheduleSlot,
  deleteScheduleSlot,
  getSchedule,
  getTeacherAvailability,
  pinScheduleSlot,
  publishSchedule,
  setTeacherAvailability
} from "../src/modules/scheduling/scheduling.service";
import { SCHEDULE_PERIODS } from "../src/modules/scheduling/scheduling.grid";

const manager = { id: "m1", username: "manager", role: "MANAGER" as const };
const teacher = { id: "t1", username: "teacher", role: "TEACHER" as const };
const otherTeacher = { id: "t2", username: "teacher2", role: "TEACHER" as const };
const student = { id: "s1", username: "student", role: "STUDENT" as const };

const plan = {
  id: "plan-1",
  name: "Default Schedule",
  status: "DRAFT" as const,
  publishedAt: null as Date | null
};

const slotRow = {
  id: "slot-1",
  planId: "plan-1",
  classroomId: "class-1",
  courseId: "course-1",
  dayOfWeek: "MONDAY" as const,
  startTime: "08:00",
  endTime: "08:45",
  isPinned: false,
  isManualOverride: false,
  classroom: { id: "class-1", name: "9-A" },
  course: {
    id: "course-1",
    name: "Math",
    teachers: [{ teacher: { id: "t1", fullName: "Teacher One" } }]
  }
};

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.$transaction.mockImplementation((callback: (tx: typeof prismaMock) => unknown) =>
    callback(prismaMock)
  );
  prismaMock.schedulePlan.upsert.mockResolvedValue(plan);
  prismaMock.schedulePlan.update.mockResolvedValue(plan);
  prismaMock.scheduleSlot.findMany.mockResolvedValue([]);
  prismaMock.scheduleSlot.createMany.mockResolvedValue({ count: 0 });
  prismaMock.teacherAvailability.findMany.mockResolvedValue([]);
  prismaMock.enrollment.findMany.mockResolvedValue([]);
});

describe("teacher availability", () => {
  it("returns availability for the teacher themself", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: "t1", fullName: "Teacher One" });
    prismaMock.teacherAvailability.findMany.mockResolvedValue([
      {
        id: "av-1",
        teacherId: "t1",
        dayOfWeek: "MONDAY",
        startTime: "08:00",
        endTime: "08:45",
        status: "AVAILABLE"
      }
    ]);

    const result = await getTeacherAvailability(teacher, "t1");

    expect(result).toMatchObject({ teacherId: "t1", fullName: "Teacher One" });
    expect(result.slots).toHaveLength(1);
  });

  it("blocks another teacher and students", async () => {
    await expect(getTeacherAvailability(otherTeacher, "t1")).rejects.toMatchObject({
      status: 403
    });
    await expect(getTeacherAvailability(student, "t1")).rejects.toMatchObject({
      status: 403
    });
  });

  it("returns 404 for a missing teacher", async () => {
    prismaMock.user.findFirst.mockResolvedValue(null);
    await expect(getTeacherAvailability(manager, "missing")).rejects.toMatchObject({
      status: 404,
      code: "TEACHER_NOT_FOUND"
    });
  });

  it("saves availability in a transaction", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: "t1", fullName: "Teacher One" });
    prismaMock.teacherAvailability.findMany.mockResolvedValue([]);

    await setTeacherAvailability(teacher, "t1", {
      slots: [
        {
          dayOfWeek: "MONDAY",
          startTime: "08:00",
          endTime: "08:45",
          status: "UNAVAILABLE"
        }
      ]
    });

    expect(prismaMock.teacherAvailability.deleteMany).toHaveBeenCalledWith({
      where: { teacherId: "t1" }
    });
    expect(prismaMock.teacherAvailability.createMany).toHaveBeenCalledWith({
      data: [
        {
          teacherId: "t1",
          dayOfWeek: "MONDAY",
          startTime: "08:00",
          endTime: "08:45",
          status: "UNAVAILABLE"
        }
      ]
    });
  });

  it("rejects duplicate availability and invalid periods", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: "t1", fullName: "Teacher One" });
    await expect(
      setTeacherAvailability(manager, "t1", {
        slots: [
          { dayOfWeek: "MONDAY", startTime: "08:00", endTime: "08:45", status: "AVAILABLE" },
          { dayOfWeek: "MONDAY", startTime: "08:00", endTime: "08:45", status: "PREFER_NOT" }
        ]
      })
    ).rejects.toMatchObject({ status: 400, code: "DUPLICATE_AVAILABILITY" });

    await expect(
      setTeacherAvailability(manager, "t1", {
        slots: [
          { dayOfWeek: "MONDAY", startTime: "08:10", endTime: "09:00", status: "AVAILABLE" }
        ]
      })
    ).rejects.toMatchObject({ status: 400, code: "INVALID_TIME_SLOT" });
  });
});

describe("getSchedule", () => {
  it("returns all slots to a manager even in draft", async () => {
    prismaMock.schedulePlan.findUnique.mockResolvedValue({ ...plan, slots: [slotRow] });
    const result = await getSchedule(manager);
    expect(result.status).toBe("DRAFT");
    expect(result.slots).toHaveLength(1);
    expect(result.slots[0]).toMatchObject({ courseName: "Math", classroomName: "9-A" });
  });

  it("hides draft schedules from teachers and students", async () => {
    prismaMock.schedulePlan.findUnique.mockResolvedValue({ ...plan, slots: [slotRow] });
    await expect(getSchedule(teacher)).resolves.toMatchObject({ slots: [] });
    await expect(getSchedule(student)).resolves.toMatchObject({ slots: [] });
  });

  it("scopes a published schedule to the teacher's courses", async () => {
    const otherSlot = {
      ...slotRow,
      id: "slot-2",
      course: {
        id: "course-2",
        name: "Physics",
        teachers: [{ teacher: { id: "t2", fullName: "Teacher Two" } }]
      }
    };
    prismaMock.schedulePlan.findUnique.mockResolvedValue({
      ...plan,
      status: "PUBLISHED",
      publishedAt: new Date(),
      slots: [slotRow, otherSlot]
    });

    const result = await getSchedule(teacher);
    expect(result.slots.map((slot: { id: string }) => slot.id)).toEqual(["slot-1"]);
  });

  it("scopes a published schedule to the student's enrolled classes", async () => {
    prismaMock.schedulePlan.findUnique.mockResolvedValue({
      ...plan,
      status: "PUBLISHED",
      publishedAt: new Date(),
      slots: [slotRow]
    });
    prismaMock.enrollment.findMany.mockResolvedValue([{ classroomId: "class-1" }]);

    const result = await getSchedule(student);
    expect(result.slots).toHaveLength(1);
  });
});

describe("autoFillSchedule", () => {
  const course = {
    id: "course-1",
    name: "Math",
    classroomId: "class-1",
    teachers: [{ teacherId: "t1" }]
  };

  it("rejects non-managers", async () => {
    await expect(autoFillSchedule(teacher, {})).rejects.toMatchObject({ status: 403 });
  });

  it("rejects unknown courses and duplicate course configs", async () => {
    prismaMock.course.findMany.mockResolvedValue([course]);
    const courseId = "11111111-1111-4111-8111-111111111111";
    await expect(
      autoFillSchedule(manager, { courses: [{ courseId }] })
    ).rejects.toMatchObject({ status: 404, code: "COURSE_NOT_FOUND" });

    await expect(
      autoFillSchedule(manager, {
        courses: [
          { courseId: "course-1", weeklyHours: 2 },
          { courseId: "course-1", weeklyHours: 2 }
        ]
      })
    ).rejects.toMatchObject({ status: 400, code: "DUPLICATE_COURSE_CONFIG" });
  });

  it("rejects a block pattern that does not sum to weekly hours", async () => {
    prismaMock.course.findMany.mockResolvedValue([course]);
    await expect(
      autoFillSchedule(manager, {
        courses: [{ courseId: "course-1", weeklyHours: 4, blocks: [2] }]
      })
    ).rejects.toMatchObject({ status: 400, code: "INVALID_BLOCK_PATTERN" });
  });

  it("places blocks, clears non-pinned slots and resets the plan to draft", async () => {
    prismaMock.course.findMany.mockResolvedValue([course]);
    const result = await autoFillSchedule(manager, {
      courses: [{ courseId: "course-1", weeklyHours: 2, blocks: [2] }]
    });

    expect(result.placedCount).toBe(2);
    expect(result.unplaced).toHaveLength(0);
    expect(prismaMock.scheduleSlot.deleteMany).toHaveBeenCalledWith({
      where: { planId: "plan-1", isPinned: false }
    });
    expect(prismaMock.scheduleSlot.createMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.schedulePlan.update).toHaveBeenCalledWith({
      where: { id: "plan-1" },
      data: { status: "DRAFT", publishedAt: null }
    });
  });

  it("subtracts pinned hours from the course before placing remaining blocks", async () => {
    prismaMock.course.findMany.mockResolvedValue([course]);
    const pinnedRow = { ...slotRow, isPinned: true };
    prismaMock.scheduleSlot.findMany.mockResolvedValue([
      pinnedRow,
      { ...pinnedRow, id: "slot-pinned-2", startTime: "08:45", endTime: "09:30" }
    ]);

    const result = await autoFillSchedule(manager, {
      courses: [{ courseId: "course-1", weeklyHours: 2 }]
    });

    expect(result.placedCount).toBe(0);
    expect(prismaMock.scheduleSlot.createMany).not.toHaveBeenCalled();
  });

  it("places only the remaining hours when one period is pinned", async () => {
    prismaMock.course.findMany.mockResolvedValue([course]);
    prismaMock.scheduleSlot.findMany.mockResolvedValue([{ ...slotRow, isPinned: true }]);

    const result = await autoFillSchedule(manager, {
      courses: [{ courseId: "course-1", weeklyHours: 2 }]
    });

    expect(result.placedCount).toBe(1);
    expect(prismaMock.scheduleSlot.createMany).toHaveBeenCalledTimes(1);
  });

  it("reports unplaced blocks when a teacher is unavailable all week", async () => {
    prismaMock.course.findMany.mockResolvedValue([course]);
    const days = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"] as const;
    const rows = days.flatMap((dayOfWeek) =>
      SCHEDULE_PERIODS.map((period) => ({
        teacherId: "t1",
        dayOfWeek,
        startTime: period.startTime,
        endTime: period.endTime,
        status: "UNAVAILABLE"
      }))
    );
    prismaMock.teacherAvailability.findMany.mockResolvedValue(rows);

    const result = await autoFillSchedule(manager, {
      courses: [{ courseId: "course-1", weeklyHours: 2, blocks: [2] }]
    });

    expect(result.placedCount).toBe(0);
    expect(result.unplaced).toHaveLength(1);
    expect(result.unplaced[0]?.reason).toBe("INSUFFICIENT_TEACHER_AVAILABILITY");
  });

  it("rejects a pinned slot with an invalid time period", async () => {
    prismaMock.course.findMany.mockResolvedValue([course]);
    prismaMock.scheduleSlot.findMany.mockResolvedValue([
      {
        ...slotRow,
        isPinned: true,
        startTime: "08:10",
        endTime: "09:00"
      }
    ]);

    await expect(autoFillSchedule(manager, { courses: [] })).rejects.toMatchObject({
      status: 400,
      code: "INVALID_PINNED_SLOT"
    });
  });
});

describe("manual schedule slots", () => {
  const input = {
    courseId: "course-1",
    dayOfWeek: "MONDAY" as const,
    startTime: "08:00",
    endTime: "08:45"
  };
  const course = {
    id: "course-1",
    classroomId: "class-1",
    teachers: [{ teacherId: "t1" }]
  };

  it("rejects non-managers and missing courses", async () => {
    await expect(createScheduleSlot(teacher, input)).rejects.toMatchObject({ status: 403 });
    prismaMock.course.findUnique.mockResolvedValue(null);
    await expect(createScheduleSlot(manager, input)).rejects.toMatchObject({
      status: 404,
      code: "COURSE_NOT_FOUND"
    });
  });

  it("creates a manual slot and marks the plan draft", async () => {
    prismaMock.course.findUnique.mockResolvedValue(course);
    prismaMock.scheduleSlot.create.mockResolvedValue(slotRow);

    const result = await createScheduleSlot(manager, input);

    expect(result).toMatchObject({ id: "slot-1", courseName: "Math" });
    expect(prismaMock.scheduleSlot.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ isManualOverride: true, planId: "plan-1" })
      })
    );
    expect(prismaMock.schedulePlan.update).toHaveBeenCalled();
  });

  it("rejects a manual slot that conflicts with the class", async () => {
    prismaMock.course.findUnique.mockResolvedValue(course);
    prismaMock.scheduleSlot.findMany.mockResolvedValue([
      {
        ...slotRow,
        course: { teachers: [{ teacherId: "t2" }] }
      }
    ]);

    await expect(createScheduleSlot(manager, input)).rejects.toMatchObject({
      status: 409,
      code: "SCHEDULE_CONFLICT"
    });
  });

  it("rejects a manual slot on an unavailable teacher period", async () => {
    prismaMock.course.findUnique.mockResolvedValue(course);
    prismaMock.teacherAvailability.findMany.mockResolvedValue([
      {
        teacherId: "t1",
        dayOfWeek: "MONDAY",
        startTime: "08:00",
        endTime: "08:45",
        status: "UNAVAILABLE"
      }
    ]);

    await expect(createScheduleSlot(manager, input)).rejects.toMatchObject({
      status: 409,
      code: "SCHEDULE_CONFLICT"
    });
  });

  it("pins, unpins and deletes slots", async () => {
    prismaMock.scheduleSlot.findUnique.mockResolvedValue({ id: "slot-1", planId: "plan-1" });
    prismaMock.scheduleSlot.update.mockResolvedValue({ id: "slot-1", isPinned: true });

    await expect(pinScheduleSlot(manager, "slot-1", true)).resolves.toEqual({
      id: "slot-1",
      isPinned: true
    });
    await expect(pinScheduleSlot(teacher, "slot-1", true)).rejects.toMatchObject({
      status: 403
    });
    await expect(deleteScheduleSlot(manager, "slot-1")).resolves.toEqual({
      id: "slot-1",
      deleted: true
    });
    expect(prismaMock.scheduleSlot.delete).toHaveBeenCalledWith({
      where: { id: "slot-1" }
    });
  });

  it("returns 404 for a missing slot", async () => {
    prismaMock.scheduleSlot.findUnique.mockResolvedValue(null);
    await expect(pinScheduleSlot(manager, "missing", true)).rejects.toMatchObject({
      status: 404,
      code: "SLOT_NOT_FOUND"
    });
    await expect(deleteScheduleSlot(manager, "missing")).rejects.toMatchObject({
      status: 404,
      code: "SLOT_NOT_FOUND"
    });
  });
});

describe("publishSchedule", () => {
  it("rejects an empty schedule", async () => {
    prismaMock.scheduleSlot.findMany.mockResolvedValue([]);
    await expect(publishSchedule(manager)).rejects.toMatchObject({
      status: 400,
      code: "EMPTY_SCHEDULE"
    });
  });

  it("publishes a non-empty conflict-free schedule", async () => {
    prismaMock.scheduleSlot.findMany.mockResolvedValue([slotRow]);
    prismaMock.schedulePlan.update.mockResolvedValue({
      ...plan,
      status: "PUBLISHED",
      publishedAt: new Date()
    });

    const result = await publishSchedule(manager);
    expect(result).toMatchObject({ planId: "plan-1", status: "PUBLISHED", slotCount: 1 });
  });

  it("rejects a schedule with newly introduced conflicts", async () => {
    prismaMock.scheduleSlot.findMany.mockResolvedValue([
      slotRow,
      { ...slotRow, id: "slot-conflict", course: { ...slotRow.course, id: "course-2" } }
    ]);

    await expect(publishSchedule(manager)).rejects.toMatchObject({
      status: 409,
      code: "SCHEDULE_CONFLICT"
    });
  });

  it("rejects a schedule that places a teacher on a newly unavailable period", async () => {
    prismaMock.scheduleSlot.findMany.mockResolvedValue([slotRow]);
    prismaMock.teacherAvailability.findMany.mockResolvedValue([
      {
        teacherId: "t1",
        dayOfWeek: "MONDAY",
        startTime: "08:00",
        endTime: "08:45",
        status: "UNAVAILABLE"
      }
    ]);

    await expect(publishSchedule(manager)).rejects.toMatchObject({
      status: 409,
      code: "SCHEDULE_CONFLICT"
    });
  });

  it("rejects non-managers", async () => {
    await expect(publishSchedule(student)).rejects.toMatchObject({ status: 403 });
  });
});
