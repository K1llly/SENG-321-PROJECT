import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/error";
import type { AuthUser } from "../../types/auth";
import { PRESET_TEMPLATES } from "../setup/setup.presets";
import { letterGradeSchema } from "./grading.schema";
import type {
  AddGradeInput,
  ExamConfigItem,
  LetterGradeItem,
  ReportCardQuery,
  UpdateGradeScaleInput
} from "./grading.schema";

type ReportStatusValue = "PROVISIONAL" | "PASSED" | "FAILED";
type InstitutionTypeValue = keyof typeof PRESET_TEMPLATES;

interface CourseLike {
  id: string;
  name: string;
}

interface GradingScale {
  passingScore: number;
  letterGrades: LetterGradeItem[];
}

interface CourseReport {
  courseId: string;
  courseName: string;
  weightedAverage?: number;
  letterGrade?: string;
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

function normalizeExamType(value: string): string {
  return value.trim().toUpperCase();
}

function sortLetterGrades(grades: LetterGradeItem[]): LetterGradeItem[] {
  return [...grades].sort((left, right) => right.minScore - left.minScore);
}

function parseLetterGrades(value: unknown): LetterGradeItem[] | null {
  if (value === null || value === undefined) {
    return null;
  }
  const result = letterGradeSchema.array().safeParse(value);
  return result.success ? sortLetterGrades(result.data) : null;
}

function templateLetterGrades(institutionType: unknown): LetterGradeItem[] {
  return PRESET_TEMPLATES[institutionType as InstitutionTypeValue]?.letterGrades ?? [];
}

function scaleFromPreset(preset: {
  passingScore: number;
  letterGrades?: unknown;
  institutionType?: unknown;
}): GradingScale {
  return {
    passingScore: preset.passingScore,
    letterGrades:
      parseLetterGrades(preset.letterGrades) ?? templateLetterGrades(preset.institutionType)
  };
}

function letterGradeFor(
  letterGrades: LetterGradeItem[],
  score: number | undefined
): string | undefined {
  if (score === undefined) {
    return undefined;
  }
  return letterGrades.find((grade) => score >= grade.minScore)?.letter;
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

async function getActiveGradeScale(): Promise<GradingScale> {
  const preset = await prisma.institutionPreset.findFirst({
    orderBy: { updatedAt: "desc" },
    select: { passingScore: true, letterGrades: true, institutionType: true }
  });
  return preset ? scaleFromPreset(preset) : { passingScore: 50, letterGrades: [] };
}

async function resolveGradeScale(
  presetId: string | null,
  fallback: GradingScale,
  cache: Map<string, GradingScale>
): Promise<GradingScale> {
  if (!presetId) {
    return fallback;
  }

  const cached = cache.get(presetId);
  if (cached !== undefined) {
    return cached;
  }

  const preset = await prisma.institutionPreset.findUnique({
    where: { id: presetId },
    select: { passingScore: true, letterGrades: true, institutionType: true }
  });
  const scale = preset ? scaleFromPreset(preset) : fallback;
  cache.set(presetId, scale);
  return scale;
}

export async function getGradeScale(): Promise<GradingScale> {
  return getActiveGradeScale();
}

export async function updateGradeScale(input: UpdateGradeScaleInput): Promise<GradingScale> {
  const existing = await prisma.institutionPreset.findFirst({
    orderBy: { updatedAt: "desc" },
    select: { id: true }
  });
  if (!existing) {
    throw new HttpError(404, "The institution has not been set up yet", "PRESET_NOT_FOUND");
  }

  const letterGrades = sortLetterGrades(input.letterGrades);
  const saved = await prisma.institutionPreset.update({
    where: { id: existing.id },
    data: {
      passingScore: input.passingScore,
      letterGrades
    },
    select: { passingScore: true, letterGrades: true, institutionType: true }
  });
  return scaleFromPreset(saved);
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
    orderBy: { createdAt: "asc" }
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
  if (requester.role === "TEACHER") {
    await assertTeacherAssigned(courseId, requester.id);
  }
  const normalizedWeights = weights.map((weight) => ({
    ...weight,
    examType: normalizeExamType(weight.examType)
  }));
  assertWeightsSumTo100(normalizedWeights);

  const existing = await prisma.examConfig.findMany({ where: { courseId } });
  const incomingTypes = new Set(normalizedWeights.map((weight) => weight.examType));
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
    for (const weight of normalizedWeights) {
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
  const inputExamType = normalizeExamType(input.examType);
  if (isMakeUp && inputExamType !== "FINAL") {
    throw new HttpError(
      400,
      "A make-up score must be entered against the FINAL exam",
      "INVALID_MAKEUP_EXAM"
    );
  }
  if (!isMakeUp && inputExamType === "MAKEUP") {
    throw new HttpError(
      400,
      "Enter a make-up score with isMakeUp=true on the FINAL exam",
      "INVALID_MAKEUP_EXAM"
    );
  }

  if (requester.role === "TEACHER") {
    await assertTeacherAssigned(input.courseId, requester.id);
  }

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

  const targetType = isMakeUp ? "FINAL" : inputExamType;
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

interface ConfigScores {
  regular?: number;
  makeup?: number;
}

function groupScoresByConfig(
  grades: { examConfigId: string; isMakeUp: boolean; score: number }[]
): Map<string, ConfigScores> {
  const byConfig = new Map<string, ConfigScores>();
  for (const grade of grades) {
    const entry = byConfig.get(grade.examConfigId) ?? {};
    entry[grade.isMakeUp ? "makeup" : "regular"] = grade.score;
    byConfig.set(grade.examConfigId, entry);
  }
  return byConfig;
}

// A make-up grade replaces the FINAL grade; other exam types only use the regular grade.
function effectiveScore(examType: string, scores?: ConfigScores): number | undefined {
  return (examType === "FINAL" ? scores?.makeup : undefined) ?? scores?.regular;
}

function courseStatus(
  complete: boolean,
  weightedAverage: number | null,
  passingScore: number
): ReportStatusValue {
  if (!complete) {
    return "PROVISIONAL";
  }
  return (weightedAverage ?? 0) >= passingScore ? "PASSED" : "FAILED";
}

async function computeCourseReport(
  enrollmentId: string,
  course: CourseLike,
  gradeScale: GradingScale
): Promise<CourseReport> {
  const configs = await prisma.examConfig.findMany({
    where: { courseId: course.id },
    orderBy: { createdAt: "asc" }
  });
  const grades = await prisma.grade.findMany({
    where: { enrollmentId, examConfig: { courseId: course.id } }
  });

  const byConfig = groupScoresByConfig(grades);
  let weightedSum = 0;
  let weightOfScored = 0;
  let totalWeight = 0;
  let allScored = configs.length > 0;

  for (const config of configs) {
    totalWeight += config.weightPercentage;
    const score = effectiveScore(config.examType, byConfig.get(config.id));
    if (score === undefined) {
      allScored = false;
    } else {
      weightedSum += score * config.weightPercentage;
      weightOfScored += config.weightPercentage;
    }
  }

  const weightedAverage = weightOfScored > 0 ? roundToTwo(weightedSum / weightOfScored) : null;
  const weightsComplete = Math.abs(totalWeight - 100) <= 1e-6;
  const letterGrade = letterGradeFor(
    gradeScale.letterGrades,
    weightedAverage === null ? undefined : weightedAverage
  );

  return {
    courseId: course.id,
    courseName: course.name,
    ...(weightedAverage !== null ? { weightedAverage } : {}),
    ...(letterGrade ? { letterGrade } : {}),
    totalWeight,
    status: courseStatus(
      weightsComplete && allScored,
      weightedAverage,
      gradeScale.passingScore
    )
  };
}

async function getSingleCoursePair(
  studentId: string,
  courseId: string,
  requester: AuthUser
): Promise<ReportPair> {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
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

  return {
    enrollmentId: enrollment.id,
    course: { id: course.id, name: course.name },
    presetId: course.classroom.presetId
  };
}

// A teacher only gets the courses they are assigned to; other roles get all of them.
async function getAllCoursePairs(studentId: string, requester: AuthUser): Promise<ReportPair[]> {
  const enrollments = await prisma.enrollment.findMany({
    where: { studentId },
    select: {
      id: true,
      classroom: {
        select: { presetId: true, courses: { select: { id: true, name: true } } }
      }
    }
  });
  const pairs = enrollments.flatMap((enrollment) =>
    enrollment.classroom.courses.map((course) => ({
      enrollmentId: enrollment.id,
      course,
      presetId: enrollment.classroom.presetId
    }))
  );
  if (requester.role !== "TEACHER") {
    return pairs;
  }

  const assignments = await prisma.courseTeacher.findMany({
    where: { teacherId: requester.id },
    select: { courseId: true }
  });
  const assignedCourseIds = new Set(assignments.map((assignment) => assignment.courseId));
  const assignedPairs = pairs.filter((pair) => assignedCourseIds.has(pair.course.id));
  if (assignedPairs.length === 0) {
    throw new HttpError(
      403,
      "Teacher is not assigned to any of the student's courses",
      "NOT_ASSIGNED"
    );
  }
  return assignedPairs;
}

function overallStatus(courses: CourseReport[]): ReportStatusValue {
  if (courses.length === 0 || courses.some((course) => course.status === "PROVISIONAL")) {
    return "PROVISIONAL";
  }
  return courses.some((course) => course.status === "FAILED") ? "FAILED" : "PASSED";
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

  const fallbackScale = await getActiveGradeScale();
  const pairs = query.courseId
    ? [await getSingleCoursePair(studentId, query.courseId, requester)]
    : await getAllCoursePairs(studentId, requester);

  const presetCache = new Map<string, GradingScale>();
  const courses: CourseReport[] = [];
  for (const pair of pairs) {
    const gradeScale = await resolveGradeScale(pair.presetId, fallbackScale, presetCache);
    courses.push(await computeCourseReport(pair.enrollmentId, pair.course, gradeScale));
  }

  if (query.final) {
    if (courses.some((course) => Math.abs(course.totalWeight - 100) > 1e-6)) {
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

  const status = overallStatus(courses);
  const finalLetterGrade = letterGradeFor(fallbackScale.letterGrades, finalAverage);

  return {
    studentId,
    status,
    finalAverage,
    ...(finalLetterGrade ? { finalLetterGrade } : {}),
    generatedAt: new Date().toISOString(),
    courses
  };
}
