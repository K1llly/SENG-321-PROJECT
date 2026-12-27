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

const classId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function tokenFor(role: "MANAGER" | "TEACHER" | "STUDENT"): string {
  return jwt.sign({ userId: "u1", username: "user", role }, "test-secret");
}

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.user.count.mockResolvedValue(1);
  prismaMock.$transaction.mockImplementation((callback: (tx: typeof prismaMock) => unknown) =>
    callback(prismaMock)
  );
});

describe("classes routes", () => {
  it("returns 401 without a token", async () => {
    const response = await request(createApp()).get("/classes");
    expect(response.status).toBe(401);
  });

  it("returns 403 when a student creates a class", async () => {
    const response = await request(createApp())
      .post("/classes")
      .set("Authorization", `Bearer ${tokenFor("STUDENT")}`)
      .send({ name: "Math", capacity: 20 });

    expect(response.status).toBe(403);
  });

  it("creates a class for a manager", async () => {
    prismaMock.classroom.create.mockResolvedValue({
      id: "c1",
      name: "Math",
      capacity: 20,
      presetId: null,
      createdAt: new Date()
    });

    const response = await request(createApp())
      .post("/classes")
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`)
      .send({ name: "Math", capacity: 20 });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ id: "c1", remainingCapacity: 20 });
  });

  it("rejects a zero capacity with 400", async () => {
    const response = await request(createApp())
      .post("/classes")
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`)
      .send({ name: "Math", capacity: 0 });

    expect(response.status).toBe(400);
    expect(prismaMock.classroom.create).not.toHaveBeenCalled();
  });

  it("rejects a boolean capacity with 400", async () => {
    const response = await request(createApp())
      .post("/classes")
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`)
      .send({ name: "Math", capacity: true });

    expect(response.status).toBe(400);
    expect(prismaMock.classroom.create).not.toHaveBeenCalled();
  });

  it("lists classes for an authenticated teacher", async () => {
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

    const response = await request(createApp())
      .get("/classes")
      .set("Authorization", `Bearer ${tokenFor("TEACHER")}`);

    expect(response.status).toBe(200);
    expect(response.body[0].remainingCapacity).toBe(6);
  });

  it("returns 403 when a teacher opens a class they are not assigned to", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue({ id: classId });
    prismaMock.courseTeacher.findFirst.mockResolvedValue(null);

    const response = await request(createApp())
      .get(`/classes/${classId}`)
      .set("Authorization", `Bearer ${tokenFor("TEACHER")}`);

    expect(response.status).toBe(403);
  });

  it("returns 403 when a student opens a class they are not enrolled in", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue({ id: classId });
    prismaMock.enrollment.findUnique.mockResolvedValue(null);

    const response = await request(createApp())
      .get(`/classes/${classId}`)
      .set("Authorization", `Bearer ${tokenFor("STUDENT")}`);

    expect(response.status).toBe(403);
  });

  it("returns 403 when a teacher lists courses of a class they are not assigned to", async () => {
    prismaMock.classroom.findUnique.mockResolvedValue({ id: classId });
    prismaMock.courseTeacher.findFirst.mockResolvedValue(null);

    const response = await request(createApp())
      .get(`/classes/${classId}/courses`)
      .set("Authorization", `Bearer ${tokenFor("TEACHER")}`);

    expect(response.status).toBe(403);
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
        _count: { enrollments: 0 },
        courses: [],
        enrollments: []
      });

    const response = await request(createApp())
      .get(`/classes/${classId}`)
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ id: classId, name: "Math" });
  });
});
