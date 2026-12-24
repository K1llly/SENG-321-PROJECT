import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/error";
import type { AuthUser } from "../../types/auth";
import type {
  CreateSessionInput,
  SaveResultsInput,
  SessionListQuery,
  TemplateInput
} from "./mock-exams.schema";

// ---------------------------------------------------------------------------------------------
// Scoring rules (pure, no database)
// ---------------------------------------------------------------------------------------------

function roundToTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

// Net = correct - wrong / ratio. A ratio of 0 means wrong answers carry no penalty.
export function calculateNet(correct: number, wrong: number, wrongPenaltyRatio: number): number {
  const penalty = wrongPenaltyRatio > 0 ? wrong / wrongPenaltyRatio : 0;
  return roundToTwo(correct - penalty);
}

// Validates one section's answers and derives the blank and net values from them.
export function scoreSection(
  questionCount: number,
  correct: number,
  wrong: number,
  wrongPenaltyRatio: number
): { correct: number; wrong: number; blank: number; net: number } {
  if (correct < 0 || wrong < 0) {
    throw new HttpError(400, "Correct and wrong counts cannot be negative", "VALIDATION_ERROR");
  }
  if (correct + wrong > questionCount) {
    throw new HttpError(
      400,
      `Correct + wrong (${correct + wrong}) exceeds the question count (${questionCount})`,
      "QUESTION_COUNT_EXCEEDED"
    );
  }
  return {
    correct,
    wrong,
    blank: questionCount - correct - wrong,
    net: calculateNet(correct, wrong, wrongPenaltyRatio)
  };
}

// ---------------------------------------------------------------------------------------------
// Impact lock: only private courses may let a mock exam count towards the official grade.
// ---------------------------------------------------------------------------------------------

export async function getMockExamPolicy() {
  const preset = await prisma.institutionPreset.findFirst({
    orderBy: { updatedAt: "desc" },
    select: { institutionType: true }
  });
  const institutionType = preset?.institutionType ?? null;
  const affectsFinalGradeAllowed = institutionType === "COURSES";
  return {
    institutionType,
    affectsFinalGradeAllowed,
    reason: affectsFinalGradeAllowed
      ? null
      : institutionType
        ? "Mock exams are practice only at schools and universities; they cannot change official grades or report cards."
        : "Set up the organization first. Until then mock exams cannot affect official grades."
  };
}

// ---------------------------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------------------------

const templateInclude = {
  sections: { orderBy: { position: "asc" } },
  _count: { select: { sessions: true } }
} as const;

type TemplateRow = Prisma.MockExamTemplateGetPayload<{ include: typeof templateInclude }>;

