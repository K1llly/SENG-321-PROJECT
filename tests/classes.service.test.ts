import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  classroom: { create: vi.fn(), findMany: vi.fn(), findUnique: vi.fn() },
  institutionPreset: { findUnique: vi.fn() },
  course: { create: vi.fn(), findFirst: vi.fn(), findMany: vi.fn() },
  courseTeacher: { create: vi.fn(), findFirst: vi.fn() },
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
  getClassDetail,
  listClasses,
  listCourses,
  toClassRoom
} from "../src/modules/classes/classes.service";

const manager = { id: "22222222-2222-4222-8222-222222222222", username: "manager", role: "MANAGER" as const };
const teacher = { id: "33333333-3333-4333-8333-333333333333", username: "teacher", role: "TEACHER" as const };
const student = { id: "44444444-4444-4444-8444-444444444444", username: "student", role: "STUDENT" as const };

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
  const classId = "11111111-1111-4111-8111-111111111111";

  it("rejects a missing class", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue(null);

    await expect(createCourse(classId, { name: "Math" })).rejects.toMatchObject({
      status: 404,
      code: "CLASS_NOT_FOUND"
    });
  });

  it("omits the code when it is not provided", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue({ id: classId });
    prismaMock.course.create.mockResolvedValue({
      id: "co1",
      classroomId: classId,
      name: "Math",
      code: null
    });

    const result = await createCourse(classId, { name: "Math" });

    expect(result).not.toHaveProperty("code");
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

    const result = await listClasses(manager);

    expect(result).toHaveLength(1);
    expect(result[0].remainingCapacity).toBe(6);
  });

  it("scopes the list to a teacher's assigned courses", async () => {
    prismaMock.classroom.findMany.mockResolvedValue([]);

    await listClasses(teacher);

    expect(prismaMock.classroom.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { courses: { some: { teachers: { some: { teacherId: teacher.id } } } } }
      })
    );
  });

  it("scopes the list to a student's enrollments", async () => {
    prismaMock.classroom.findMany.mockResolvedValue([]);

    await listClasses(student);

    expect(prismaMock.classroom.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { enrollments: { some: { studentId: student.id } } } })
    );
  });
});

describe("getClassDetail", () => {
  const classId = "11111111-1111-4111-8111-111111111111";

  it("rejects a teacher who is not assigned to the class", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue({ id: classId });
    prismaMock.courseTeacher.findFirst.mockResolvedValue(null);

    await expect(getClassDetail(teacher, classId)).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN"
    });
  });

  it("rejects a student who is not enrolled", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue({ id: classId });
    prismaMock.enrollment.findUnique.mockResolvedValue(null);

    await expect(getClassDetail(student, classId)).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN"
    });
  });

  it("returns the class to a manager", async () => {
    prismaMock.classroom.findUnique
      .mockResolvedValueOnce({ id: classId })
      .mockResolvedValueOnce({
        id: classId,
        name: "Math",
        capacity: 10,
        presetId: null,
        createdAt: new Date(),
        _count: { enrollments: 1 },
        courses: [{ id: "co1", classroomId: classId, name: "Algebra", code: null, teachers: [] }],
        enrollments: [{ studentId: student.id }]
      });

    const result = await getClassDetail(manager, classId);

    expect(result).toMatchObject({ id: classId, name: "Math" });
  });

  it("hides other students' enrollments from a student", async () => {
    prismaMock.classroom.findUnique
      .mockResolvedValueOnce({ id: classId })
      .mockResolvedValueOnce({
        id: classId,
        name: "Math",
        capacity: 10,
        presetId: null,
        createdAt: new Date(),
        _count: { enrollments: 2 },
        courses: [],
        enrollments: [{ studentId: student.id }, { studentId: "other-student" }]
      });
    prismaMock.enrollment.findUnique.mockResolvedValue({ id: "e1" });

    const result = await getClassDetail(student, classId);

    expect(result.enrollments).toHaveLength(1);
    expect(result.enrollments[0]).toMatchObject({ studentId: student.id });
  });

  it("shows a teacher only the courses assigned to them", async () => {
    prismaMock.classroom.findUnique
      .mockResolvedValueOnce({ id: classId })
      .mockResolvedValueOnce({
        id: classId,
        name: "Math",
        capacity: 10,
        presetId: null,
        createdAt: new Date(),
        _count: { enrollments: 0 },
        courses: [
          {
            id: "co1",
            classroomId: classId,
            name: "Algebra",
            code: null,
            teachers: [{ teacherId: teacher.id }]
          },
          {
            id: "co2",
            classroomId: classId,
            name: "Geometry",
            code: null,
            teachers: [{ teacherId: "other-teacher" }]
          }
        ],
        enrollments: []
      });
    prismaMock.courseTeacher.findFirst.mockResolvedValue({ courseId: "co1" });

    const result = await getClassDetail(teacher, classId);

    expect(result.courses.map((course) => course.id)).toEqual(["co1"]);
  });
});

describe("listCourses", () => {
  const classId = "11111111-1111-4111-8111-111111111111";

  it("rejects a teacher who is not assigned to the class", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue({ id: classId });
    prismaMock.courseTeacher.findFirst.mockResolvedValue(null);

    await expect(listCourses(teacher, classId)).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN"
    });
  });

  it("only fetches courses assigned to a teacher", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue({ id: classId });
    prismaMock.courseTeacher.findFirst.mockResolvedValue({ courseId: "co1" });
    prismaMock.course.findMany.mockResolvedValue([
      {
        id: "co1",
        classroomId: classId,
        name: "Algebra",
        code: null,
        teachers: [{ teacherId: teacher.id }]
      }
    ]);

    const result = await listCourses(teacher, classId);

    expect(prismaMock.course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { classroomId: classId, teachers: { some: { teacherId: teacher.id } } }
      })
    );
    expect(result.map((course) => course.id)).toEqual(["co1"]);
  });

  it("lists every course of the class for a manager", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue({ id: classId });
    prismaMock.course.findMany.mockResolvedValue([]);

    await listCourses(manager, classId);

    expect(prismaMock.course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { classroomId: classId } })
    );
  });
});
