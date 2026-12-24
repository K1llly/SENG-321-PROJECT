import { describe, expect, it } from "vitest";
import {
  autoFillSchema,
  createScheduleSlotSchema,
  setAvailabilitySchema
} from "../src/modules/scheduling/scheduling.schema";

describe("scheduling validation", () => {
  it("accepts a valid availability payload", () => {
    const result = setAvailabilitySchema.safeParse({
      slots: [
        {
          dayOfWeek: "MONDAY",
          startTime: "08:00",
          endTime: "08:45",
          status: "AVAILABLE"
        }
      ]
    });
    expect(result.success).toBe(true);
  });

  it("rejects a time range outside the period grid", () => {
    const result = setAvailabilitySchema.safeParse({
      slots: [
        {
          dayOfWeek: "MONDAY",
          startTime: "08:10",
          endTime: "09:00",
          status: "AVAILABLE"
        }
      ]
    });
    expect(result.success).toBe(false);
  });

  it("rejects a weekend day for scheduling", () => {
    const result = setAvailabilitySchema.safeParse({
      slots: [
        {
          dayOfWeek: "SUNDAY",
          startTime: "08:00",
          endTime: "08:45",
          status: "AVAILABLE"
        }
      ]
    });
    expect(result.success).toBe(false);
  });

  it("accepts a manual slot on the period grid", () => {
    const result = createScheduleSlotSchema.safeParse({
      courseId: "11111111-1111-4111-8111-111111111111",
      dayOfWeek: "TUESDAY",
      startTime: "09:30",
      endTime: "10:15"
    });
    expect(result.success).toBe(true);
  });

  it("rejects a manual slot with endTime before startTime", () => {
    const result = createScheduleSlotSchema.safeParse({
      courseId: "11111111-1111-4111-8111-111111111111",
      dayOfWeek: "TUESDAY",
      startTime: "10:15",
      endTime: "09:30"
    });
    expect(result.success).toBe(false);
  });

  it("validates auto-fill course configuration", () => {
    expect(autoFillSchema.safeParse({}).success).toBe(true);
    expect(
      autoFillSchema.safeParse({
        courses: [
          {
            courseId: "11111111-1111-4111-8111-111111111111",
            weeklyHours: 4,
            blocks: [2, 2]
          }
        ]
      }).success
    ).toBe(true);
    expect(
      autoFillSchema.safeParse({
        courses: [{ courseId: "not-a-uuid", weeklyHours: 0 }]
      }).success
    ).toBe(false);
  });
});
