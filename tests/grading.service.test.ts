import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  course: { findUnique: vi.fn() },
  courseTeacher: { findUnique: vi.fn(), findMany: vi.fn() },
  user: { findFirst: vi.fn() },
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

import {
  addGrade,
  getExamConfig,
  getGradeScale,
  getReportCard,
  updateExamConfig,
  updateGradeScale
} from "../src/modules/grading/grading.service";

const manager = { id: "manager-1", username: "manager", role: "MANAGER" as const };
const teacher = { id: "teacher-1", username: "teacher", role: "TEACHER" as const };
const student = { id: "s1", username: "student", role: "STUDENT" as const };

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

  it("rejects MAKEUP as a weighted exam type", async () => {
    prismaMock.course.findUnique.mockResolvedValue({ id: "c1" });
    prismaMock.courseTeacher.findUnique.mockResolvedValue({ courseId: "c1" });

    await expect(
      updateExamConfig(
        "c1",
        [
          { examType: "FINAL", weightPercentage: 60 },
          { examType: "MAKEUP", weightPercentage: 40 }
        ],
        teacher
      )
    ).rejects.toMatchObject({ status: 400, code: "MAKEUP_NOT_CONFIGURABLE" });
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

  it("rejects removing an exam type that already has grades", async () => {
    prismaMock.course.findUnique.mockResolvedValue({ id: "c1" });
    prismaMock.courseTeacher.findUnique.mockResolvedValue({ courseId: "c1" });
    prismaMock.examConfig.findMany.mockResolvedValue([
      { id: "cfg-m", examType: "MIDTERM", weightPercentage: 40 }
    ]);
    prismaMock.grade.count.mockResolvedValue(1);

    await expect(
      updateExamConfig("c1", [{ examType: "FINAL", weightPercentage: 100 }], teacher)
    ).rejects.toMatchObject({ status: 409, code: "EXAM_CONFIG_IN_USE" });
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

  it("stores custom exam names normalized to uppercase", async () => {
    prismaMock.course.findUnique.mockResolvedValue({ id: "c1" });
    prismaMock.courseTeacher.findUnique.mockResolvedValue({ courseId: "c1" });
    prismaMock.examConfig.findMany.mockResolvedValue([]);
    prismaMock.$transaction.mockImplementation(async (callback: (tx: typeof prismaMock) => unknown) =>
      callback(prismaMock)
    );

    await updateExamConfig(
      "c1",
      [{ examType: " quiz 1 ", weightPercentage: 100 }],
      teacher
    );

    expect(prismaMock.examConfig.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { courseId_examType: { courseId: "c1", examType: "QUIZ 1" } },
        create: { courseId: "c1", examType: "QUIZ 1", weightPercentage: 100 }
      })
    );
  });
});

