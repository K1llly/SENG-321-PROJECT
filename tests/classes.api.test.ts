import { Prisma } from "@prisma/client";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  classroom: { create: vi.fn(), findMany: vi.fn(), findUnique: vi.fn() },
  institutionPreset: { findUnique: vi.fn() },
  course: { create: vi.fn(), findFirst: vi.fn(), findMany: vi.fn() },
  courseTeacher: { create: vi.fn(), findFirst: vi.fn() },
  enrollment: { count: vi.fn(), create: vi.fn(), findUnique: vi.fn() },
  user: { findFirst: vi.fn(), count: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn()
}));

vi.mock("../src/lib/prisma", () => ({ prisma: prismaMock }));

import { createApp } from "../src/app";
import { env } from "../src/config/env";

const classId = "11111111-1111-4111-8111-111111111111";
const studentId = "22222222-2222-4222-8222-222222222222";
const courseId = "33333333-3333-4333-8333-333333333333";
const teacherId = "44444444-4444-4444-8444-444444444444";
const userId = "55555555-5555-4555-8555-555555555555";

type Role = "MANAGER" | "TEACHER" | "STUDENT";

function call(method: "get" | "post", path: string, body?: object, role: Role = "MANAGER") {
  const token = jwt.sign({ userId, username: "user", role }, env.jwtSecret);
  const pending = request(createApp())[method](path).set("Authorization", `Bearer ${token}`);
  return body ? pending.send(body) : pending;
}

function uniqueViolation() {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "test"
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.user.count.mockResolvedValue(1);
  prismaMock.$transaction.mockImplementation((callback: (tx: typeof prismaMock) => unknown) =>
    callback(prismaMock)
  );
});

describe("POST /classes (US-02)", () => {
  it.each([1, 20])("accepts a capacity of %i", async (capacity) => {
    prismaMock.classroom.create.mockResolvedValue({
      id: classId,
      name: "Math",
      capacity,
      presetId: null,
      createdAt: new Date()
    });

    const response = await call("post", "/classes", { name: "Math", capacity });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ capacity, enrolled: 0, remainingCapacity: capacity });
  });

  it.each([0, -5, 1.5, 100001, "20", true, null])("rejects a capacity of %j", async (capacity) => {
    const response = await call("post", "/classes", { name: "Math", capacity });

    expect(response.status).toBe(400);
    expect(prismaMock.classroom.create).not.toHaveBeenCalled();
  });

  it.each(["TEACHER", "STUDENT"] as const)("returns 403 for a %s", async (role) => {
    const response = await call("post", "/classes", { name: "Math", capacity: 20 }, role);

    expect(response.status).toBe(403);
    expect(prismaMock.classroom.create).not.toHaveBeenCalled();
  });

  it("returns 409 for a duplicate class", async () => {
    prismaMock.classroom.create.mockRejectedValue(uniqueViolation());

    const response = await call("post", "/classes", { name: "Math", capacity: 20 });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("CLASS_EXISTS");
  });

  it("returns 500 when the database fails", async () => {
    prismaMock.classroom.create.mockRejectedValue(new Error("connection lost"));

    const response = await call("post", "/classes", { name: "Math", capacity: 20 });

    expect(response.status).toBe(500);
  });
});

