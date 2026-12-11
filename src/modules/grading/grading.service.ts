import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/error";
import type { AuthUser } from "../../types/auth";
import type { AddGradeInput, ExamConfigItem, ReportCardQuery } from "./grading.schema";

type ReportStatusValue = "PROVISIONAL" | "PASSED" | "FAILED";

interface CourseLike {
  id: string;
  name: string;
}

interface CourseReport {
  courseId: string;
  courseName: string;
  weightedAverage?: number;
  totalWeight: number;
  status: ReportStatusValue;
}

interface ReportPair {
  enrollmentId: string;
  course: CourseLike;
  presetId: string | null;
}

function roundToTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

function assertWeightsSumTo100(weights: ExamConfigItem[]): void {
  if (weights.some((weight) => weight.examType === "MAKEUP")) {
    throw new HttpError(
      400,
      "MAKEUP is not a weighted exam type; enter a make-up with isMakeUp on the FINAL exam",
      "MAKEUP_NOT_CONFIGURABLE"
    );
  }

  const uniqueTypes = new Set(weights.map((weight) => weight.examType));
  if (uniqueTypes.size !== weights.length) {
    throw new HttpError(400, "Duplicate exam types in the configuration", "DUPLICATE_EXAM_TYPE");
  }

  const total = weights.reduce((sum, weight) => sum + weight.weightPercentage, 0);
  if (Math.abs(total - 100) > 1e-6) {
    throw new HttpError(422, "Exam weights must sum to 100", "INVALID_WEIGHT_SUM");
  }
}

async function getActivePassingScore(): Promise<number> {
  const preset = await prisma.institutionPreset.findFirst({
    orderBy: { updatedAt: "desc" },
    select: { passingScore: true }
  });
  return preset?.passingScore ?? 50;
}

async function resolvePassingScore(
  presetId: string | null,
  fallback: number,
  cache: Map<string, number>
): Promise<number> {
  if (!presetId) {
    return fallback;
  }

  const cached = cache.get(presetId);
  if (cached !== undefined) {
    return cached;
  }

  const preset = await prisma.institutionPreset.findUnique({
    where: { id: presetId },
    select: { passingScore: true }
  });
  const passingScore = preset?.passingScore ?? fallback;
  cache.set(presetId, passingScore);
  return passingScore;
}

async function assertTeacherAssigned(courseId: string, teacherId: string): Promise<void> {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: { id: true }
  });
  if (!course) {
    throw new HttpError(404, "Course not found", "COURSE_NOT_FOUND");
  }

  const assignment = await prisma.courseTeacher.findUnique({
    where: { courseId_teacherId: { courseId, teacherId } },
    select: { courseId: true }
  });
  if (!assignment) {
    throw new HttpError(403, "Teacher is not assigned to this course", "NOT_ASSIGNED");
  }
}

async function loadCourse(courseId: string) {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      classroomId: true,
      classroom: { select: { presetId: true } }
    }
  });
  if (!course) {
    throw new HttpError(404, "Course not found", "COURSE_NOT_FOUND");
  }
  return course;
}

async function assertCourseReadAccess(
  courseId: string,
  classroomId: string,
  requester: AuthUser
): Promise<void> {
  if (requester.role === "MANAGER") {
    return;
  }

  if (requester.role === "TEACHER") {
    const assignment = await prisma.courseTeacher.findUnique({
      where: { courseId_teacherId: { courseId, teacherId: requester.id } },
      select: { courseId: true }
    });
    if (!assignment) {
      throw new HttpError(403, "Teacher is not assigned to this course", "NOT_ASSIGNED");
    }
    return;
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: { studentId_classroomId: { studentId: requester.id, classroomId } },
    select: { id: true }
  });
  if (!enrollment) {
    throw new HttpError(403, "Student is not enrolled in this course", "FORBIDDEN");
  }
}

export async function getExamConfig(courseId: string, requester: AuthUser) {
  const course = await loadCourse(courseId);
  await assertCourseReadAccess(course.id, course.classroomId, requester);

  const configs = await prisma.examConfig.findMany({
    where: { courseId },
    orderBy: { examType: "asc" }
  });

  return configs.map((config) => ({
    id: config.id,
    examType: config.examType,
    weightPercentage: config.weightPercentage
  }));
}

