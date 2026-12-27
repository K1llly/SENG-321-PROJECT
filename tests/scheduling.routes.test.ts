import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  schedulePlan: { upsert: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  scheduleSlot: {
    findMany: vi.fn(),
    createMany: vi.fn(),
    deleteMany: vi.fn(),
    create: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    count: vi.fn()
  },
  teacherAvailability: { findMany: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn() },
  course: { findMany: vi.fn(), findUnique: vi.fn() },
  user: { findFirst: vi.fn(), count: vi.fn() },
  enrollment: { findMany: vi.fn() },
  $executeRaw: vi.fn(),
  $transaction: vi.fn()
}));

vi.mock("../src/lib/prisma", () => ({ prisma: prismaMock }));

import { createApp } from "../src/app";

const teacherId = "11111111-1111-4111-8111-111111111111";
const otherTeacherId = "22222222-2222-4222-8222-222222222222";
const slotId = "33333333-3333-4333-8333-333333333333";
const courseId = "44444444-4444-4444-8444-444444444444";

function tokenFor(role: "MANAGER" | "TEACHER" | "STUDENT", id = teacherId): string {
  return jwt.sign({ userId: id, username: "user", role }, "test-secret");
}

const plan = {
  id: "plan-1",
  name: "Default Schedule",
  status: "DRAFT",
  publishedAt: null
};

const slotRow = {
  id: slotId,
  planId: "plan-1",
  classroomId: "class-1",
  courseId,
  dayOfWeek: "MONDAY",
  startTime: "08:00",
  endTime: "08:45",
  isPinned: false,
  isManualOverride: false,
  classroom: { id: "class-1", name: "9-A" },
  course: {
    id: courseId,
    name: "Math",
    teachers: [{ teacher: { id: teacherId, fullName: "Teacher One" } }]
  }
};

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.user.count.mockResolvedValue(1);
  prismaMock.$transaction.mockImplementation((callback: (tx: typeof prismaMock) => unknown) =>
    callback(prismaMock)
  );
  prismaMock.schedulePlan.upsert.mockResolvedValue(plan);
  prismaMock.schedulePlan.update.mockResolvedValue(plan);
  prismaMock.scheduleSlot.findMany.mockResolvedValue([]);
  prismaMock.course.findMany.mockResolvedValue([]);
  prismaMock.teacherAvailability.findMany.mockResolvedValue([]);
  prismaMock.enrollment.findMany.mockResolvedValue([]);
});

