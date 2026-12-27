import { Prisma } from "@prisma/client";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  councilCase: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn()
  },
  user: { findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn() },
  institutionPreset: { findFirst: vi.fn() }
}));

vi.mock("../src/lib/prisma", () => ({ prisma: prismaMock }));

import { createApp } from "../src/app";

const caseId = "11111111-1111-4111-8111-111111111111";
const studentId = "22222222-2222-4222-8222-222222222222";

function tokenFor(role: "MANAGER" | "TEACHER" | "STUDENT"): string {
  return jwt.sign({ userId: "u1", username: "user", role }, "test-secret");
}

const caseRow = {
  id: caseId,
  studentId,
  reason: "Absence: 11 unexcused / 12 total",
  status: "OPEN",
  decision: null,
  createdAt: new Date("2026-12-26T00:00:00.000Z"),
  updatedAt: new Date("2026-12-26T00:00:00.000Z"),
  student: {
    id: studentId,
    fullName: "Student One",
    username: "student_one",
    enrollments: [{ classroom: { name: "9-A" } }]
  }
};

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.user.count.mockResolvedValue(1);
});

describe("council routes", () => {
  it("returns the attendance risk overview to a manager", async () => {
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ absenceThreshold: 10 });
    prismaMock.user.findMany.mockResolvedValue([
      {
        id: studentId,
        fullName: "Student One",
        username: "student_one",
        enrollments: [
          {
            classroom: { name: "9-A" },
            attendance: Array.from({ length: 11 }, () => ({ status: "ABSENT" }))
          }
        ]
      }
    ]);

    const response = await request(createApp())
      .get("/attendance/overview")
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      limits: { unexcusedLimit: 10, totalLimit: 30 },
      summary: { failed: 1, warning: 0, ok: 0 }
    });
    expect(response.body.rows[0]).toMatchObject({
      fullName: "Student One",
      unexcused: 11,
      status: "FAILED"
    });
  });

  it("returns no absence limit when the institution has none", async () => {
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ absenceThreshold: null });
    prismaMock.user.findMany.mockResolvedValue([
      {
        id: studentId,
        fullName: "Student One",
        username: "student_one",
        enrollments: [
          {
            classroom: { name: "9-A" },
            attendance: Array.from({ length: 11 }, () => ({ status: "ABSENT" }))
          }
        ]
      }
    ]);

    const response = await request(createApp())
      .get("/attendance/overview")
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      limits: { unexcusedLimit: null, totalLimit: null },
      summary: { failed: 0, warning: 0, ok: 1 }
    });
    expect(response.body.rows[0]).toMatchObject({ unexcused: 11, status: "OK" });
  });

  it("forbids teachers from the attendance overview and council routes", async () => {
    const response = await request(createApp())
      .get("/attendance/overview")
      .set("Authorization", `Bearer ${tokenFor("TEACHER")}`);
    expect(response.status).toBe(403);

    const council = await request(createApp())
      .get("/council-cases")
      .set("Authorization", `Bearer ${tokenFor("TEACHER")}`);
    expect(council.status).toBe(403);
  });

  it("lists council cases", async () => {
    prismaMock.councilCase.findMany.mockResolvedValue([caseRow]);

    const response = await request(createApp())
      .get("/council-cases")
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`);

    expect(response.status).toBe(200);
    expect(response.body[0]).toMatchObject({
      id: caseId,
      fullName: "Student One",
      className: "9-A",
      status: "OPEN"
    });
  });

  it("creates a council case and rejects a duplicate open case", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: studentId });
    prismaMock.councilCase.findFirst.mockResolvedValue(null);
    prismaMock.councilCase.create.mockResolvedValue(caseRow);

    const response = await request(createApp())
      .post("/council-cases")
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`)
      .send({ studentId, reason: "Absence: 11 unexcused / 12 total" });
    expect(response.status).toBe(201);
    expect(response.body.id).toBe(caseId);

    prismaMock.councilCase.findFirst.mockResolvedValue({ id: caseId });
    const duplicate = await request(createApp())
      .post("/council-cases")
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`)
      .send({ studentId, reason: "Absence" });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe("COUNCIL_CASE_EXISTS");
  });

  it("returns 409 when a parallel request creates the open case first", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: studentId });
    prismaMock.councilCase.findFirst.mockResolvedValue(null);
    prismaMock.councilCase.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test"
      })
    );

    const response = await request(createApp())
      .post("/council-cases")
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`)
      .send({ studentId, reason: "Absence" });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("COUNCIL_CASE_EXISTS");
  });

  it("resolves an open council case", async () => {
    prismaMock.councilCase.findUnique.mockResolvedValue({ id: caseId, status: "OPEN" });
    prismaMock.councilCase.update.mockResolvedValue({
      ...caseRow,
      status: "RESOLVED",
      decision: "Responsible passing"
    });

    const response = await request(createApp())
      .patch(`/council-cases/${caseId}`)
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`)
      .send({ decision: "Responsible passing" });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "RESOLVED", decision: "Responsible passing" });
  });

  it("rejects resolving an already resolved case", async () => {
    prismaMock.councilCase.findUnique.mockResolvedValue({ id: caseId, status: "RESOLVED" });

    const response = await request(createApp())
      .patch(`/council-cases/${caseId}`)
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`)
      .send({ decision: "Again" });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("CASE_ALREADY_RESOLVED");
  });
});
