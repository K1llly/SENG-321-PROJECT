import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  institutionPreset: { findFirst: vi.fn() },
  mockExamTemplate: {
    create: vi.fn(),
    delete: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn()
  },
  mockExamTemplateSection: { deleteMany: vi.fn() },
  mockExamSession: { create: vi.fn(), delete: vi.fn(), findMany: vi.fn(), findUnique: vi.fn() },
  mockExamResult: { findMany: vi.fn(), upsert: vi.fn() },
  classroom: { findUnique: vi.fn() },
  courseTeacher: { findFirst: vi.fn() },
  enrollment: { findFirst: vi.fn(), findMany: vi.fn(), findUnique: vi.fn() },
  user: { findUnique: vi.fn() },
  $transaction: vi.fn()
}));

vi.mock("../src/lib/prisma", () => ({ prisma: prismaMock }));

import {
  calculateNet,
  createSession,
  createTemplate,
  deleteSession,
  deleteTemplate,
  getMockExamPolicy,
  getSession,
  getStudentResults,
  getTemplate,
  listSessions,
  listTemplates,
  saveResults,
  scoreSection,
  updateTemplate
} from "../src/modules/mock-exams/mock-exams.service";

const manager = { id: "m1", username: "manager", role: "MANAGER" as const };
const teacher = { id: "t1", username: "teacher", role: "TEACHER" as const };
const student = { id: "s1", username: "student", role: "STUDENT" as const };

const now = new Date("2026-12-23T10:00:00.000Z");
const section = (id: string, position: number, questionCount = 40) => ({
  id,
  templateId: "tpl",
  subject: `Subject ${id}`,
  questionCount,
  position
});

function templateRow(sessions = 0) {
  return {
    id: "tpl",
    name: "TYT",
    description: null,
    wrongPenaltyRatio: 4,
    sections: [section("a", 1), section("b", 2)],
    _count: { sessions },
    createdAt: now,
    updatedAt: now
  };
}

function sessionRow(wrongPenaltyRatio = 4, sections = [section("a", 1), section("b", 2)]) {
  return {
    id: "ses",
    title: "Mock 1",
    templateId: "tpl",
    classroomId: "c1",
    examDate: new Date("2026-12-20T00:00:00.000Z"),
    affectsFinalGrade: false,
    template: { id: "tpl", name: "TYT", wrongPenaltyRatio, sections },
    classroom: { id: "c1", name: "12-A" },
    createdAt: now
  };
}

function enrollmentRow(id: string, results: { sectionId: string; correct: number; wrong: number; blank: number; net: number }[]) {
  return { student: { id, fullName: `Student ${id}`, username: id }, mockExamResults: results };
}

const templateInput = {
  name: "TYT",
  description: null,
  wrongPenaltyRatio: 4,
  sections: [
    { subject: "Turkish", questionCount: 40 },
    { subject: "Maths", questionCount: 30 }
  ]
};
const uniqueViolation = () =>
  new Prisma.PrismaClientKnownRequestError("Unique", { code: "P2002", clientVersion: "test" });

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.$transaction.mockImplementation((work: unknown) =>
    typeof work === "function" ? work(prismaMock) : Promise.all(work as Promise<unknown>[])
  );
});

describe("scoring", () => {
  it.each([
    { correct: 30, wrong: 8, ratio: 4, net: 28 },
    { correct: 14, wrong: 5, ratio: 3, net: 12.33 },
    { correct: 12, wrong: 6, ratio: 0, net: 12 },
    { correct: 0, wrong: 4, ratio: 4, net: -1 }
  ])("$correct correct and $wrong wrong with ratio $ratio is net $net", ({ correct, wrong, ratio, net }) => {
    expect(calculateNet(correct, wrong, ratio)).toBe(net);
  });

  it("derives the blank count and accepts a fully answered section", () => {
    expect(scoreSection(40, 30, 8, 4)).toEqual({ correct: 30, wrong: 8, blank: 2, net: 28 });
    expect(scoreSection(40, 32, 8, 4).blank).toBe(0);
  });

  it("rejects more answers than questions", () => {
    expect(() => scoreSection(40, 33, 8, 4)).toThrow(
      expect.objectContaining({ status: 400, code: "QUESTION_COUNT_EXCEEDED" })
    );
  });

  it("rejects negative counts", () => {
    expect(() => scoreSection(40, -1, 0, 4)).toThrow(expect.objectContaining({ status: 400 }));
  });
});

