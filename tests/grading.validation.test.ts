import { describe, expect, it } from "vitest";
import {
  addGradeSchema,
  reportCardQuerySchema,
  updateExamConfigSchema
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
