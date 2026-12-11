import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/lib/prisma";
import {
  addGrade,
  getReportCard,
  updateExamConfig
} from "../../src/modules/grading/grading.service";

const runIntegration = process.env.RUN_INTEGRATION === "1";

async function clearDomainData(): Promise<void> {
  await prisma.grade.deleteMany();
  await prisma.reportCard.deleteMany();
  await prisma.attendance.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.courseTeacher.deleteMany();
  await prisma.examConfig.deleteMany();
  await prisma.scheduleSlot.deleteMany();
  await prisma.course.deleteMany();
  await prisma.classroom.deleteMany();
}

describe.runIf(runIntegration)("US-03/US-04 grading integration", () => {
  let teacherId: string;
  let studentId: string;
  let presetId: string;

  function teacher() {
    return { id: teacherId, username: "teacher_it", role: "TEACHER" as const };
  }

  beforeAll(async () => {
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

    const preset = await prisma.institutionPreset.create({
      data: { institutionType: "COURSES", academicTerm: "2026-2027", passingScore: 50 }
    });
    presetId = preset.id;

    const teacherUser = await prisma.user.create({
      data: { username: "teacher_g_it", passwordHash: "x", fullName: "Teacher IT", role: "TEACHER" }
    });
    teacherId = teacherUser.id;

    const student = await prisma.user.create({
      data: { username: "student_g_it", passwordHash: "x", fullName: "Student IT", role: "STUDENT" }
    });
    studentId = student.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await clearDomainData();
  });

  async function setupCourse(): Promise<{ courseId: string }> {
    const classroom = await prisma.classroom.create({
      data: {
        name: `Class ${Date.now()}-${Math.random().toString(16).slice(2)}`,
        capacity: 10,
        presetId
      }
    });
    const course = await prisma.course.create({
      data: { classroomId: classroom.id, name: "Math", code: "MATH" }
    });
    await prisma.courseTeacher.create({ data: { courseId: course.id, teacherId } });
    await prisma.enrollment.create({ data: { studentId, classroomId: classroom.id } });
    return { courseId: course.id };
  }

  it("configures weights, records grades and computes the weighted report card", async () => {
    const { courseId } = await setupCourse();

    await updateExamConfig(
      courseId,
      [
        { examType: "MIDTERM", weightPercentage: 40 },
        { examType: "FINAL", weightPercentage: 60 }
      ],
      teacher()
    );

    await addGrade(studentId, { courseId, examType: "MIDTERM", score: 80 }, teacher());
    await addGrade(studentId, { courseId, examType: "FINAL", score: 40 }, teacher());

    const report = await getReportCard(studentId, { final: false }, teacher());

    expect(report.courses[0].weightedAverage).toBeCloseTo(56);
    expect(report.courses[0].status).toBe("PASSED");
    expect(report.status).toBe("PASSED");
  });

  it("applies the make-up override to the final score", async () => {
    const { courseId } = await setupCourse();

    await updateExamConfig(
      courseId,
      [
        { examType: "MIDTERM", weightPercentage: 40 },
        { examType: "FINAL", weightPercentage: 60 }
      ],
      teacher()
    );
    await addGrade(studentId, { courseId, examType: "MIDTERM", score: 80 }, teacher());
    await addGrade(studentId, { courseId, examType: "FINAL", score: 40 }, teacher());
    await addGrade(studentId, { courseId, examType: "FINAL", score: 30, isMakeUp: true }, teacher());

    const report = await getReportCard(studentId, { final: false }, teacher());

    expect(report.courses[0].weightedAverage).toBeCloseTo(50);
  });

  it("rejects a finalized report card when weights are incomplete", async () => {
    const { courseId } = await setupCourse();

    await prisma.examConfig.create({
      data: { courseId, examType: "MIDTERM", weightPercentage: 40 }
    });
    await addGrade(studentId, { courseId, examType: "MIDTERM", score: 80 }, teacher());

    await expect(getReportCard(studentId, { final: true }, teacher())).rejects.toMatchObject({
      status: 422,
      code: "INCOMPLETE_WEIGHTS"
    });
  });
});