describe("impact lock", () => {
  it.each([
    { institutionType: "COURSES", allowed: true },
    { institutionType: "HIGH_SCHOOL", allowed: false },
    { institutionType: "UNIVERSITY", allowed: false }
  ])("$institutionType: allowed = $allowed", async ({ institutionType, allowed }) => {
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ institutionType });

    const policy = await getMockExamPolicy();

    expect(policy.affectsFinalGradeAllowed).toBe(allowed);
    expect(policy.reason === null).toBe(allowed);
  });

  it("stays on until the organization is set up", async () => {
    prismaMock.institutionPreset.findFirst.mockResolvedValue(null);

    await expect(getMockExamPolicy()).resolves.toMatchObject({
      institutionType: null,
      affectsFinalGradeAllowed: false
    });
  });
});

describe("templates", () => {
  it("creates a template with numbered sections", async () => {
    prismaMock.mockExamTemplate.create.mockResolvedValue(templateRow());

    const result = await createTemplate(templateInput, manager);

    expect(result).toMatchObject({ totalQuestions: 80, sessionCount: 0, inUse: false });
    const { data } = prismaMock.mockExamTemplate.create.mock.calls[0][0];
    expect(data.createdById).toBe("m1");
    expect(data.sections.create.map((s: { position: number }) => s.position)).toEqual([1, 2]);
  });

  it("treats Turkish upper and lower case as the same subject", async () => {
    const sections = [
      { subject: "İNGİLİZCE", questionCount: 10 },
      { subject: "ingilizce", questionCount: 10 }
    ];

    await expect(createTemplate({ ...templateInput, sections }, manager)).rejects.toMatchObject({
      status: 400,
      code: "DUPLICATE_SECTION"
    });
    expect(prismaMock.mockExamTemplate.create).not.toHaveBeenCalled();
  });

  it("reports a taken name on create and update", async () => {
    prismaMock.mockExamTemplate.create.mockRejectedValue(uniqueViolation());
    prismaMock.mockExamTemplate.findUnique.mockResolvedValue(templateRow());
    prismaMock.mockExamTemplate.update.mockRejectedValue(uniqueViolation());

    const taken = { status: 409, code: "TEMPLATE_NAME_TAKEN" };
    await expect(createTemplate(templateInput, manager)).rejects.toMatchObject(taken);
    await expect(updateTemplate("tpl", templateInput)).rejects.toMatchObject(taken);
  });

  it("passes other database errors on", async () => {
    prismaMock.mockExamTemplate.create.mockRejectedValue(new Error("connection lost"));

    await expect(createTemplate(templateInput, manager)).rejects.toThrow("connection lost");
  });

  it("replaces the sections of an unused template", async () => {
    prismaMock.mockExamTemplate.findUnique.mockResolvedValue(templateRow());
    prismaMock.mockExamTemplate.update.mockResolvedValue(templateRow());

    await updateTemplate("tpl", templateInput);

    expect(prismaMock.mockExamTemplateSection.deleteMany).toHaveBeenCalledWith({
      where: { templateId: "tpl" }
    });
  });

  it("freezes a template that a session uses", async () => {
    prismaMock.mockExamTemplate.findUnique.mockResolvedValue(templateRow(1));

    const inUse = { status: 409, code: "TEMPLATE_IN_USE" };
    await expect(updateTemplate("tpl", templateInput)).rejects.toMatchObject(inUse);
    await expect(deleteTemplate("tpl")).rejects.toMatchObject(inUse);
    expect(prismaMock.mockExamTemplateSection.deleteMany).not.toHaveBeenCalled();
    expect(prismaMock.mockExamTemplate.delete).not.toHaveBeenCalled();
  });

  it("lists templates and deletes an unused one", async () => {
    prismaMock.mockExamTemplate.findMany.mockResolvedValue([templateRow(), templateRow(2)]);
    prismaMock.mockExamTemplate.findUnique.mockResolvedValue(templateRow());

    expect((await listTemplates()).map((t) => t.inUse)).toEqual([false, true]);
    await deleteTemplate("tpl");
    expect(prismaMock.mockExamTemplate.delete).toHaveBeenCalledWith({ where: { id: "tpl" } });
  });

  it("returns 404 for an unknown template", async () => {
    prismaMock.mockExamTemplate.findUnique.mockResolvedValue(null);

    await expect(getTemplate("nope")).rejects.toMatchObject({ status: 404, code: "TEMPLATE_NOT_FOUND" });
  });
});