export async function updateExamConfig(
  courseId: string,
  weights: ExamConfigItem[],
  requester: AuthUser
) {
  await assertTeacherAssigned(courseId, requester.id);
  assertWeightsSumTo100(weights);

  const existing = await prisma.examConfig.findMany({ where: { courseId } });
  const incomingTypes = new Set(weights.map((weight) => weight.examType));
  const toRemove = existing.filter((config) => !incomingTypes.has(config.examType));

  for (const config of toRemove) {
    const gradeCount = await prisma.grade.count({ where: { examConfigId: config.id } });
    if (gradeCount > 0) {
      throw new HttpError(
        409,
        "Cannot remove an exam type that already has grades",
        "EXAM_CONFIG_IN_USE"
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    for (const weight of weights) {
      await tx.examConfig.upsert({
        where: { courseId_examType: { courseId, examType: weight.examType } },
        update: { weightPercentage: weight.weightPercentage },
        create: {
          courseId,
          examType: weight.examType,
          weightPercentage: weight.weightPercentage
        }
      });
    }

    if (toRemove.length > 0) {
      await tx.examConfig.deleteMany({ where: { id: { in: toRemove.map((config) => config.id) } } });
    }
  });

  return getExamConfig(courseId, requester);
}

export async function addGrade(studentId: string, input: AddGradeInput, requester: AuthUser) {
  const isMakeUp = input.isMakeUp ?? false;
  if (isMakeUp && input.examType !== "FINAL") {
    throw new HttpError(
      400,
      "A make-up score must be entered against the FINAL exam",
      "INVALID_MAKEUP_EXAM"
    );
  }
  if (!isMakeUp && input.examType === "MAKEUP") {
    throw new HttpError(
      400,
      "Enter a make-up score with isMakeUp=true on the FINAL exam",
      "INVALID_MAKEUP_EXAM"
    );
  }

  await assertTeacherAssigned(input.courseId, requester.id);

  const student = await prisma.user.findFirst({
    where: { id: studentId, role: "STUDENT", isActive: true },
    select: { id: true }
  });
  if (!student) {
    throw new HttpError(404, "Student not found", "STUDENT_NOT_FOUND");
  }

  const course = await prisma.course.findUnique({
    where: { id: input.courseId },
    select: { id: true, classroomId: true }
  });
  if (!course) {
    throw new HttpError(404, "Course not found", "COURSE_NOT_FOUND");
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: { studentId_classroomId: { studentId, classroomId: course.classroomId } },
    select: { id: true }
  });
  if (!enrollment) {
    throw new HttpError(404, "Student is not enrolled in this course", "NOT_ENROLLED");
  }

  const targetType = isMakeUp ? "FINAL" : input.examType;
  const examConfig = await prisma.examConfig.findUnique({
    where: { courseId_examType: { courseId: input.courseId, examType: targetType } },
    select: { id: true }
  });
  if (!examConfig) {
    throw new HttpError(400, "Exam type is not configured for this course", "EXAM_NOT_CONFIGURED");
  }

  return prisma.grade.upsert({
    where: {
      enrollmentId_examConfigId_isMakeUp: {
        enrollmentId: enrollment.id,
        examConfigId: examConfig.id,
        isMakeUp
      }
    },
    update: { score: input.score },
    create: {
      enrollmentId: enrollment.id,
      examConfigId: examConfig.id,
      score: input.score,
      isMakeUp
    }
  });
}

async function computeCourseReport(
  enrollmentId: string,
  course: CourseLike,
  passingScore: number
): Promise<CourseReport> {
  const configs = await prisma.examConfig.findMany({
    where: { courseId: course.id },
    orderBy: { examType: "asc" }
  });
  const grades = await prisma.grade.findMany({
    where: { enrollmentId, examConfig: { courseId: course.id } }
  });

  const byConfig = new Map<string, { regular?: number; makeup?: number }>();
  for (const grade of grades) {
    const entry = byConfig.get(grade.examConfigId) ?? {};
    if (grade.isMakeUp) {
      entry.makeup = grade.score;
    } else {
      entry.regular = grade.score;
    }
    byConfig.set(grade.examConfigId, entry);
  }

  let weightedSum = 0;
  let weightOfScored = 0;
  let totalWeight = 0;
  let allScored = configs.length > 0;

  for (const config of configs) {
    totalWeight += config.weightPercentage;
    const entry = byConfig.get(config.id);
    let effective: number | undefined;
    if (config.examType === "FINAL" && entry?.makeup !== undefined) {
      effective = entry.makeup;
    } else {
      effective = entry?.regular;
    }

    if (effective !== undefined) {
      weightedSum += effective * config.weightPercentage;
      weightOfScored += config.weightPercentage;
    } else {
      allScored = false;
    }
  }

  const rawAverage = weightOfScored > 0 ? weightedSum / weightOfScored : null;
  const weightedAverage = rawAverage === null ? null : roundToTwo(rawAverage);
  const weightsComplete = Math.abs(totalWeight - 100) <= 1e-6;

  let status: ReportStatusValue;
  if (!weightsComplete || !allScored) {
    status = "PROVISIONAL";
  } else {
    status = (weightedAverage ?? 0) >= passingScore ? "PASSED" : "FAILED";
  }

  return {
    courseId: course.id,
    courseName: course.name,
    ...(weightedAverage !== null ? { weightedAverage } : {}),
    totalWeight,
    status
  };
}

