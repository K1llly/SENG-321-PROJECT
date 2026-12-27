import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import { prisma } from "../../src/lib/prisma";
import { createUser, login } from "../../src/modules/auth/auth.service";
import { getGradeScale, updateGradeScale } from "../../src/modules/grading/grading.service";
import { getActivePreset, saveActivePreset } from "../../src/modules/setup/setup.service";

const runIntegration = process.env.RUN_INTEGRATION === "1";

async function clearSetupData(): Promise<void> {
  await prisma.mockExamResult.deleteMany();
  await prisma.mockExamSession.deleteMany();
  await prisma.mockExamTemplate.deleteMany();
  await prisma.grade.deleteMany();
  await prisma.reportCard.deleteMany();
  await prisma.attendance.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.courseTeacher.deleteMany();
  await prisma.examConfig.deleteMany();
  await prisma.scheduleSlot.deleteMany();
  await prisma.course.deleteMany();
  await prisma.classroom.deleteMany();
  await prisma.teacherAvailability.deleteMany();
  await prisma.institutionPreset.deleteMany();
  await prisma.user.deleteMany();
}

describe.runIf(runIntegration)("US-06 setup integration", () => {
  beforeAll(async () => {
    await clearSetupData();
  });

  beforeEach(async () => {
    await clearSetupData();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("returns 404 PRESET_NOT_FOUND before setup is saved", async () => {
    await expect(getActivePreset()).rejects.toMatchObject({
      status: 404,
      code: "PRESET_NOT_FOUND"
    });
  });

  it("persists the active preset with template defaults when optional fields are omitted", async () => {
    const saved = await saveActivePreset({
      institutionType: "UNIVERSITY",
      academicTerm: "2026-2027 Fall"
    });

    expect(saved).toMatchObject({
      institutionType: "UNIVERSITY",
      academicTerm: "2026-2027 Fall",
      passingScore: 60,
      absenceThreshold: 4,
      gradingSystem: "UNIVERSITY",
      reportName: "Transcript",
      absenceUnit: "WEEKS"
    });
    expect(saved.letterGrades.length).toBeGreaterThan(0);

    const active = await getActivePreset();
    expect(active.id).toBe(saved.id);
    expect(await prisma.institutionPreset.count()).toBe(1);
  });

  it("updates the single active preset in place and preserves omitted organization fields", async () => {
    const initial = await saveActivePreset({
      institutionType: "HIGH_SCHOOL",
      academicTerm: "2026-2027 1st term",
      organizationName: "Ataturk Lisesi",
      subtype: "ANATOLIAN",
      city: "Ankara",
      contactEmail: "info@school.test",
      contactPhone: "+903120000000"
    });

    const updated = await saveActivePreset({
      institutionType: "HIGH_SCHOOL",
      academicTerm: "2026-2027 2nd term",
      passingScore: 55,
      city: null
    });

    expect(updated.id).toBe(initial.id);
    expect(await prisma.institutionPreset.count()).toBe(1);
    expect(updated).toMatchObject({
      academicTerm: "2026-2027 2nd term",
      passingScore: 55,
      organizationName: "Ataturk Lisesi",
      subtype: "ANATOLIAN",
      city: null,
      contactEmail: "info@school.test",
      contactPhone: "+903120000000"
    });
  });

  it("rejects an invalid subtype and drops an incompatible subtype when changing institution type", async () => {
    await expect(
      saveActivePreset({
        institutionType: "UNIVERSITY",
        academicTerm: "2026-2027 Fall",
        subtype: "ANATOLIAN"
      })
    ).rejects.toMatchObject({ status: 400, code: "INVALID_SUBTYPE" });

    const highSchool = await saveActivePreset({
      institutionType: "HIGH_SCHOOL",
      academicTerm: "2026-2027 1st term",
      subtype: "ANATOLIAN"
    });
    expect(highSchool.subtype).toBe("ANATOLIAN");

    const switched = await saveActivePreset({
      institutionType: "COURSES",
      academicTerm: "2026-2027 Spring"
    });
    expect(switched.subtype).toBeNull();
    expect(switched.absenceThreshold).toBeNull();
  });

  it("clears custom letter grades when the institution type changes", async () => {
    await saveActivePreset({
      institutionType: "UNIVERSITY",
      academicTerm: "2026-2027 Fall"
    });
    const customGrades = [{ letter: "X", minScore: 0, coefficient: 0 }];
    await updateGradeScale({ passingScore: 70, letterGrades: customGrades });

    const primary = await saveActivePreset({
      institutionType: "PRIMARY_SCHOOL",
      academicTerm: "2026-2027 1st term"
    });
    expect(primary.letterGrades).toEqual([]);
    expect((await getGradeScale()).letterGrades).toEqual([]);

    await updateGradeScale({ passingScore: 70, letterGrades: customGrades });
    const sameType = await saveActivePreset({
      institutionType: "PRIMARY_SCHOOL",
      academicTerm: "2026-2027 2nd term"
    });
    expect(sameType.letterGrades).toEqual(customGrades);
  });

  it("enforces role-based access on /setup routes via HTTP", async () => {
    const app = createApp();
    await createUser({
      username: "setup_manager_it",
      password: "StrongPassword123!",
      fullName: "Setup Manager",
      role: "MANAGER"
    });
    await createUser({
      username: "setup_student_it",
      password: "StrongPassword123!",
      fullName: "Setup Student",
      role: "STUDENT"
    });

    const { token: managerToken } = await login({
      username: "setup_manager_it",
      password: "StrongPassword123!"
    });
    const { token: studentToken } = await login({
      username: "setup_student_it",
      password: "StrongPassword123!"
    });

    const templatesManager = await request(app)
      .get("/setup/presets")
      .set("Authorization", `Bearer ${managerToken}`);
    expect(templatesManager.status).toBe(200);
    expect(templatesManager.body.length).toBeGreaterThanOrEqual(5);

    const templatesStudent = await request(app)
      .get("/setup/presets")
      .set("Authorization", `Bearer ${studentToken}`);
    expect(templatesStudent.status).toBe(403);

    const putStudent = await request(app)
      .put("/setup/preset")
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ institutionType: "COURSES", academicTerm: "2026-2027" });
    expect(putStudent.status).toBe(403);

    const putManager = await request(app)
      .put("/setup/preset")
      .set("Authorization", `Bearer ${managerToken}`)
      .send({
        institutionType: "COURSES",
        academicTerm: "2026-2027",
        organizationName: "Integration Academy",
        subtype: "EXAM_PREP"
      });
    expect(putManager.status).toBe(200);

    const getStudent = await request(app)
      .get("/setup/preset")
      .set("Authorization", `Bearer ${studentToken}`);
    expect(getStudent.status).toBe(200);
    expect(getStudent.body).toMatchObject({
      institutionType: "COURSES",
      organizationName: "Integration Academy",
      subtype: "EXAM_PREP"
    });
  });
});