describe("grade scale", () => {
  it("returns the saved passing score and sorts letter intervals from highest to lowest", async () => {
    prismaMock.institutionPreset.findFirst.mockResolvedValue({
      passingScore: 60,
      institutionType: "HIGH_SCHOOL",
      letterGrades: [
        { letter: "B", minScore: 70, coefficient: 3 },
        { letter: "A", minScore: 90, coefficient: 4 }
      ]
    });

    await expect(getGradeScale()).resolves.toEqual({
      passingScore: 60,
      letterGrades: [
        { letter: "A", minScore: 90, coefficient: 4 },
        { letter: "B", minScore: 70, coefficient: 3 }
      ]
    });
  });

  it("falls back to the institution template when no custom letter grades are stored", async () => {
    prismaMock.institutionPreset.findFirst.mockResolvedValue({
      passingScore: 60,
      institutionType: "UNIVERSITY",
      letterGrades: null
    });

    const scale = await getGradeScale();

    expect(scale.letterGrades.length).toBeGreaterThan(0);
    expect(scale.letterGrades[0]).toMatchObject({ letter: "AA", minScore: 90 });
  });

  it("returns safe defaults when no institution preset exists", async () => {
    prismaMock.institutionPreset.findFirst.mockResolvedValue(null);

    await expect(getGradeScale()).resolves.toEqual({ passingScore: 50, letterGrades: [] });
  });

  it("persists a sorted grade scale on the active preset", async () => {
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ id: "preset-1" });
    prismaMock.institutionPreset.update.mockResolvedValue({
      passingScore: 55,
      institutionType: "HIGH_SCHOOL",
      letterGrades: [
        { letter: "A", minScore: 85, coefficient: 4 },
        { letter: "B", minScore: 70, coefficient: 3 }
      ]
    });

    const result = await updateGradeScale({
      passingScore: 55,
      letterGrades: [
        { letter: "B", minScore: 70, coefficient: 3 },
        { letter: "A", minScore: 85, coefficient: 4 }
      ]
    });

    expect(prismaMock.institutionPreset.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "preset-1" },
        data: {
          passingScore: 55,
          letterGrades: [
            { letter: "A", minScore: 85, coefficient: 4 },
            { letter: "B", minScore: 70, coefficient: 3 }
          ]
        }
      })
    );
    expect(result.letterGrades.map((grade) => grade.letter)).toEqual(["A", "B"]);
  });

  it("rejects saving a grade scale before institution setup", async () => {
    prismaMock.institutionPreset.findFirst.mockResolvedValue(null);

    await expect(
      updateGradeScale({ passingScore: 50, letterGrades: [] })
    ).rejects.toMatchObject({ status: 404, code: "PRESET_NOT_FOUND" });
  });
});

describe("addGrade", () => {
  it("rejects a make-up entered against a non-final exam", async () => {
    await expect(
      addGrade("s1", { courseId: "c1", examType: "MIDTERM", score: 100, isMakeUp: true }, teacher)
    ).rejects.toMatchObject({ status: 400, code: "INVALID_MAKEUP_EXAM" });
  });

  it("rejects the MAKEUP exam type without the make-up flag", async () => {
    await expect(
      addGrade("s1", { courseId: "c1", examType: "MAKEUP", score: 100 }, teacher)
    ).rejects.toMatchObject({ status: 400, code: "INVALID_MAKEUP_EXAM" });
  });

  it("rejects a teacher who is not assigned to the course", async () => {
    prismaMock.course.findUnique.mockResolvedValue({ id: "c1" });
    prismaMock.courseTeacher.findUnique.mockResolvedValue(null);

    await expect(
      addGrade("s1", { courseId: "c1", examType: "MIDTERM", score: 80 }, teacher)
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

    const result = await addGrade("s1", { courseId: "c1", examType: "MIDTERM", score: 80 }, teacher);

    expect(prismaMock.grade.upsert).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ id: "g1", score: 80 });
  });

  it("stores a make-up against the final exam", async () => {
    prismaMock.course.findUnique.mockResolvedValue({ id: "c1", classroomId: "cls1" });
    prismaMock.courseTeacher.findUnique.mockResolvedValue({ courseId: "c1" });
    prismaMock.user.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.enrollment.findUnique.mockResolvedValue({ id: "e1" });
    prismaMock.examConfig.findUnique.mockResolvedValue({ id: "cfg-f" });
    prismaMock.grade.upsert.mockResolvedValue({ id: "g2", score: 30, isMakeUp: true });

    await addGrade("s1", { courseId: "c1", examType: "FINAL", score: 30, isMakeUp: true }, teacher);

    expect(prismaMock.examConfig.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { courseId_examType: { courseId: "c1", examType: "FINAL" } }
      })
    );
    expect(prismaMock.grade.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { enrollmentId_examConfigId_isMakeUp: expect.objectContaining({ isMakeUp: true }) }
      })
    );
  });
});