export async function getReportCard(
  studentId: string,
  query: ReportCardQuery,
  requester: AuthUser
) {
  if (requester.role === "STUDENT" && requester.id !== studentId) {
    throw new HttpError(403, "Students can only view their own report card", "FORBIDDEN");
  }

  const student = await prisma.user.findFirst({
    where: { id: studentId, role: "STUDENT" },
    select: { id: true }
  });
  if (!student) {
    throw new HttpError(404, "Student not found", "STUDENT_NOT_FOUND");
  }

  const fallbackPassingScore = await getActivePassingScore();
  const pairs: ReportPair[] = [];

  if (query.courseId) {
    const course = await prisma.course.findUnique({
      where: { id: query.courseId },
      select: {
        id: true,
        name: true,
        classroomId: true,
        classroom: { select: { presetId: true } }
      }
    });
    if (!course) {
      throw new HttpError(404, "Course not found", "COURSE_NOT_FOUND");
    }

    if (requester.role === "TEACHER") {
      const assignment = await prisma.courseTeacher.findUnique({
        where: { courseId_teacherId: { courseId: course.id, teacherId: requester.id } },
        select: { courseId: true }
      });
      if (!assignment) {
        throw new HttpError(403, "Teacher is not assigned to this course", "NOT_ASSIGNED");
      }
    }

    const enrollment = await prisma.enrollment.findUnique({
      where: { studentId_classroomId: { studentId, classroomId: course.classroomId } },
      select: { id: true }
    });
    if (!enrollment) {
      throw new HttpError(404, "Student is not enrolled in this course", "NOT_ENROLLED");
    }

    pairs.push({
      enrollmentId: enrollment.id,
      course: { id: course.id, name: course.name },
      presetId: course.classroom.presetId
    });
  } else {
    const enrollments = await prisma.enrollment.findMany({
      where: { studentId },
      select: {
        id: true,
        classroom: {
          select: { presetId: true, courses: { select: { id: true, name: true } } }
        }
      }
    });

    let assignedCourseIds: Set<string> | null = null;
    if (requester.role === "TEACHER") {
      const assignments = await prisma.courseTeacher.findMany({
        where: { teacherId: requester.id },
        select: { courseId: true }
      });
      assignedCourseIds = new Set(assignments.map((assignment) => assignment.courseId));
    }

    for (const enrollment of enrollments) {
      for (const course of enrollment.classroom.courses) {
        if (assignedCourseIds && !assignedCourseIds.has(course.id)) {
          continue;
        }
        pairs.push({
          enrollmentId: enrollment.id,
          course,
          presetId: enrollment.classroom.presetId
        });
      }
    }

    if (requester.role === "TEACHER" && pairs.length === 0) {
      throw new HttpError(
        403,
        "Teacher is not assigned to any of the student's courses",
        "NOT_ASSIGNED"
      );
    }
  }

  const presetCache = new Map<string, number>();
  const courses: CourseReport[] = [];
  for (const pair of pairs) {
    const passingScore = await resolvePassingScore(pair.presetId, fallbackPassingScore, presetCache);
    courses.push(await computeCourseReport(pair.enrollmentId, pair.course, passingScore));
  }

  if (query.final) {
    const incomplete = courses.find((course) => Math.abs(course.totalWeight - 100) > 1e-6);
    if (incomplete) {
      throw new HttpError(
        422,
        "Exam weights do not sum to 100 for a finalized report card",
        "INCOMPLETE_WEIGHTS"
      );
    }
  }

  const averages = courses
    .map((course) => course.weightedAverage)
    .filter((value): value is number => typeof value === "number");
  const finalAverage =
    averages.length > 0 ? roundToTwo(averages.reduce((sum, value) => sum + value, 0) / averages.length) : undefined;

  let status: ReportStatusValue;
  if (courses.length === 0 || courses.some((course) => course.status === "PROVISIONAL")) {
    status = "PROVISIONAL";
  } else if (courses.some((course) => course.status === "FAILED")) {
    status = "FAILED";
  } else {
    status = "PASSED";
  }

  return {
    studentId,
    status,
    finalAverage,
    generatedAt: new Date().toISOString(),
    courses
  };
}