describe("sessions", () => {
  const input = {
    templateId: "tpl",
    classroomId: "c1",
    title: "Mock 1",
    examDate: "2026-12-20",
    affectsFinalGrade: false
  };

  beforeEach(() => {
    prismaMock.mockExamTemplate.findUnique.mockResolvedValue({ id: "tpl" });
    prismaMock.classroom.findUnique.mockResolvedValue({ id: "c1" });
    prismaMock.mockExamSession.create.mockResolvedValue(sessionRow());
  });

  it("applies a template to a class", async () => {
    await expect(createSession(input, manager)).resolves.toMatchObject({
      examDate: "2026-12-20",
      participantCount: 0,
      template: { totalQuestions: 80 }
    });
  });

  it("rejects an unknown template or class", async () => {
    prismaMock.mockExamTemplate.findUnique.mockResolvedValueOnce(null);
    await expect(createSession(input, manager)).rejects.toMatchObject({ code: "TEMPLATE_NOT_FOUND" });

    prismaMock.classroom.findUnique.mockResolvedValueOnce(null);
    await expect(createSession(input, manager)).rejects.toMatchObject({ code: "CLASS_NOT_FOUND" });
  });

  it("allows an effect on the final grade only for private courses", async () => {
    prismaMock.institutionPreset.findFirst.mockResolvedValueOnce({ institutionType: "HIGH_SCHOOL" });
    await expect(createSession({ ...input, affectsFinalGrade: true }, manager)).rejects.toMatchObject({
      status: 400,
      code: "MOCK_EXAM_CANNOT_AFFECT_OFFICIAL_GRADE"
    });
    expect(prismaMock.mockExamSession.create).not.toHaveBeenCalled();

    prismaMock.institutionPreset.findFirst.mockResolvedValueOnce({ institutionType: "COURSES" });
    await createSession({ ...input, affectsFinalGrade: true }, manager);
    expect(prismaMock.mockExamSession.create.mock.calls[0][0].data.affectsFinalGrade).toBe(true);
  });

  it("rejects an invalid date", async () => {
    await expect(createSession({ ...input, examDate: "2026-13-01" }, manager)).rejects.toMatchObject({
      status: 400
    });
  });

  it("lists sessions with the number of participants", async () => {
    prismaMock.mockExamSession.findMany.mockResolvedValue([sessionRow()]);
    prismaMock.mockExamResult.findMany.mockResolvedValue([
      { sessionId: "ses", enrollmentId: "e1" },
      { sessionId: "ses", enrollmentId: "e2" }
    ]);

    const [session] = await listSessions({ classId: "c1" }, manager);

    expect(session.participantCount).toBe(2);
  });

  it.each([
    { requester: manager, scope: {} },
    { requester: teacher, scope: { classroom: { courses: { some: { teachers: { some: { teacherId: "t1" } } } } } } },
    { requester: student, scope: { classroom: { enrollments: { some: { studentId: "s1" } } } } }
  ])("limits the list for $requester.role", async ({ requester, scope }) => {
    prismaMock.mockExamSession.findMany.mockResolvedValue([]);

    await expect(listSessions({}, requester)).resolves.toEqual([]);

    expect(prismaMock.mockExamSession.findMany.mock.calls[0][0].where.AND[0]).toEqual(scope);
  });

  it("deletes a session and returns 404 for an unknown one", async () => {
    prismaMock.mockExamSession.findUnique.mockResolvedValueOnce(sessionRow());
    await deleteSession("ses");
    expect(prismaMock.mockExamSession.delete).toHaveBeenCalledWith({ where: { id: "ses" } });

    prismaMock.mockExamSession.findUnique.mockResolvedValueOnce(null);
    await expect(deleteSession("nope")).rejects.toMatchObject({ status: 404, code: "SESSION_NOT_FOUND" });
  });
});

