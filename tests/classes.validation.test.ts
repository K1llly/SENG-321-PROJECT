import { describe, expect, it } from "vitest";
import {
  assignTeacherSchema,
  createClassSchema,
  enrollStudentSchema
} from "../src/modules/classes/classes.schema";

describe("createClassSchema", () => {
  it("accepts a valid class", () => {
    expect(createClassSchema.safeParse({ name: "Math", capacity: 20 }).success).toBe(true);
  });

  it("rejects a zero capacity", () => {
    expect(createClassSchema.safeParse({ name: "Math", capacity: 0 }).success).toBe(false);
  });

  it("rejects a negative capacity", () => {
    expect(createClassSchema.safeParse({ name: "Math", capacity: -3 }).success).toBe(false);
  });

  it("rejects an empty name", () => {
    expect(createClassSchema.safeParse({ name: "   ", capacity: 10 }).success).toBe(false);
  });

  it("rejects a boolean capacity", () => {
    expect(createClassSchema.safeParse({ name: "Math", capacity: true }).success).toBe(false);
  });

  it("rejects a capacity above the upper bound", () => {
    expect(createClassSchema.safeParse({ name: "Math", capacity: 2147483648 }).success).toBe(false);
  });

  it("rejects a numeric string capacity", () => {
    expect(createClassSchema.safeParse({ name: "Math", capacity: "20" }).success).toBe(false);
  });
});

describe("enrollStudentSchema", () => {
  it("rejects a non-uuid student id", () => {
    expect(enrollStudentSchema.safeParse({ studentId: "abc" }).success).toBe(false);
  });

  it("accepts a uuid student id", () => {
    expect(
      enrollStudentSchema.safeParse({ studentId: "22222222-2222-4222-8222-222222222222" }).success
    ).toBe(true);
  });
});

describe("assignTeacherSchema", () => {
  it("requires uuid course and teacher ids", () => {
    expect(assignTeacherSchema.safeParse({ courseId: "x", teacherId: "y" }).success).toBe(false);
    expect(
      assignTeacherSchema.safeParse({
        courseId: "33333333-3333-4333-8333-333333333333",
        teacherId: "44444444-4444-4444-8444-444444444444"
      }).success
    ).toBe(true);
  });
});
