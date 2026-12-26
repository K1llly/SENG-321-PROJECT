import { describe, expect, it } from "vitest";
import {
  addGradeSchema,
  reportCardQuerySchema,
  updateExamConfigSchema,
  updateGradeScaleSchema
} from "../src/modules/grading/grading.schema";

const courseId = "33333333-3333-4333-8333-333333333333";

describe("addGradeSchema", () => {
  it("accepts a valid grade", () => {
    expect(addGradeSchema.safeParse({ courseId, examType: "MIDTERM", score: 85 }).success).toBe(true);
  });

  it("rejects a score above 100", () => {
    expect(addGradeSchema.safeParse({ courseId, examType: "FINAL", score: 101 }).success).toBe(false);
  });

  it("rejects a negative score", () => {
    expect(addGradeSchema.safeParse({ courseId, examType: "FINAL", score: -1 }).success).toBe(false);
  });

  it("rejects a null score", () => {
    expect(addGradeSchema.safeParse({ courseId, examType: "FINAL", score: null }).success).toBe(false);
  });

  it("rejects a numeric string score", () => {
    expect(addGradeSchema.safeParse({ courseId, examType: "FINAL", score: "85" }).success).toBe(false);
  });

  it("rejects a boolean score", () => {
    expect(addGradeSchema.safeParse({ courseId, examType: "FINAL", score: true }).success).toBe(false);
  });

  it("accepts a custom exam name and normalizes it to uppercase", () => {
    const result = addGradeSchema.parse({ courseId, examType: "  quiz 1 ", score: 85 });
    expect(result.examType).toBe("QUIZ 1");
  });

  it("rejects a blank exam name", () => {
    expect(addGradeSchema.safeParse({ courseId, examType: "   ", score: 85 }).success).toBe(false);
  });
});

describe("updateExamConfigSchema", () => {
  it("rejects a weight above 100", () => {
    expect(
      updateExamConfigSchema.safeParse({
        weights: [{ examType: "MIDTERM", weightPercentage: 150 }]
      }).success
    ).toBe(false);
  });

  it("rejects a null weight", () => {
    expect(
      updateExamConfigSchema.safeParse({
        weights: [{ examType: "MIDTERM", weightPercentage: null }]
      }).success
    ).toBe(false);
  });

  it("rejects a boolean weight", () => {
    expect(
      updateExamConfigSchema.safeParse({
        weights: [{ examType: "MIDTERM", weightPercentage: true }]
      }).success
    ).toBe(false);
  });

  it("accepts a valid weight list", () => {
    expect(
      updateExamConfigSchema.safeParse({
        weights: [
          { examType: "MIDTERM", weightPercentage: 40 },
          { examType: "FINAL", weightPercentage: 60 }
        ]
      }).success
    ).toBe(true);
  });

  it("accepts custom exam names", () => {
    const result = updateExamConfigSchema.parse({
      weights: [
        { examType: "quiz 1", weightPercentage: 30 },
        { examType: "Project", weightPercentage: 70 }
      ]
    });
    expect(result.weights.map((weight) => weight.examType)).toEqual(["QUIZ 1", "PROJECT"]);
  });
});

describe("updateGradeScaleSchema", () => {
  it("accepts a passing score and letter-grade intervals", () => {
    const result = updateGradeScaleSchema.parse({
      passingScore: 60,
      letterGrades: [
        { letter: "a", minScore: 90 },
        { letter: "B", minScore: 80, coefficient: 3 }
      ]
    });
    expect(result).toEqual({
      passingScore: 60,
      letterGrades: [
        { letter: "A", minScore: 90, coefficient: 0 },
        { letter: "B", minScore: 80, coefficient: 3 }
      ]
    });
  });

  it("rejects a passing score above 100", () => {
    expect(
      updateGradeScaleSchema.safeParse({ passingScore: 101, letterGrades: [] }).success
    ).toBe(false);
  });

  it("rejects duplicate letters and duplicate thresholds", () => {
    expect(
      updateGradeScaleSchema.safeParse({
        passingScore: 50,
        letterGrades: [
          { letter: "A", minScore: 90 },
          { letter: "a", minScore: 80 }
        ]
      }).success
    ).toBe(false);
    expect(
      updateGradeScaleSchema.safeParse({
        passingScore: 50,
        letterGrades: [
          { letter: "A", minScore: 90 },
          { letter: "B", minScore: 90 }
        ]
      }).success
    ).toBe(false);
  });
});

describe("reportCardQuerySchema", () => {
  it("turns final=true into a boolean", () => {
    expect(reportCardQuerySchema.parse({ final: "true" }).final).toBe(true);
  });

  it("turns final=false into a boolean", () => {
    expect(reportCardQuerySchema.parse({ final: "false" }).final).toBe(false);
  });

  it("defaults final to false", () => {
    expect(reportCardQuerySchema.parse({}).final).toBe(false);
  });
});
