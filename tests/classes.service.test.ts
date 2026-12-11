import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  classroom: { create: vi.fn(), findMany: vi.fn(), findUnique: vi.fn() },
  institutionPreset: { findUnique: vi.fn() },
  course: { create: vi.fn(), findFirst: vi.fn(), findMany: vi.fn() },
  courseTeacher: { create: vi.fn() },
  enrollment: { count: vi.fn(), create: vi.fn(), findUnique: vi.fn() },
  user: { findFirst: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn()
}));

vi.mock("../src/lib/prisma", () => ({ prisma: prismaMock }));

import {
  assignTeacher,
  createClass,
  createCourse,
  enrollStudent,
  listClasses,
  toClassRoom
} from "../src/modules/classes/classes.service";

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.$transaction.mockImplementation((callback: (tx: typeof prismaMock) => unknown) =>
    callback(prismaMock)
  );
});

describe("toClassRoom", () => {
  it("computes the remaining capacity", () => {
    const result = toClassRoom({
      id: "c1",
      name: "Math",
      capacity: 20,
      presetId: null,
      createdAt: new Date(),
      _count: { enrollments: 7 }
    });

    expect(result.enrolled).toBe(7);
    expect(result.remainingCapacity).toBe(13);
  });

  it("never reports a negative remaining capacity", () => {
    const result = toClassRoom({
      id: "c1",
      name: "Math",
      capacity: 5,
      presetId: null,
      createdAt: new Date(),
      _count: { enrollments: 8 }
    });

    expect(result.remainingCapacity).toBe(0);
  });
});

describe("createClass", () => {
  it("creates a class and reports it as empty", async () => {
    prismaMock.classroom.create.mockResolvedValue({
      id: "c1",
      name: "Math",
      capacity: 20,
      presetId: null,
      createdAt: new Date()
    });

    const result = await createClass({ name: "Math", capacity: 20 });

    expect(prismaMock.classroom.create).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ id: "c1", enrolled: 0, remainingCapacity: 20 });
  });

  it("rejects an unknown institution preset", async () => {
    prismaMock.institutionPreset.findUnique.mockResolvedValue(null);

    await expect(
      createClass({
        name: "Math",
        capacity: 20,
        presetId: "11111111-1111-4111-8111-111111111111"
      })
    ).rejects.toMatchObject({ status: 400, code: "INVALID_PRESET" });
  });
});

describe("enrollStudent", () => {
  const classId = "11111111-1111-4111-8111-111111111111";
  const studentId = "22222222-2222-4222-8222-222222222222";

  it("rejects when the class is full", async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ id: classId, capacity: 1 }]);
    prismaMock.user.findFirst.mockResolvedValue({ id: studentId });
    prismaMock.enrollment.findUnique.mockResolvedValue(null);
    prismaMock.enrollment.count.mockResolvedValue(1);

    await expect(enrollStudent(classId, studentId)).rejects.toMatchObject({
      status: 409,
      code: "CLASS_FULL"
    });
    expect(prismaMock.enrollment.create).not.toHaveBeenCalled();
  });

  it("enrolls the student when a seat is free", async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ id: classId, capacity: 2 }]);
    prismaMock.user.findFirst.mockResolvedValue({ id: studentId });
    prismaMock.enrollment.findUnique.mockResolvedValue(null);
    prismaMock.enrollment.count.mockResolvedValue(0);
    prismaMock.enrollment.create.mockResolvedValue({
      id: "e1",
      studentId,
      classroomId: classId,
      enrolledAt: new Date()
    });

    const result = await enrollStudent(classId, studentId);

    expect(result).toMatchObject({ id: "e1", studentId, classroomId: classId });
  });

  it("rejects an inactive or missing student", async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ id: classId, capacity: 5 }]);
    prismaMock.user.findFirst.mockResolvedValue(null);

    await expect(enrollStudent(classId, studentId)).rejects.toMatchObject({
      status: 400,
      code: "INVALID_STUDENT"
    });
  });

  it("rejects a missing class", async () => {
    prismaMock.$queryRaw.mockResolvedValue([]);

    await expect(enrollStudent(classId, studentId)).rejects.toMatchObject({
      status: 404,
      code: "CLASS_NOT_FOUND"
    });
  });
});

describe("assignTeacher", () => {
  const classId = "11111111-1111-4111-8111-111111111111";
  const courseId = "33333333-3333-4333-8333-333333333333";
  const teacherId = "44444444-4444-4444-8444-444444444444";

  it("rejects a non-teacher user", async () => {
    prismaMock.course.findFirst.mockResolvedValue({ id: courseId });
    prismaMock.user.findFirst.mockResolvedValue(null);

    await expect(assignTeacher(classId, { courseId, teacherId })).rejects.toMatchObject({
      status: 400,
      code: "INVALID_TEACHER"
    });
  });

  it("assigns an active teacher", async () => {
    prismaMock.course.findFirst.mockResolvedValue({ id: courseId });
    prismaMock.user.findFirst.mockResolvedValue({ id: teacherId });
    prismaMock.courseTeacher.create.mockResolvedValue({
      courseId,
      teacherId,
      assignedAt: new Date()
    });

    const result = await assignTeacher(classId, { courseId, teacherId });

    expect(result).toMatchObject({ courseId, teacherId });
  });
});

describe("createCourse", () => {
  it("rejects a missing class", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue(null);

    await expect(
      createCourse("11111111-1111-4111-8111-111111111111", { name: "Math" })
    ).rejects.toMatchObject({ status: 404, code: "CLASS_NOT_FOUND" });
  });
});

describe("listClasses", () => {
  it("maps the enrolled count", async () => {
    prismaMock.classroom.findMany.mockResolvedValue([
      {
        id: "c1",
        name: "Math",
        capacity: 10,
        presetId: null,
        createdAt: new Date(),
        _count: { enrollments: 4 }
      }
    ]);

    const result = await listClasses();

    expect(result).toHaveLength(1);
    expect(result[0].remainingCapacity).toBe(6);
  });
});