function toTemplate(row: TemplateRow) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    wrongPenaltyRatio: row.wrongPenaltyRatio,
    totalQuestions: row.sections.reduce((sum, section) => sum + section.questionCount, 0),
    sections: row.sections.map((section) => ({
      id: section.id,
      subject: section.subject,
      questionCount: section.questionCount,
      position: section.position
    })),
    sessionCount: row._count.sessions,
    inUse: row._count.sessions > 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function assertUniqueSubjects(input: TemplateInput): void {
  const subjects = input.sections.map((section) => section.subject.toLocaleLowerCase("tr"));
  if (new Set(subjects).size !== subjects.length) {
    throw new HttpError(400, "Each section subject must be unique", "DUPLICATE_SECTION");
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

async function findTemplateOrThrow(templateId: string): Promise<TemplateRow> {
  const template = await prisma.mockExamTemplate.findUnique({
    where: { id: templateId },
    include: templateInclude
  });
  if (!template) {
    throw new HttpError(404, "Mock exam template not found", "TEMPLATE_NOT_FOUND");
  }
  return template;
}

export async function listTemplates() {
  const rows = await prisma.mockExamTemplate.findMany({
    include: templateInclude,
    orderBy: { name: "asc" }
  });
  return rows.map(toTemplate);
}

export async function getTemplate(templateId: string) {
  return toTemplate(await findTemplateOrThrow(templateId));
}

export async function createTemplate(input: TemplateInput, requester: AuthUser) {
  assertUniqueSubjects(input);
  try {
    const row = await prisma.mockExamTemplate.create({
      data: {
        name: input.name,
        description: input.description,
        wrongPenaltyRatio: input.wrongPenaltyRatio,
        createdById: requester.id,
        sections: {
          create: input.sections.map((section, index) => ({
            subject: section.subject,
            questionCount: section.questionCount,
            position: index + 1
          }))
        }
      },
      include: templateInclude
    });
    return toTemplate(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "A template with this name already exists", "TEMPLATE_NAME_TAKEN");
    }
    throw error;
  }
}

// Results point at template sections and were scored with its penalty, so a template that has
// sessions is frozen; copy it under a new name instead.
export async function updateTemplate(templateId: string, input: TemplateInput) {
  assertUniqueSubjects(input);
  const existing = await findTemplateOrThrow(templateId);
  if (existing._count.sessions > 0) {
    throw new HttpError(
      409,
      "This template is already used by a mock exam session and cannot be changed",
      "TEMPLATE_IN_USE"
    );
  }

  try {
    const row = await prisma.$transaction(async (tx) => {
      await tx.mockExamTemplateSection.deleteMany({ where: { templateId } });
      return tx.mockExamTemplate.update({
        where: { id: templateId },
        data: {
          name: input.name,
          description: input.description,
          wrongPenaltyRatio: input.wrongPenaltyRatio,
          sections: {
            create: input.sections.map((section, index) => ({
              subject: section.subject,
              questionCount: section.questionCount,
              position: index + 1
            }))
          }
        },
        include: templateInclude
      });
    });
    return toTemplate(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "A template with this name already exists", "TEMPLATE_NAME_TAKEN");
    }
    throw error;
  }
}

export async function deleteTemplate(templateId: string): Promise<void> {
  const existing = await findTemplateOrThrow(templateId);
  if (existing._count.sessions > 0) {
    throw new HttpError(
      409,
      "This template is already used by a mock exam session and cannot be deleted",
      "TEMPLATE_IN_USE"
    );
  }
  await prisma.mockExamTemplate.delete({ where: { id: templateId } });
}

// ---------------------------------------------------------------------------------------------
// Access helpers
// ---------------------------------------------------------------------------------------------

async function isAssignedTeacher(classroomId: string, teacherId: string): Promise<boolean> {
  const assignment = await prisma.courseTeacher.findFirst({
    where: { teacherId, course: { classroomId } },
    select: { courseId: true }
  });
  return assignment !== null;
}

async function isEnrolled(classroomId: string, studentId: string): Promise<boolean> {
  const enrollment = await prisma.enrollment.findUnique({
    where: { studentId_classroomId: { studentId, classroomId } },
    select: { id: true }
  });
  return enrollment !== null;
}

async function assertCanViewSession(classroomId: string, requester: AuthUser): Promise<void> {
  if (requester.role === "TEACHER" && !(await isAssignedTeacher(classroomId, requester.id))) {
    throw new HttpError(403, "You are not assigned to this class", "NOT_ASSIGNED");
  }
  if (requester.role === "STUDENT" && !(await isEnrolled(classroomId, requester.id))) {
    throw new HttpError(403, "You are not enrolled in this class", "FORBIDDEN");
  }
}

// Sessions visible to the requester: all for managers, taught classes for teachers,
// enrolled classes for students.
function sessionScope(requester: AuthUser): Prisma.MockExamSessionWhereInput {
  if (requester.role === "TEACHER") {
    return { classroom: { courses: { some: { teachers: { some: { teacherId: requester.id } } } } } };
  }
  if (requester.role === "STUDENT") {
    return { classroom: { enrollments: { some: { studentId: requester.id } } } };
  }
  return {};
}

// ---------------------------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------------------------

function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const sessionInclude = {
  template: { include: { sections: { orderBy: { position: "asc" } } } },
  classroom: { select: { id: true, name: true } }
} as const;

type SessionRow = Prisma.MockExamSessionGetPayload<{ include: typeof sessionInclude }>;