describe("GET /classes/{classId} (US-02)", () => {
  it("returns the class with its occupancy, courses and enrollments", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue({
      id: classId,
      name: "Math",
      capacity: 20,
      presetId: null,
      createdAt: new Date(),
      _count: { enrollments: 1 },
      courses: [{ id: courseId, classroomId: classId, name: "Algebra", teachers: [] }],
      enrollments: [{ id: "e1", studentId, classroomId: classId }]
    });

    const response = await call("get", `/classes/${classId}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ id: classId, enrolled: 1, remainingCapacity: 19 });
    expect(response.body.courses).toHaveLength(1);
    expect(response.body.enrollments).toHaveLength(1);
  });

  it("returns 404 for an unknown class", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue(null);

    const response = await call("get", `/classes/${classId}`);

    expect(response.status).toBe(404);
    expect(response.body.code).toBe("CLASS_NOT_FOUND");
  });

  it("returns 400 for an id that is not a UUID", async () => {
    const response = await call("get", "/classes/abc");
    expect(response.status).toBe(400);
  });
});

describe("class access by role (AC-01.5)", () => {
  const ownEnrollment = { id: "e1", studentId: userId, classroomId: classId };
  const otherEnrollment = { id: "e2", studentId, classroomId: classId };

  beforeEach(() => {
    prismaMock.classroom.findUnique.mockResolvedValue({
      id: classId,
      name: "Math",
      capacity: 20,
      presetId: null,
      createdAt: new Date(),
      _count: { enrollments: 2 },
      courses: [],
      enrollments: [ownEnrollment, otherEnrollment]
    });
    prismaMock.course.findMany.mockResolvedValue([]);
    prismaMock.courseTeacher.findFirst.mockResolvedValue(null);
    prismaMock.enrollment.findUnique.mockResolvedValue(null);
  });

  describe.each([`/classes/${classId}`, `/classes/${classId}/courses`])("GET %s", (path) => {
    it.each(["TEACHER", "STUDENT"] as const)("returns 403 for an unrelated %s", async (role) => {
      const response = await call("get", path, undefined, role);

      expect(response.status).toBe(403);
      expect(response.body.code).toBe("FORBIDDEN");
    });

    it("returns 200 for a teacher assigned to the class", async () => {
      prismaMock.courseTeacher.findFirst.mockResolvedValue({ courseId });

      const response = await call("get", path, undefined, "TEACHER");

      expect(response.status).toBe(200);
      expect(prismaMock.courseTeacher.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { teacherId: userId, course: { classroomId: classId } } })
      );
    });

    it("returns 200 for an enrolled student", async () => {
      prismaMock.enrollment.findUnique.mockResolvedValue({ id: "e1" });

      const response = await call("get", path, undefined, "STUDENT");

      expect(response.status).toBe(200);
    });
  });

  it("shows a student only their own enrollment", async () => {
    prismaMock.enrollment.findUnique.mockResolvedValue({ id: "e1" });

    const response = await call("get", `/classes/${classId}`, undefined, "STUDENT");

    expect(response.body.enrollments).toEqual([ownEnrollment]);
  });

  it("shows an assigned teacher every enrollment", async () => {
    prismaMock.courseTeacher.findFirst.mockResolvedValue({ courseId });

    const response = await call("get", `/classes/${classId}`, undefined, "TEACHER");

    expect(response.body.enrollments).toHaveLength(2);
  });
});

describe("/classes/{classId}/courses (US-02)", () => {
  it("creates a course", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue({ id: classId });
    prismaMock.course.create.mockResolvedValue({
      id: courseId,
      classroomId: classId,
      name: "Algebra",
      code: "ALG"
    });

    const response = await call("post", `/classes/${classId}/courses`, {
      name: "Algebra",
      code: "ALG"
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ id: courseId, name: "Algebra" });
  });

  it("returns 409 for a duplicate course", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue({ id: classId });
    prismaMock.course.create.mockRejectedValue(uniqueViolation());

    const response = await call("post", `/classes/${classId}/courses`, { name: "Algebra" });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("COURSE_EXISTS");
  });

  it("lists the courses of a class", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue({ id: classId });
    prismaMock.course.findMany.mockResolvedValue([
      { id: courseId, classroomId: classId, name: "Algebra", teachers: [] }
    ]);

    const response = await call("get", `/classes/${classId}/courses`);

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
  });

  it("returns 404 when listing the courses of an unknown class", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue(null);

    const response = await call("get", `/classes/${classId}/courses`);

    expect(response.status).toBe(404);
  });
});

describe("POST /classes/{classId}/teachers (AC-02.4)", () => {
  it("assigns an active teacher", async () => {
    prismaMock.course.findFirst.mockResolvedValue({ id: courseId });
    prismaMock.user.findFirst.mockResolvedValue({ id: teacherId });
    prismaMock.courseTeacher.create.mockResolvedValue({ courseId, teacherId });

    const response = await call("post", `/classes/${classId}/teachers`, { courseId, teacherId });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ courseId, teacherId });
  });

  it("returns 404 when the course is not in the class", async () => {
    prismaMock.course.findFirst.mockResolvedValue(null);

    const response = await call("post", `/classes/${classId}/teachers`, { courseId, teacherId });

    expect(response.status).toBe(404);
    expect(response.body.code).toBe("COURSE_NOT_FOUND");
  });

  it("returns 409 when the teacher is already assigned", async () => {
    prismaMock.course.findFirst.mockResolvedValue({ id: courseId });
    prismaMock.user.findFirst.mockResolvedValue({ id: teacherId });
    prismaMock.courseTeacher.create.mockRejectedValue(uniqueViolation());

    const response = await call("post", `/classes/${classId}/teachers`, { courseId, teacherId });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("TEACHER_ALREADY_ASSIGNED");
  });
});

describe("POST /classes/{classId}/enrollments (AC-02.3)", () => {
  beforeEach(() => {
    prismaMock.$queryRaw.mockResolvedValue([{ id: classId, capacity: 20 }]);
    prismaMock.user.findFirst.mockResolvedValue({ id: studentId });
    prismaMock.enrollment.findUnique.mockResolvedValue(null);
  });

  it("fills the last free seat", async () => {
    prismaMock.enrollment.count.mockResolvedValue(19);
    prismaMock.enrollment.create.mockResolvedValue({ id: "e1", studentId, classroomId: classId });

    const response = await call("post", `/classes/${classId}/enrollments`, { studentId });

    expect(response.status).toBe(201);
  });

  it("returns 409 when the class is full", async () => {
    prismaMock.enrollment.count.mockResolvedValue(20);

    const response = await call("post", `/classes/${classId}/enrollments`, { studentId });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("CLASS_FULL");
    expect(prismaMock.enrollment.create).not.toHaveBeenCalled();
  });

  it("returns 409 when the student is already enrolled", async () => {
    prismaMock.enrollment.findUnique.mockResolvedValue({ id: "e1" });

    const response = await call("post", `/classes/${classId}/enrollments`, { studentId });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("ALREADY_ENROLLED");
    expect(prismaMock.enrollment.create).not.toHaveBeenCalled();
  });

  it("returns 403 for a student", async () => {
    const response = await call(
      "post",
      `/classes/${classId}/enrollments`,
      { studentId },
      "STUDENT"
    );

    expect(response.status).toBe(403);
    expect(prismaMock.enrollment.create).not.toHaveBeenCalled();
  });
});