describe("scheduling routes", () => {
  it("returns 401 without a token", async () => {
    const response = await request(createApp()).get("/schedule");
    expect(response.status).toBe(401);
  });

  it("returns the schedule for a manager", async () => {
    prismaMock.schedulePlan.findUnique.mockResolvedValue({ ...plan, slots: [slotRow] });

    const response = await request(createApp())
      .get("/schedule")
      .set("Authorization", `Bearer ${tokenFor("MANAGER", "m1")}`);

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("DRAFT");
    expect(response.body.slots).toHaveLength(1);
  });

  it("returns 403 when a student triggers auto-fill", async () => {
    const response = await request(createApp())
      .post("/schedule/auto-fill")
      .set("Authorization", `Bearer ${tokenFor("STUDENT")}`)
      .send({});

    expect(response.status).toBe(403);
  });

  it("rejects an invalid auto-fill payload with 400", async () => {
    const response = await request(createApp())
      .post("/schedule/auto-fill")
      .set("Authorization", `Bearer ${tokenFor("MANAGER", "m1")}`)
      .send({ courses: [{ courseId: "not-a-uuid" }] });

    expect(response.status).toBe(400);
  });

  it("runs auto-fill for a manager", async () => {
    const response = await request(createApp())
      .post("/schedule/auto-fill")
      .set("Authorization", `Bearer ${tokenFor("MANAGER", "m1")}`)
      .send({});

    expect(response.status).toBe(200);
    expect(response.body.placedCount).toBe(0);
  });

  it("creates a manual slot for a manager", async () => {
    prismaMock.course.findUnique.mockResolvedValue({
      id: courseId,
      classroomId: "class-1",
      teachers: [{ teacherId }]
    });
    prismaMock.scheduleSlot.create.mockResolvedValue(slotRow);

    const response = await request(createApp())
      .post("/schedule/slots")
      .set("Authorization", `Bearer ${tokenFor("MANAGER", "m1")}`)
      .send({
        courseId,
        dayOfWeek: "MONDAY",
        startTime: "08:00",
        endTime: "08:45"
      });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ id: slotId, courseName: "Math" });
  });

  it("rejects an invalid manual slot with 400", async () => {
    const response = await request(createApp())
      .post("/schedule/slots")
      .set("Authorization", `Bearer ${tokenFor("MANAGER", "m1")}`)
      .send({ courseId, dayOfWeek: "MONDAY", startTime: "08:10", endTime: "09:00" });

    expect(response.status).toBe(400);
  });

  it("pins and deletes slots for a manager", async () => {
    prismaMock.scheduleSlot.findUnique.mockResolvedValue({ id: slotId, planId: "plan-1" });
    prismaMock.scheduleSlot.update.mockResolvedValue({ id: slotId, isPinned: true });

    const pinResponse = await request(createApp())
      .patch(`/schedule/slots/${slotId}/pin`)
      .set("Authorization", `Bearer ${tokenFor("MANAGER", "m1")}`)
      .send({ isPinned: true });
    expect(pinResponse.status).toBe(200);
    expect(pinResponse.body.isPinned).toBe(true);

    const deleteResponse = await request(createApp())
      .delete(`/schedule/slots/${slotId}`)
      .set("Authorization", `Bearer ${tokenFor("MANAGER", "m1")}`);
    expect(deleteResponse.status).toBe(200);
    expect(deleteResponse.body.deleted).toBe(true);
  });

  it("publishes a non-empty schedule", async () => {
    prismaMock.scheduleSlot.findMany.mockResolvedValue([
      slotRow,
      {
        ...slotRow,
        id: "slot-2",
        startTime: "08:45",
        endTime: "09:30",
        course: { ...slotRow.course, id: courseId }
      }
    ]);
    prismaMock.schedulePlan.update.mockResolvedValue({
      ...plan,
      status: "PUBLISHED",
      publishedAt: new Date()
    });

    const response = await request(createApp())
      .post("/schedule/publish")
      .set("Authorization", `Bearer ${tokenFor("MANAGER", "m1")}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "PUBLISHED", slotCount: 2 });
  });

  it("reads and writes a teacher's own availability", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: teacherId, fullName: "Teacher One" });
    prismaMock.teacherAvailability.findMany.mockResolvedValue([
      {
        id: "av-1",
        teacherId,
        dayOfWeek: "MONDAY",
        startTime: "08:00",
        endTime: "08:45",
        status: "AVAILABLE"
      }
    ]);

    const getResponse = await request(createApp())
      .get("/teachers/me/availability")
      .set("Authorization", `Bearer ${tokenFor("TEACHER", teacherId)}`);
    expect(getResponse.status).toBe(200);

    const putResponse = await request(createApp())
      .put("/teachers/me/availability")
      .set("Authorization", `Bearer ${tokenFor("TEACHER", teacherId)}`)
      .send({
        slots: [
          {
            dayOfWeek: "MONDAY",
            startTime: "08:00",
            endTime: "08:45",
            status: "PREFER_NOT"
          }
        ]
      });
    expect(putResponse.status).toBe(200);
  });

  it("rejects invalid availability payloads and cross-teacher access", async () => {
    const invalidResponse = await request(createApp())
      .put("/teachers/me/availability")
      .set("Authorization", `Bearer ${tokenFor("TEACHER", teacherId)}`)
      .send({
        slots: [
          {
            dayOfWeek: "MONDAY",
            startTime: "08:10",
            endTime: "09:00",
            status: "AVAILABLE"
          }
        ]
      });
    expect(invalidResponse.status).toBe(400);

    const forbiddenResponse = await request(createApp())
      .get(`/teachers/${otherTeacherId}/availability`)
      .set("Authorization", `Bearer ${tokenFor("TEACHER", teacherId)}`);
    expect(forbiddenResponse.status).toBe(403);
  });
});