// affectsFinalGradeAllowed re-applies the impact lock when a session is read, so a session created
// while the institution was a course stops counting once it becomes a school or university.
function toSessionSummary(
  row: SessionRow,
  participantCount: number | null,
  affectsFinalGradeAllowed = true
) {
  return {
    id: row.id,
    title: row.title,
    examDate: toDateOnly(row.examDate),
    affectsFinalGrade: row.affectsFinalGrade && affectsFinalGradeAllowed,
    classroom: row.classroom,
    template: {
      id: row.template.id,
      name: row.template.name,
      wrongPenaltyRatio: row.template.wrongPenaltyRatio,
      totalQuestions: row.template.sections.reduce((sum, s) => sum + s.questionCount, 0)
    },
    participantCount,
    createdAt: row.createdAt
  };
}

async function participantCounts(sessionIds: string[]): Promise<Map<string, number>> {
  if (sessionIds.length === 0) {
    return new Map();
  }
  const rows = await prisma.mockExamResult.findMany({
    where: { sessionId: { in: sessionIds } },
    select: { sessionId: true, enrollmentId: true },
    distinct: ["sessionId", "enrollmentId"]
  });
  const counts = new Map<string, number>();
  for (const row of rows) {
    counts.set(row.sessionId, (counts.get(row.sessionId) ?? 0) + 1);
  }
  return counts;
}

export async function createSession(input: CreateSessionInput, requester: AuthUser) {
  const [template, classroom] = await Promise.all([
    prisma.mockExamTemplate.findUnique({ where: { id: input.templateId }, select: { id: true } }),
    prisma.classroom.findUnique({ where: { id: input.classroomId }, select: { id: true } })
  ]);
  if (!template) {
    throw new HttpError(404, "Mock exam template not found", "TEMPLATE_NOT_FOUND");
  }
  if (!classroom) {
    throw new HttpError(404, "Class not found", "CLASS_NOT_FOUND");
  }

  if (input.affectsFinalGrade) {
    const policy = await getMockExamPolicy();
    if (!policy.affectsFinalGradeAllowed) {
      throw new HttpError(
        400,
        policy.reason ?? "Mock exams cannot affect official grades",
        "MOCK_EXAM_CANNOT_AFFECT_OFFICIAL_GRADE"
      );
    }
  }

  const examDate = new Date(`${input.examDate}T00:00:00.000Z`);
  if (Number.isNaN(examDate.getTime()) || toDateOnly(examDate) !== input.examDate) {
    throw new HttpError(400, "examDate is not a valid date", "VALIDATION_ERROR");
  }

  const row = await prisma.mockExamSession.create({
    data: {
      templateId: input.templateId,
      classroomId: input.classroomId,
      title: input.title,
      examDate,
      affectsFinalGrade: input.affectsFinalGrade,
      createdById: requester.id
    },
    include: sessionInclude
  });
  return toSessionSummary(row, 0);
}

export async function listSessions(query: SessionListQuery, requester: AuthUser) {
  const rows = await prisma.mockExamSession.findMany({
    where: {
      AND: [sessionScope(requester), query.classId ? { classroomId: query.classId } : {}]
    },
    include: sessionInclude,
    orderBy: [{ examDate: "desc" }, { createdAt: "desc" }]
  });
  const { affectsFinalGradeAllowed } = await getMockExamPolicy();
  // Students do not get class participation figures, in the list or in the detail.
  if (requester.role === "STUDENT") {
    return rows.map((row) => toSessionSummary(row, null, affectsFinalGradeAllowed));
  }
  const counts = await participantCounts(rows.map((row) => row.id));
  return rows.map((row) =>
    toSessionSummary(row, counts.get(row.id) ?? 0, affectsFinalGradeAllowed)
  );
}

async function findSessionOrThrow(sessionId: string): Promise<SessionRow> {
  const session = await prisma.mockExamSession.findUnique({
    where: { id: sessionId },
    include: sessionInclude
  });
  if (!session) {
    throw new HttpError(404, "Mock exam session not found", "SESSION_NOT_FOUND");
  }
  return session;
}