describe("getExamConfig", () => {
  const courseRow = { id: "c1", classroomId: "cls1", classroom: { presetId: null } };

  it("rejects a teacher who is not assigned to the course", async () => {
    prismaMock.course.findUnique.mockResolvedValue(courseRow);
    prismaMock.courseTeacher.findUnique.mockResolvedValue(null);

    await expect(getExamConfig("c1", teacher)).rejects.toMatchObject({
      status: 403,
      code: "NOT_ASSIGNED"
    });
  });

  it("rejects a student who is not enrolled in the course", async () => {
    prismaMock.course.findUnique.mockResolvedValue(courseRow);
    prismaMock.enrollment.findUnique.mockResolvedValue(null);

    await expect(getExamConfig("c1", student)).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN"
    });
  });

  it("returns the configuration to a manager", async () => {
    prismaMock.course.findUnique.mockResolvedValue(courseRow);
    prismaMock.examConfig.findMany.mockResolvedValue([
      { id: "cfg-m", examType: "MIDTERM", weightPercentage: 40 }
    ]);

    const result = await getExamConfig("c1", manager);

    expect(result).toHaveLength(1);
  });

  it("returns the configuration to an enrolled student", async () => {
    prismaMock.course.findUnique.mockResolvedValue(courseRow);
    prismaMock.enrollment.findUnique.mockResolvedValue({ id: "e1" });
    prismaMock.examConfig.findMany.mockResolvedValue([]);

    await expect(getExamConfig("c1", student)).resolves.toEqual([]);
  });
});

