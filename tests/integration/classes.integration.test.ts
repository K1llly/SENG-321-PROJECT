import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/lib/prisma";
import {
  assignTeacher,
  createClass,
  createCourse,
  enrollStudent,
  listClasses
} from "../../src/modules/classes/classes.service";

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

describe.runIf(runIntegration)("US-02 classes integration", () => {
  let teacherId: string;
  let studentAId: string;
  let studentBId: string;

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
    await prisma.user.deleteMany();

    const teacher = await prisma.user.create({
      data: { username: "teacher_it", passwordHash: "x", fullName: "Teacher IT", role: "TEACHER" }
    });
    const studentA = await prisma.user.create({
      data: { username: "student_a_it", passwordHash: "x", fullName: "Student A", role: "STUDENT" }
    });
    const studentB = await prisma.user.create({
      data: { username: "student_b_it", passwordHash: "x", fullName: "Student B", role: "STUDENT" }
    });

    teacherId = teacher.id;
    studentAId = studentA.id;
    studentBId = studentB.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await clearDomainData();
  });

  it("creates a class and lists it with remaining capacity", async () => {
    const created = await createClass({ name: "Math A", capacity: 2 });
    expect(created.remainingCapacity).toBe(2);

    const classes = await listClasses();
    const found = classes.find((item) => item.id === created.id);
    expect(found).toMatchObject({ capacity: 2, enrolled: 0, remainingCapacity: 2 });
  });

  it("enrolls the last seat exactly once under concurrency", async () => {
    const created = await createClass({ name: "Math B", capacity: 1 });

    const results = await Promise.allSettled([
      enrollStudent(created.id, studentAId),
      enrollStudent(created.id, studentBId)
    ]);

    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const enrolledCount = await prisma.enrollment.count({ where: { classroomId: created.id } });
    expect(enrolledCount).toBe(1);
  });

  it("rejects enrolling into a full class", async () => {
    const created = await createClass({ name: "Math C", capacity: 1 });
    await enrollStudent(created.id, studentAId);

    await expect(enrollStudent(created.id, studentBId)).rejects.toMatchObject({
      status: 409,
      code: "CLASS_FULL"
    });
  });

  it("assigns an active teacher and rejects a student id", async () => {
    const created = await createClass({ name: "Math D", capacity: 5 });
    const course = await createCourse(created.id, { name: "Algebra", code: "ALG" });

    const assignment = await assignTeacher(created.id, {
      courseId: course.id,
      teacherId
    });
    expect(assignment).toMatchObject({ courseId: course.id, teacherId });

    await expect(
      assignTeacher(created.id, { courseId: course.id, teacherId: studentAId })
    ).rejects.toMatchObject({ status: 400, code: "INVALID_TEACHER" });
  });
});