// The session with one row per student (a student only receives their own row), each carrying
// every section's correct / wrong / blank / net and the totals.
export async function getSession(sessionId: string, requester: AuthUser) {
  const session = await findSessionOrThrow(sessionId);
  await assertCanViewSession(session.classroomId, requester);

  const sections = session.template.sections;
  const enrollments = await prisma.enrollment.findMany({
    where: {
      classroomId: session.classroomId,
      ...(requester.role === "STUDENT" ? { studentId: requester.id } : {})
    },
    include: {
      student: { select: { id: true, fullName: true, username: true } },
      mockExamResults: { where: { sessionId } }
    },
    orderBy: { enrolledAt: "asc" }
  });

  const students = enrollments.map((enrollment) => {
    const bySection = new Map(enrollment.mockExamResults.map((r) => [r.sectionId, r]));
    const sectionResults = sections.map((section) => {
      const result = bySection.get(section.id);
      return {
        sectionId: section.id,
        subject: section.subject,
        questionCount: section.questionCount,
        correct: result?.correct ?? null,
        wrong: result?.wrong ?? null,
        blank: result?.blank ?? null,
        net: result?.net ?? null
      };
    });
    const entered = sectionResults.filter((s) => s.net !== null);
    const sum = (pick: (s: (typeof entered)[number]) => number) =>
      entered.reduce((total, s) => total + pick(s), 0);
    return {
      studentId: enrollment.student.id,
      fullName: enrollment.student.fullName,
      username: enrollment.student.username,
      hasResults: entered.length > 0,
      complete: entered.length === sections.length,
      sections: sectionResults,
      totalCorrect: sum((s) => s.correct ?? 0),
      totalWrong: sum((s) => s.wrong ?? 0),
      totalBlank: sum((s) => s.blank ?? 0),
      totalNet: calculateNet(
        sum((s) => s.correct ?? 0),
        sum((s) => s.wrong ?? 0),
        session.template.wrongPenaltyRatio
      )
    };
  });

  const participants = students.filter((student) => student.hasResults);
  const average = (values: number[]) =>
    values.length > 0 ? roundToTwo(values.reduce((a, b) => a + b, 0) / values.length) : null;

  return {
    ...toSessionSummary(
      session,
      requester.role === "STUDENT" ? null : participants.length,
      (await getMockExamPolicy()).affectsFinalGradeAllowed
    ),
    sections: sections.map((section) => ({
      id: section.id,
      subject: section.subject,
      questionCount: section.questionCount,
      position: section.position,
      averageNet:
        requester.role === "STUDENT"
          ? null
          : average(
              participants
                .map((p) => p.sections.find((s) => s.sectionId === section.id)?.net)
                .filter((net): net is number => typeof net === "number")
            )
    })),
    averageNet: requester.role === "STUDENT" ? null : average(participants.map((p) => p.totalNet)),
    students
  };
}

export async function deleteSession(sessionId: string): Promise<void> {
  await findSessionOrThrow(sessionId);
  await prisma.mockExamSession.delete({ where: { id: sessionId } });
}

// Teacher of the class enters (or corrects) correct / wrong counts; blank and net are derived.
export async function saveResults(sessionId: string, input: SaveResultsInput, requester: AuthUser) {
  const session = await findSessionOrThrow(sessionId);
  if (!(await isAssignedTeacher(session.classroomId, requester.id))) {
    throw new HttpError(403, "You are not assigned to this class", "NOT_ASSIGNED");
  }

  const studentIds = input.results.map((result) => result.studentId);
  if (new Set(studentIds).size !== studentIds.length) {
    throw new HttpError(400, "A student appears more than once", "DUPLICATE_STUDENT");
  }

  const enrollments = await prisma.enrollment.findMany({
    where: { classroomId: session.classroomId, studentId: { in: studentIds } },
    select: { id: true, studentId: true }
  });
  const enrollmentByStudent = new Map(enrollments.map((e) => [e.studentId, e.id]));
  const missing = studentIds.filter((id) => !enrollmentByStudent.has(id));
  if (missing.length > 0) {
    throw new HttpError(
      400,
      `Students not enrolled in this class: ${missing.join(", ")}`,
      "STUDENT_NOT_ENROLLED"
    );
  }

  const sectionById = new Map(session.template.sections.map((s) => [s.id, s]));
  const ratio = session.template.wrongPenaltyRatio;

  const writes = input.results.flatMap((result) => {
    const sectionIds = result.sections.map((s) => s.sectionId);
    if (new Set(sectionIds).size !== sectionIds.length) {
      throw new HttpError(400, "A section appears more than once for a student", "DUPLICATE_SECTION");
    }
    const enrollmentId = enrollmentByStudent.get(result.studentId) as string;
    return result.sections.map((answer) => {
      const section = sectionById.get(answer.sectionId);
      if (!section) {
        throw new HttpError(
          400,
          `Section ${answer.sectionId} does not belong to this mock exam`,
          "SECTION_NOT_IN_TEMPLATE"
        );
      }
      const score = scoreSection(section.questionCount, answer.correct, answer.wrong, ratio);
      return prisma.mockExamResult.upsert({
        where: {
          sessionId_enrollmentId_sectionId: { sessionId, enrollmentId, sectionId: section.id }
        },
        update: { ...score, enteredById: requester.id },
        create: { sessionId, enrollmentId, sectionId: section.id, ...score, enteredById: requester.id }
      });
    });
  });

  await prisma.$transaction(writes);
  return getSession(sessionId, requester);
}