describe("getReportCard", () => {
  function baseMocks(
    finalScore: number,
    makeupScore?: number,
    presetId: string | null = null
  ): void {
    prismaMock.user.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ passingScore: 50 });
    prismaMock.courseTeacher.findMany.mockResolvedValue([{ courseId: "c1" }]);
    prismaMock.enrollment.findMany.mockResolvedValue([
      { id: "e1", classroom: { presetId, courses: [{ id: "c1", name: "Math" }] } }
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

    expect(result.courses[0].weightedAverage).toBe(56);
    expect(result.courses[0].status).toBe("PASSED");
    expect(result.status).toBe("PASSED");
  });

  it("lets a make-up score override the final score", async () => {
    baseMocks(40, 30);

    const result = await getReportCard("s1", { final: false }, teacher);

    expect(result.courses[0].weightedAverage).toBe(50);
  });

  it("assigns the configured letter grade to courses and the overall average", async () => {
    baseMocks(40);
    prismaMock.institutionPreset.findFirst.mockResolvedValue({
      passingScore: 50,
      institutionType: "HIGH_SCHOOL",
      letterGrades: [
        { letter: "A", minScore: 50, coefficient: 4 },
        { letter: "F", minScore: 0, coefficient: 0 }
      ]
    });

    const result = await getReportCard("s1", { final: false }, teacher);

    expect(result.courses[0].letterGrade).toBe("A");
    expect(result.finalLetterGrade).toBe("A");
  });

  it("omits the letter grade when the average is below every configured interval", async () => {
    baseMocks(40);
    prismaMock.institutionPreset.findFirst.mockResolvedValue({
      passingScore: 50,
      institutionType: "HIGH_SCHOOL",
      letterGrades: [{ letter: "A", minScore: 90, coefficient: 4 }]
    });

    const result = await getReportCard("s1", { final: false }, teacher);

    expect(result.courses[0]).not.toHaveProperty("letterGrade");
    expect(result).not.toHaveProperty("finalLetterGrade");
  });

  it("uses the passing score of the class's own preset", async () => {
    baseMocks(40, undefined, "preset-70");
    prismaMock.institutionPreset.findUnique.mockResolvedValue({ passingScore: 70 });

    const result = await getReportCard("s1", { final: false }, teacher);

    expect(result.courses[0].weightedAverage).toBe(56);
    expect(result.courses[0].status).toBe("FAILED");
  });

  it("rounds before comparing against the threshold", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ passingScore: 50 });
    prismaMock.courseTeacher.findMany.mockResolvedValue([{ courseId: "c1" }]);
    prismaMock.enrollment.findMany.mockResolvedValue([
      { id: "e1", classroom: { presetId: null, courses: [{ id: "c1", name: "Math" }] } }
    ]);
    prismaMock.examConfig.findMany.mockResolvedValue([
      { id: "cfg-a", examType: "MIDTERM", weightPercentage: 28.6 },
      { id: "cfg-b", examType: "PERFORMANCE", weightPercentage: 35.7 },
      { id: "cfg-c", examType: "FINAL", weightPercentage: 35.7 }
    ]);
    prismaMock.grade.findMany.mockResolvedValue([
      { examConfigId: "cfg-a", score: 50, isMakeUp: false },
      { examConfigId: "cfg-b", score: 50, isMakeUp: false },
      { examConfigId: "cfg-c", score: 50, isMakeUp: false }
    ]);

    const result = await getReportCard("s1", { final: false }, teacher);

    expect(result.courses[0].weightedAverage).toBe(50);
    expect(result.courses[0].status).toBe("PASSED");
  });

  it("omits the average when no grades have been entered", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ passingScore: 50 });
    prismaMock.courseTeacher.findMany.mockResolvedValue([{ courseId: "c1" }]);
    prismaMock.enrollment.findMany.mockResolvedValue([
      { id: "e1", classroom: { presetId: null, courses: [{ id: "c1", name: "Math" }] } }
    ]);
    prismaMock.examConfig.findMany.mockResolvedValue([
      { id: "cfg-m", examType: "MIDTERM", weightPercentage: 40 },
      { id: "cfg-f", examType: "FINAL", weightPercentage: 60 }
    ]);
    prismaMock.grade.findMany.mockResolvedValue([]);

    const result = await getReportCard("s1", { final: false }, teacher);

    expect(result.courses[0]).not.toHaveProperty("weightedAverage");
    expect(result.courses[0].status).toBe("PROVISIONAL");
  });

  it("rejects a finalized report card when weights are incomplete", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ passingScore: 50 });
    prismaMock.courseTeacher.findMany.mockResolvedValue([{ courseId: "c1" }]);
    prismaMock.enrollment.findMany.mockResolvedValue([
      { id: "e1", classroom: { presetId: null, courses: [{ id: "c1", name: "Math" }] } }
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

  it("rejects a teacher with no assignment to the student's courses", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ passingScore: 50 });
    prismaMock.courseTeacher.findMany.mockResolvedValue([]);
    prismaMock.enrollment.findMany.mockResolvedValue([
      { id: "e1", classroom: { presetId: null, courses: [{ id: "c1", name: "Math" }] } }
    ]);

    await expect(getReportCard("s1", { final: false }, teacher)).rejects.toMatchObject({
      status: 403,
      code: "NOT_ASSIGNED"
    });
  });

  it("returns only the courses a teacher is assigned to", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ passingScore: 50 });
    prismaMock.courseTeacher.findMany.mockResolvedValue([{ courseId: "c1" }]);
    prismaMock.enrollment.findMany.mockResolvedValue([
      {
        id: "e1",
        classroom: {
          presetId: null,
          courses: [
            { id: "c1", name: "Math" },
            { id: "c2", name: "Physics" }
          ]
        }
      }
    ]);
    prismaMock.examConfig.findMany.mockResolvedValue([
      { id: "cfg-m", examType: "MIDTERM", weightPercentage: 100 }
    ]);
    prismaMock.grade.findMany.mockResolvedValue([
      { examConfigId: "cfg-m", score: 90, isMakeUp: false }
    ]);

    const result = await getReportCard("s1", { final: false }, teacher);

    expect(result.courses).toHaveLength(1);
    expect(result.courses[0].courseId).toBe("c1");
  });

  it("prevents a student from viewing another student's report card", async () => {
    const otherStudent = { id: "s2", username: "student2", role: "STUDENT" as const };

    await expect(getReportCard("s1", { final: false }, otherStudent)).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN"
    });
  });

  it("supports a single-course request for an assigned teacher", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ passingScore: 50 });
    prismaMock.course.findUnique.mockResolvedValue({
      id: "c1",
      name: "Math",
      classroomId: "cls1",
      classroom: { presetId: null }
    });
    prismaMock.courseTeacher.findUnique.mockResolvedValue({ courseId: "c1" });
    prismaMock.enrollment.findUnique.mockResolvedValue({ id: "e1" });
    prismaMock.examConfig.findMany.mockResolvedValue([
      { id: "cfg-f", examType: "FINAL", weightPercentage: 100 }
    ]);
    prismaMock.grade.findMany.mockResolvedValue([
      { examConfigId: "cfg-f", score: 90, isMakeUp: false }
    ]);

    const result = await getReportCard("s1", { final: false, courseId: "c1" }, teacher);

    expect(result.courses).toHaveLength(1);
    expect(result.courses[0].weightedAverage).toBe(90);
  });

  it("rejects a single-course request from an unassigned teacher", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ passingScore: 50 });
    prismaMock.course.findUnique.mockResolvedValue({
      id: "c1",
      name: "Math",
      classroomId: "cls1",
      classroom: { presetId: null }
    });
    prismaMock.courseTeacher.findUnique.mockResolvedValue(null);

    await expect(getReportCard("s1", { final: false, courseId: "c1" }, teacher)).rejects.toMatchObject(
      { status: 403, code: "NOT_ASSIGNED" }
    );
  });

  it("rejects a single-course request for a non-enrolled student", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ passingScore: 50 });
    prismaMock.course.findUnique.mockResolvedValue({
      id: "c1",
      name: "Math",
      classroomId: "cls1",
      classroom: { presetId: null }
    });
    prismaMock.enrollment.findUnique.mockResolvedValue(null);

    await expect(getReportCard("s1", { final: false, courseId: "c1" }, manager)).rejects.toMatchObject({
      status: 404,
      code: "NOT_ENROLLED"
    });
  });

  it("falls back to the fallback passing score when the class preset is missing", async () => {
    baseMocks(40, undefined, "missing-preset");
    prismaMock.institutionPreset.findUnique.mockResolvedValue(null);

    const result = await getReportCard("s1", { final: false }, teacher);

    expect(result.courses[0].weightedAverage).toBe(56);
    expect(result.courses[0].status).toBe("PASSED");
  });

  it("falls back to 50 when no institution preset exists at all", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.institutionPreset.findFirst.mockResolvedValue(null);
    prismaMock.courseTeacher.findMany.mockResolvedValue([{ courseId: "c1" }]);
    prismaMock.enrollment.findMany.mockResolvedValue([
      { id: "e1", classroom: { presetId: null, courses: [{ id: "c1", name: "Math" }] } }
    ]);
    prismaMock.examConfig.findMany.mockResolvedValue([
      { id: "cfg-f", examType: "FINAL", weightPercentage: 100 }
    ]);
    prismaMock.grade.findMany.mockResolvedValue([
      { examConfigId: "cfg-f", score: 56, isMakeUp: false }
    ]);

    const result = await getReportCard("s1", { final: false }, teacher);

    expect(result.courses[0].status).toBe("PASSED");
  });

  it("resolves a shared preset only once", async () => {
    prismaMock.user.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.institutionPreset.findFirst.mockResolvedValue({ passingScore: 50 });
    prismaMock.institutionPreset.findUnique.mockResolvedValue({ passingScore: 50 });
    prismaMock.courseTeacher.findMany.mockResolvedValue([
      { courseId: "c1" },
      { courseId: "c2" }
    ]);
    prismaMock.enrollment.findMany.mockResolvedValue([
      {
        id: "e1",
        classroom: {
          presetId: "shared-preset",
          courses: [
            { id: "c1", name: "Math" },
            { id: "c2", name: "Physics" }
          ]
        }
      }
    ]);
    prismaMock.examConfig.findMany.mockResolvedValue([
      { id: "cfg", examType: "FINAL", weightPercentage: 100 }
    ]);
    prismaMock.grade.findMany.mockResolvedValue([
      { examConfigId: "cfg", score: 90, isMakeUp: false }
    ]);

    const result = await getReportCard("s1", { final: false }, teacher);

    expect(result.courses).toHaveLength(2);
    expect(prismaMock.institutionPreset.findUnique).toHaveBeenCalledTimes(1);
  });
});