describe("session detail", () => {
  const full = enrollmentRow("s1", [
    { sectionId: "a", correct: 30, wrong: 8, blank: 2, net: 28 },
    { sectionId: "b", correct: 20, wrong: 0, blank: 20, net: 20 }
  ]);
  const partial = enrollmentRow("s2", [{ sectionId: "a", correct: 10, wrong: 0, blank: 30, net: 10 }]);

  beforeEach(() => {
    prismaMock.mockExamSession.findUnique.mockResolvedValue(sessionRow());
  });

  it("gives the manager totals and class averages without absent students", async () => {
    prismaMock.enrollment.findMany.mockResolvedValue([full, partial, enrollmentRow("s3", [])]);

    const detail = await getSession("ses", manager);

    expect(detail.participantCount).toBe(2);
    expect(detail.students.map(({ totalNet, hasResults, complete }) => ({ totalNet, hasResults, complete }))).toEqual([
      { totalNet: 48, hasResults: true, complete: true },
      { totalNet: 10, hasResults: true, complete: false },
      { totalNet: 0, hasResults: false, complete: false }
    ]);
    expect(detail.sections.map((s) => s.averageNet)).toEqual([19, 20]);
    expect(detail.averageNet).toBe(29);
  });

  it("gives a student only their own row and no averages", async () => {
    prismaMock.enrollment.findUnique.mockResolvedValue({ id: "e1" });
    prismaMock.enrollment.findMany.mockResolvedValue([full]);

    const detail = await getSession("ses", student);

    expect(prismaMock.enrollment.findMany.mock.calls[0][0].where).toEqual({
      classroomId: "c1",
      studentId: "s1"
    });
    expect(detail.averageNet).toBeNull();
    expect(detail.sections.every((s) => s.averageNet === null)).toBe(true);
  });

  it("has no average before results are entered", async () => {
    prismaMock.enrollment.findMany.mockResolvedValue([]);

    await expect(getSession("ses", manager)).resolves.toMatchObject({ averageNet: null, participantCount: 0 });
  });

  it("rejects an unassigned teacher and a student from another class", async () => {
    prismaMock.courseTeacher.findFirst.mockResolvedValue(null);
    prismaMock.enrollment.findUnique.mockResolvedValue(null);

    await expect(getSession("ses", teacher)).rejects.toMatchObject({ status: 403, code: "NOT_ASSIGNED" });
    await expect(getSession("ses", student)).rejects.toMatchObject({ status: 403 });
  });
});

describe("saveResults", () => {
  const answer = { sectionId: "a", correct: 30, wrong: 8 };
  const save = (results: { studentId: string; sections: (typeof answer)[] }[]) =>
    saveResults("ses", { results }, teacher);

  beforeEach(() => {
    prismaMock.mockExamSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.courseTeacher.findFirst.mockResolvedValue({ courseId: "x" });
    prismaMock.enrollment.findMany.mockResolvedValue([
      { ...enrollmentRow("s1", []), id: "e1", studentId: "s1" }
    ]);
  });

  it("stores the calculated blank and net", async () => {
    await save([{ studentId: "s1", sections: [answer] }]);

    const { create, update } = prismaMock.mockExamResult.upsert.mock.calls[0][0];
    const score = { correct: 30, wrong: 8, blank: 2, net: 28, enteredById: "t1" };
    expect(create).toEqual({ sessionId: "ses", enrollmentId: "e1", sectionId: "a", ...score });
    expect(update).toEqual(score);
  });

  it.each([
    {
      name: "a repeated student",
      code: "DUPLICATE_STUDENT",
      results: [
        { studentId: "s1", sections: [answer] },
        { studentId: "s1", sections: [answer] }
      ]
    },
    { name: "a student from another class", code: "STUDENT_NOT_ENROLLED", results: [{ studentId: "s9", sections: [answer] }] },
    { name: "a repeated section", code: "DUPLICATE_SECTION", results: [{ studentId: "s1", sections: [answer, answer] }] },
    {
      name: "a section of another template",
      code: "SECTION_NOT_IN_TEMPLATE",
      results: [{ studentId: "s1", sections: [{ ...answer, sectionId: "z" }] }]
    },
    {
      name: "too many answers in a later section",
      code: "QUESTION_COUNT_EXCEEDED",
      results: [{ studentId: "s1", sections: [answer, { sectionId: "b", correct: 40, wrong: 1 }] }]
    }
  ])("rejects $name and saves nothing", async ({ code, results }) => {
    await expect(save(results)).rejects.toMatchObject({ status: 400, code });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects a teacher of another class", async () => {
    prismaMock.courseTeacher.findFirst.mockResolvedValue(null);

    await expect(save([{ studentId: "s1", sections: [answer] }])).rejects.toMatchObject({
      status: 403,
      code: "NOT_ASSIGNED"
    });
  });
});

