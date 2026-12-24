import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/lib/prisma";
import {
  createSession,
  createTemplate,
  deleteSession,
  deleteTemplate,
  getStudentResults,
  saveResults,
  updateTemplate
} from "../../src/modules/mock-exams/mock-exams.service";

const runIntegration = process.env.RUN_INTEGRATION === "1";

async function clearDomainData(): Promise<void> {
  await prisma.mockExamSession.deleteMany();
  await prisma.mockExamTemplate.deleteMany();
  await prisma.classroom.deleteMany();
  await prisma.institutionPreset.deleteMany();
}

describe.runIf(runIntegration)("US-07 mock exams integration", () => {
  const ids: Record<string, string> = {};
  let classroomId: string;

  const manager = () => ({ id: ids.manager, username: "manager_me_it", role: "MANAGER" as const });
  const teacher = () => ({ id: ids.teacher, username: "teacher_me_it", role: "TEACHER" as const });
  const student = () => ({ id: ids.student, username: "student_me_it", role: "STUDENT" as const });

  const templateInput = {
    name: "TYT",
    description: null,
    wrongPenaltyRatio: 4,
    sections: [
      { subject: "Turkish", questionCount: 40 },
      { subject: "Maths", questionCount: 40 }
    ]
  };

  async function openSession() {
    const template = await createTemplate(templateInput, manager());
    const session = await createSession(
      { templateId: template.id, classroomId, title: "Mock 1", examDate: "2026-12-20", affectsFinalGrade: false },
      manager()
    );
    return { template, session };
  }

  function enter(sessionId: string, sectionId: string, correct: number, wrong: number) {
    return saveResults(
      sessionId,
      { results: [{ studentId: ids.student, sections: [{ sectionId, correct, wrong }] }] },
      teacher()
    );
  }

  beforeAll(async () => {
    await clearDomainData();
    await prisma.user.deleteMany();
    for (const role of ["MANAGER", "TEACHER", "STUDENT"] as const) {
      const name = role.toLowerCase();
      const user = await prisma.user.create({
        data: { username: `${name}_me_it`, passwordHash: "x", fullName: name, role }
      });
      ids[name] = user.id;
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await clearDomainData();
    const classroom = await prisma.classroom.create({
      data: {
        name: "12-A",
        capacity: 5,
        enrollments: { create: { studentId: ids.student } },
        courses: { create: { name: "Maths", teachers: { create: { teacherId: ids.teacher } } } }
      }
    });
    classroomId = classroom.id;
  });

  it("stores results and overwrites them when the teacher corrects a section", async () => {
    const { template, session } = await openSession();
    await enter(session.id, template.sections[0].id, 10, 0);
    await enter(session.id, template.sections[0].id, 30, 8);

    const history = await getStudentResults(ids.student, student());

    expect(await prisma.mockExamResult.count()).toBe(1);
    expect(history.sessions).toEqual([
      expect.objectContaining({ examDate: "2026-12-20", totalCorrect: 30, totalBlank: 2, totalNet: 28 })
    ]);
  });

  it("rejects a second template with the same name", async () => {
    await createTemplate(templateInput, manager());

    await expect(createTemplate(templateInput, manager())).rejects.toMatchObject({
      status: 409,
      code: "TEMPLATE_NAME_TAKEN"
    });
  });

  it("replaces the sections of an unused template", async () => {
    const template = await createTemplate(templateInput, manager());

    const updated = await updateTemplate(template.id, {
      ...templateInput,
      sections: [{ subject: "Maths", questionCount: 20 }]
    });

    expect(updated.totalQuestions).toBe(20);
    expect(await prisma.mockExamTemplateSection.count()).toBe(1);
  });

  it("releases the template and removes the results when the session is deleted", async () => {
    const { template, session } = await openSession();
    await enter(session.id, template.sections[0].id, 30, 8);
    await expect(deleteTemplate(template.id)).rejects.toMatchObject({ code: "TEMPLATE_IN_USE" });

    await deleteSession(session.id);

    expect(await prisma.mockExamResult.count()).toBe(0);
    await expect(deleteTemplate(template.id)).resolves.toBeUndefined();
  });

  it("follows the current institution for the impact lock", async () => {
    const { template } = await openSession();
    const affecting = () =>
      createSession(
        { templateId: template.id, classroomId, title: "Mock 2", examDate: "2026-12-21", affectsFinalGrade: true },
        manager()
      );
    const setInstitution = async (institutionType: "HIGH_SCHOOL" | "COURSES") => {
      await prisma.institutionPreset.deleteMany();
      await prisma.institutionPreset.create({ data: { institutionType, academicTerm: "2026-2027", passingScore: 50 } });
    };

    await setInstitution("HIGH_SCHOOL");
    await expect(affecting()).rejects.toMatchObject({ code: "MOCK_EXAM_CANNOT_AFFECT_OFFICIAL_GRADE" });

    await setInstitution("COURSES");
    await expect(affecting()).resolves.toMatchObject({ affectsFinalGrade: true });
  });
});
