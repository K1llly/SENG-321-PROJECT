import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  course: { findUnique: vi.fn() },
  courseTeacher: { findUnique: vi.fn(), findMany: vi.fn() },
  user: { findFirst: vi.fn(), count: vi.fn() },
  enrollment: { findUnique: vi.fn(), findMany: vi.fn() },
  examConfig: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    upsert: vi.fn(),
    deleteMany: vi.fn()
  },
  grade: { findMany: vi.fn(), count: vi.fn(), upsert: vi.fn() },
  institutionPreset: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  $transaction: vi.fn()
}));

vi.mock("../src/lib/prisma", () => ({ prisma: prismaMock }));

import { createApp } from "../src/app";

const courseId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const studentId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const otherStudentId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

function tokenFor(userId: string, role: "MANAGER" | "TEACHER" | "STUDENT"): string {
  return jwt.sign({ userId, username: "user", role }, "test-secret");
}

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.user.count.mockResolvedValue(1);
  prismaMock.$transaction.mockImplementation((callback: (tx: typeof prismaMock) => unknown) =>
    callback(prismaMock)
  );
});

describe("grading routes", () => {
  it("returns 401 without a token", async () => {
    const response = await request(createApp()).get(`/students/${studentId}/report-card`);
    expect(response.status).toBe(401);
  });

  it.each(["STUDENT", "MANAGER"] as const)(
    "returns 403 when a %s configures exam weights",
    async (role) => {
      const response = await request(createApp())
        .put(`/courses/${courseId}/exam-config`)
        .set("Authorization", `Bearer ${tokenFor("u1", role)}`)
        .send({ weights: [{ examType: "FINAL", weightPercentage: 100 }] });

      expect(response.status).toBe(403);
    }
  );

  it.each(["STUDENT", "MANAGER"] as const)(
    "returns 403 when a %s posts a grade",
    async (role) => {
      const response = await request(createApp())
        .post(`/students/${studentId}/grades`)
        .set("Authorization", `Bearer ${tokenFor("u1", role)}`)
        .send({ courseId, examType: "MIDTERM", score: 80 });

      expect(response.status).toBe(403);
    }
  );

  it("rejects a null score with 400", async () => {
    const response = await request(createApp())
      .post(`/students/${studentId}/grades`)
      .set("Authorization", `Bearer ${tokenFor("t1", "TEACHER")}`)
      .send({ courseId, examType: "FINAL", score: null });

    expect(response.status).toBe(400);
  });

  it("rejects the MAKEUP exam type without the make-up flag", async () => {
    const response = await request(createApp())
      .post(`/students/${studentId}/grades`)
      .set("Authorization", `Bearer ${tokenFor("t1", "TEACHER")}`)
      .send({ courseId, examType: "MAKEUP", score: 90 });

    expect(response.status).toBe(400);
  });

  it("returns 403 when an unassigned teacher reads the exam config", async () => {
    prismaMock.course.findUnique.mockResolvedValue({
      id: courseId,
      classroomId: "cls1",
      classroom: { presetId: null }
    });
    prismaMock.courseTeacher.findUnique.mockResolvedValue(null);

    const response = await request(createApp())
      .get(`/courses/${courseId}/exam-config`)
      .set("Authorization", `Bearer ${tokenFor("t1", "TEACHER")}`);

    expect(response.status).toBe(403);
  });

  it("returns 403 when a non-enrolled student reads the exam config", async () => {
    prismaMock.course.findUnique.mockResolvedValue({
      id: courseId,
      classroomId: "cls1",
      classroom: { presetId: null }
    });
    prismaMock.enrollment.findUnique.mockResolvedValue(null);

    const response = await request(createApp())
      .get(`/courses/${courseId}/exam-config`)
      .set("Authorization", `Bearer ${tokenFor("s9", "STUDENT")}`);

    expect(response.status).toBe(403);
  });

  it("returns the exam config to a manager", async () => {
    prismaMock.course.findUnique.mockResolvedValue({
      id: courseId,
      classroomId: "cls1",
      classroom: { presetId: null }
    });
    prismaMock.examConfig.findMany.mockResolvedValue([
      { id: "cfg-f", examType: "FINAL", weightPercentage: 100 }
    ]);

    const response = await request(createApp())
      .get(`/courses/${courseId}/exam-config`)
      .set("Authorization", `Bearer ${tokenFor("m1", "MANAGER")}`);

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
  });

  it("returns 403 when a student reads another student's report card", async () => {
    const response = await request(createApp())
      .get(`/students/${otherStudentId}/report-card`)
      .set("Authorization", `Bearer ${tokenFor(studentId, "STUDENT")}`);

    expect(response.status).toBe(403);
  });

  it("rejects exam weights that do not sum to 100", async () => {
    prismaMock.course.findUnique.mockResolvedValue({ id: courseId });
    prismaMock.courseTeacher.findUnique.mockResolvedValue({ courseId });

    const response = await request(createApp())
      .put(`/courses/${courseId}/exam-config`)
      .set("Authorization", `Bearer ${tokenFor("t1", "TEACHER")}`)
      .send({ weights: [{ examType: "FINAL", weightPercentage: 50 }] });

    expect(response.status).toBe(422);
  });

  it("returns the grade scale to an authenticated user", async () => {
    prismaMock.institutionPreset.findFirst.mockResolvedValue({
      passingScore: 60,
      institutionType: "HIGH_SCHOOL",
      letterGrades: [
        { letter: "B", minScore: 70, coefficient: 3 },
        { letter: "A", minScore: 90, coefficient: 4 }
      ]
    });

    const response = await request(createApp())
      .get("/grading/grade-scale")
      .set("Authorization", `Bearer ${tokenFor(studentId, "STUDENT")}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      passingScore: 60,
      letterGrades: [
        { letter: "A", minScore: 90, coefficient: 4 },
        { letter: "B", minScore: 70, coefficient: 3 }
      ]
    });
  });

  it("allows a manager to save a custom grade scale", async () => {
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ id: "preset-1" });
    prismaMock.institutionPreset.update.mockResolvedValue({
      passingScore: 55,
      institutionType: "HIGH_SCHOOL",
      letterGrades: [
        { letter: "A", minScore: 85, coefficient: 0 },
        { letter: "B", minScore: 70, coefficient: 0 }
      ]
    });

    const response = await request(createApp())
      .put("/grading/grade-scale")
      .set("Authorization", `Bearer ${tokenFor("m1", "MANAGER")}`)
      .send({
        passingScore: 55,
        letterGrades: [
          { letter: "b", minScore: 70 },
          { letter: "a", minScore: 85 }
        ]
      });

    expect(response.status).toBe(200);
    expect(response.body.letterGrades.map((grade: { letter: string }) => grade.letter)).toEqual([
      "A",
      "B"
    ]);
  });

  it("returns 403 when a teacher changes the grade scale", async () => {
    const response = await request(createApp())
      .put("/grading/grade-scale")
      .set("Authorization", `Bearer ${tokenFor("t1", "TEACHER")}`)
      .send({ passingScore: 50, letterGrades: [] });

    expect(response.status).toBe(403);
  });

  it("returns 403 when a student changes the grade scale", async () => {
    const response = await request(createApp())
      .put("/grading/grade-scale")
      .set("Authorization", `Bearer ${tokenFor(studentId, "STUDENT")}`)
      .send({ passingScore: 50, letterGrades: [] });

    expect(response.status).toBe(403);
  });

  it("rejects duplicate letter grades with 400", async () => {
    const response = await request(createApp())
      .put("/grading/grade-scale")
      .set("Authorization", `Bearer ${tokenFor("m1", "MANAGER")}`)
      .send({
        passingScore: 50,
        letterGrades: [
          { letter: "A", minScore: 90 },
          { letter: "a", minScore: 80 }
        ]
      });

    expect(response.status).toBe(400);
  });
});