describe("student history", () => {
  const resultRow = (sectionId: string, correct: number, wrong: number, net: number) => ({
    sessionId: "ses",
    sectionId,
    correct,
    wrong,
    blank: 40 - correct - wrong,
    net,
    section: section(sectionId, 1),
    session: sessionRow()
  });

  beforeEach(() => {
    prismaMock.user.findUnique.mockResolvedValue({ role: "STUDENT" });
  });

  it("groups the results by session", async () => {
    prismaMock.mockExamResult.findMany.mockResolvedValue([resultRow("a", 30, 8, 28), resultRow("b", 20, 0, 20)]);

    const history = await getStudentResults("s1", student);

    expect(history.sessions).toHaveLength(1);
    expect(history.sessions[0]).toMatchObject({
      examDate: "2026-12-20",
      totalCorrect: 50,
      totalWrong: 8,
      totalBlank: 22,
      totalNet: 48
    });
  });

  it("limits a teacher to the classes they teach", async () => {
    prismaMock.enrollment.findFirst.mockResolvedValue({ id: "e1" });
    prismaMock.mockExamResult.findMany.mockResolvedValue([]);

    await getStudentResults("s1", teacher);

    expect(prismaMock.mockExamResult.findMany.mock.calls[0][0].where.session).toEqual({
      classroom: { courses: { some: { teachers: { some: { teacherId: "t1" } } } } }
    });
  });

  it("rejects another student and a teacher who does not teach the student", async () => {
    prismaMock.enrollment.findFirst.mockResolvedValue(null);

    await expect(getStudentResults("s2", student)).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    await expect(getStudentResults("s1", teacher)).rejects.toMatchObject({ status: 403, code: "NOT_ASSIGNED" });
  });

  it("returns 404 when the user is not a student", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ role: "TEACHER" });

    await expect(getStudentResults("t1", manager)).rejects.toMatchObject({ status: 404, code: "STUDENT_NOT_FOUND" });
  });
});

// Three sections with 1 correct and 1 wrong at ratio 3: 3 - 3 / 3 = 2, not 3 x 0.67 = 2.01.
describe("total net is calculated from the totals, not from rounded section nets", () => {
  const sections = [section("a", 1, 20), section("b", 2, 20), section("c", 3, 20)];
  const results = sections.map(({ id }) => ({ sectionId: id, correct: 1, wrong: 1, blank: 18, net: 0.67 }));

  it("in the session detail", async () => {
    prismaMock.mockExamSession.findUnique.mockResolvedValue(sessionRow(3, sections));
    prismaMock.enrollment.findMany.mockResolvedValue([enrollmentRow("s1", results)]);

    expect((await getSession("ses", manager)).students[0].totalNet).toBe(2);
  });

  it("in the student history", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ role: "STUDENT" });
    prismaMock.mockExamResult.findMany.mockResolvedValue(
      results.map((result, index) => ({
        ...result,
        sessionId: "ses",
        section: sections[index],
        session: sessionRow(3, sections)
      }))
    );

    expect((await getStudentResults("s1", student)).sessions[0].totalNet).toBe(2);
  });
});
