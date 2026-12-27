import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/lib/prisma";
import {
  assignTeacher,
  createClass,
  createCourse,
  enrollStudent,
  getClassDetail,
  listClasses,
  listCourses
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
  let managerId: string;
  let teacherId: string;
  let teacherTwoId: string;
  let studentAId: string;
  let studentBId: string;

  const manager = () => ({ id: managerId, username: "manager_it", role: "MANAGER" as const });
  const teacher = () => ({ id: teacherId, username: "teacher_it", role: "TEACHER" as const });
  const studentA = () => ({ id: studentAId, username: "student_a_it", role: "STUDENT" as const });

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

    const managerUser = await prisma.user.create({
      data: { username: "manager_it", passwordHash: "x", fullName: "Manager IT", role: "MANAGER" }
    });
    const teacherUser = await prisma.user.create({
      data: { username: "teacher_it", passwordHash: "x", fullName: "Teacher IT", role: "TEACHER" }
    });
    const teacherTwoUser = await prisma.user.create({
      data: {
        username: "teacher_two_it",
        passwordHash: "x",
        fullName: "Teacher Two IT",
        role: "TEACHER"
      }
    });
    const studentOne = await prisma.user.create({
      data: { username: "student_a_it", passwordHash: "x", fullName: "Student A", role: "STUDENT" }
    });
    const studentTwo = await prisma.user.create({
      data: { username: "student_b_it", passwordHash: "x", fullName: "Student B", role: "STUDENT" }
    });

    managerId = managerUser.id;
    teacherId = teacherUser.id;
    teacherTwoId = teacherTwoUser.id;
    studentAId = studentOne.id;
    studentBId = studentTwo.id;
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

    const classes = await listClasses(manager());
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

  it("scopes class reads by teacher assignment and student enrollment", async () => {
    const created = await createClass({ name: "Math E", capacity: 5 });

    await expect(getClassDetail(teacher(), created.id)).rejects.toMatchObject({ status: 403 });
    await expect(getClassDetail(studentA(), created.id)).rejects.toMatchObject({ status: 403 });

    const course = await createCourse(created.id, { name: "Algebra" });
    await assignTeacher(created.id, { courseId: course.id, teacherId });
    await expect(getClassDetail(teacher(), created.id)).resolves.toMatchObject({ id: created.id });

    await enrollStudent(created.id, studentAId);
    await expect(getClassDetail(studentA(), created.id)).resolves.toMatchObject({ id: created.id });

    const teacherClasses = await listClasses(teacher());
    expect(teacherClasses.map((item) => item.id)).toContain(created.id);

    const studentClasses = await listClasses(studentA());
    expect(studentClasses.map((item) => item.id)).toContain(created.id);
  });

  it("returns only assigned courses to each teacher", async () => {
    const created = await createClass({ name: "Math F", capacity: 5 });
    const algebra = await createCourse(created.id, { name: "Algebra" });
    const geometry = await createCourse(created.id, { name: "Geometry" });
    await assignTeacher(created.id, { courseId: algebra.id, teacherId });
    await assignTeacher(created.id, { courseId: geometry.id, teacherId: teacherTwoId });

    const detail = await getClassDetail(teacher(), created.id);
    expect(detail.courses.map((course) => course.id)).toEqual([algebra.id]);

    const courses = await listCourses(teacher(), created.id);
    expect(courses.map((course) => course.id)).toEqual([algebra.id]);

    const managerCourses = await listCourses(manager(), created.id);
    expect(managerCourses.map((course) => course.id).sort()).toEqual([algebra.id, geometry.id].sort());
  });

  it("rejects a duplicate class name even without a preset", async () => {
    await createClass({ name: "Duplicate", capacity: 5 });

    await expect(createClass({ name: "Duplicate", capacity: 5 })).rejects.toMatchObject({
      status: 409,
      code: "CLASS_EXISTS"
    });
  });
});