// ---------------------------------------------------------------------------------------------
// Student history
// ---------------------------------------------------------------------------------------------

async function assertCanViewStudent(studentId: string, requester: AuthUser): Promise<void> {
  if (requester.role === "STUDENT") {
    if (requester.id !== studentId) {
      throw new HttpError(403, "Students can only view their own results", "FORBIDDEN");
    }
    return;
  }
  if (requester.role === "TEACHER") {
    const shared = await prisma.enrollment.findFirst({
      where: {
        studentId,
        classroom: { courses: { some: { teachers: { some: { teacherId: requester.id } } } } }
      },
      select: { id: true }
    });
    if (!shared) {
      throw new HttpError(403, "You do not teach this student", "NOT_ASSIGNED");
    }
  }
}

export async function getStudentResults(studentId: string, requester: AuthUser) {
  await assertCanViewStudent(studentId, requester);

  const student = await prisma.user.findUnique({
    where: { id: studentId },
    select: { role: true }
  });
  if (!student || student.role !== "STUDENT") {
    throw new HttpError(404, "Student not found", "STUDENT_NOT_FOUND");
  }

  // A teacher only sees sessions of the classes they teach.
  const teacherScope: Prisma.MockExamSessionWhereInput =
    requester.role === "TEACHER" ? sessionScope(requester) : {};

  const rows = await prisma.mockExamResult.findMany({
    where: { enrollment: { studentId }, session: teacherScope },
    include: { session: { include: sessionInclude }, section: true },
    orderBy: [{ session: { examDate: "desc" } }, { section: { position: "asc" } }]
  });

  const { affectsFinalGradeAllowed } = await getMockExamPolicy();
  const bySession = new Map<string, typeof rows>();
  for (const row of rows) {
    bySession.set(row.sessionId, [...(bySession.get(row.sessionId) ?? []), row]);
  }

  const sessions = [...bySession.values()].map((results) => {
    const session = results[0].session;
    const sum = (pick: (r: (typeof results)[number]) => number) =>
      results.reduce((total, r) => total + pick(r), 0);
    return {
      id: session.id,
      title: session.title,
      examDate: toDateOnly(session.examDate),
      affectsFinalGrade: session.affectsFinalGrade && affectsFinalGradeAllowed,
      classroom: session.classroom,
      template: {
        id: session.template.id,
        name: session.template.name,
        wrongPenaltyRatio: session.template.wrongPenaltyRatio,
        totalQuestions: session.template.sections.reduce((total, s) => total + s.questionCount, 0)
      },
      sections: results.map((r) => ({
        sectionId: r.sectionId,
        subject: r.section.subject,
        questionCount: r.section.questionCount,
        correct: r.correct,
        wrong: r.wrong,
        blank: r.blank,
        net: r.net
      })),
      totalCorrect: sum((r) => r.correct),
      totalWrong: sum((r) => r.wrong),
      totalBlank: sum((r) => r.blank),
      totalNet: calculateNet(
        sum((r) => r.correct),
        sum((r) => r.wrong),
        session.template.wrongPenaltyRatio
      )
    };
  });

  return { studentId, sessions };
}
