import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  course: { findUnique: vi.fn() },
  courseTeacher: { findUnique: vi.fn() },
  user: { findFirst: vi.fn() },
  enrollment: { findUnique: vi.fn(), findMany: vi.fn() },
  examConfig: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    upsert: vi.fn(),
    deleteMany: vi.fn()
  },
  grade: { findMany: vi.fn(), count: vi.fn(), upsert: vi.fn() },
  institutionPreset: { findFirst: vi.fn() },
  $transaction: vi.fn()
}));

vi.mock("../src/lib/prisma", () => ({ prisma: prismaMock }));

import {
  addGrade,
  getReportCard,
  updateExamConfig
} from "../src/modules/grading/grading.service";

const teacher = { id: "teacher-1", username: "teacher", role: "TEACHER" as const };

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.$transaction.mockImplementation((callback: (tx: typeof prismaMock) => unknown) =>
    callback(prismaMock)
  );
});

describe("updateExamConfig", () => {
  it("rejects weights that do not sum to 100", async () => {
    prismaMock.course.findUnique.mockResolvedValue({ id: "c1" });
    prismaMock.courseTeacher.findUnique.mockResolvedValue({ courseId: "c1" });

    await expect(
      updateExamConfig("c1", [{ examType: "MIDTERM", weightPercentage: 40 }], teacher)
    ).rejects.toMatchObject({ status: 422, code: "INVALID_WEIGHT_SUM" });
  });

  it("rejects a teacher who is not assigned to the course", async () => {
    prismaMock.course.findUnique.mockResolvedValue({ id: "c1" });
    prismaMock.courseTeacher.findUnique.mockResolvedValue(null);

    await expect(
      updateExamConfig(
        "c1",
        [
          { examType: "MIDTERM", weightPercentage: 40 },
          { examType: "FINAL", weightPercentage: 60 }
        ],
        teacher
      )
    ).rejects.toMatchObject({ status: 403, code: "NOT_ASSIGNED" });
  });

  it("saves a valid configuration", async () => {
    prismaMock.course.findUnique.mockResolvedValue({ id: "c1" });
    prismaMock.courseTeacher.findUnique.mockResolvedValue({ courseId: "c1" });
    prismaMock.examConfig.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { id: "cfg-m", examType: "MIDTERM", weightPercentage: 40 },
        { id: "cfg-f", examType: "FINAL", weightPercentage: 60 }
      ]);

    const result = await updateExamConfig(
      "c1",
      [
        { examType: "MIDTERM", weightPercentage: 40 },
        { examType: "FINAL", weightPercentage: 60 }
      ],
      teacher
    );

    expect(prismaMock.examConfig.upsert).toHaveBeenCalledTimes(2);
    expect(result).toHaveLength(2);
  });
});

describe("addGrade", () => {
  it("rejects a teacher who is not assigned to the course", async () => {
    prismaMock.course.findUnique.mockResolvedValue({ id: "c1" });
    prismaMock.courseTeacher.findUnique.mockResolvedValue(null);

    await expect(
      addGrade(
        "s1",
        { courseId: "c1", examType: "MIDTERM", score: 80 },
        teacher
      )
    ).rejects.toMatchObject({ status: 403, code: "NOT_ASSIGNED" });
  });

  it("rejects a grade for an exam type that is not configured", async () => {
    prismaMock.course.findUnique.mockResolvedValue({ id: "c1", classroomId: "cls1" });
    prismaMock.courseTeacher.findUnique.mockResolvedValue({ courseId: "c1" });
    prismaMock.user.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.enrollment.findUnique.mockResolvedValue({ id: "e1" });
    prismaMock.examConfig.findUnique.mockResolvedValue(null);

    await expect(
      addGrade("s1", { courseId: "c1", examType: "MIDTERM", score: 80 }, teacher)
    ).rejects.toMatchObject({ status: 400, code: "EXAM_NOT_CONFIGURED" });
  });

  it("stores a valid grade", async () => {
    prismaMock.course.findUnique.mockResolvedValue({ id: "c1", classroomId: "cls1" });
    prismaMock.courseTeacher.findUnique.mockResolvedValue({ courseId: "c1" });
    prismaMock.user.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.enrollment.findUnique.mockResolvedValue({ id: "e1" });
    prismaMock.examConfig.findUnique.mockResolvedValue({ id: "cfg-m" });
    prismaMock.grade.upsert.mockResolvedValue({ id: "g1", score: 80 });

    const result = await addGrade(
      "s1",
      { courseId: "c1", examType: "MIDTERM", score: 80 },
      teacher
    );

    expect(prismaMock.grade.upsert).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ id: "g1", score: 80 });
  });
});

describe("getReportCard", () => {
  function baseMocks(finalScore: number, makeupScore?: number): void {
    prismaMock.user.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ passingScore: 50 });
    prismaMock.enrollment.findMany.mockResolvedValue([
      { id: "e1", classroom: { courses: [{ id: "c1", name: "Math" }] } }
    ]);
    prismaMock.examConfig.findMany.mockResolvedValue([
      { id: "cfg-m", examType: "MIDTERM", weightPercentage: 40 },
      { id: "cfg-f", examType: "FINAL", weightPercentage: 60 }
    ]);
    const grades = [
      { examConfigId: "cfg-m", score: 80, isMakeUp: false },
      { examConfigId: "cfg-f", score: finalScore, isMakeUp: false }
    ];
    if (makeupScore !== undefined) {
      grades.push({ examConfigId: "cfg-f", score: makeupScore, isMakeUp: true });
    }
    prismaMock.grade.findMany.mockResolvedValue(grades);
  }

  it("computes the weighted average", async () => {
    baseMocks(40);

    const result = await getReportCard("s1", { final: false }, teacher);

    expect(result.courses[0].weightedAverage).toBeCloseTo(56);
    expect(result.courses[0].status).toBe("PASSED");
    expect(result.status).toBe("PASSED");
  });

  it("lets a make-up score override the final score", async () => {
    baseMocks(40, 30);

    const result = await getReportCard("s1", { final: false }, teacher);

    expect(result.courses[0].weightedAverage).toBeCloseTo(50);
  });

  it("rejects a finalized report card when weights are incomplete", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ passingScore: 50 });
    prismaMock.enrollment.findMany.mockResolvedValue([
      { id: "e1", classroom: { courses: [{ id: "c1", name: "Math" }] } }
    ]);
    prismaMock.examConfig.findMany.mockResolvedValue([
      { id: "cfg-m", examType: "MIDTERM", weightPercentage: 40 }
    ]);
    prismaMock.grade.findMany.mockResolvedValue([
      { examConfigId: "cfg-m", score: 80, isMakeUp: false }
    ]);

    await expect(getReportCard("s1", { final: true }, teacher)).rejects.toMatchObject({
      status: 422,
      code: "INCOMPLETE_WEIGHTS"
    });
  });

  it("prevents a student from viewing another student's report card", async () => {
    const otherStudent = { id: "s2", username: "student2", role: "STUDENT" as const };

    await expect(getReportCard("s1", { final: false }, otherStudent)).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN"
    });
  });
});
