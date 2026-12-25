import { z } from "zod";
import { findSchedulePeriod } from "./scheduling.grid";

const DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"] as const;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const scheduleDaySchema = z.enum(DAYS);
export const availabilityStatusSchema = z.enum(["AVAILABLE", "PREFER_NOT", "UNAVAILABLE"]);

function validatePeriod(
  value: { startTime: string; endTime: string },
  context: z.RefinementCtx
): void {
  if (!TIME.test(value.startTime) || !TIME.test(value.endTime)) {
    context.addIssue({ code: "custom", message: "Invalid time format (HH:MM)" });
    return;
  }
  if (!findSchedulePeriod(value.startTime, value.endTime)) {
    context.addIssue({ code: "custom", message: "Time range must match a schedule period" });
  }
}

export const availabilitySlotSchema = z
  .object({
    dayOfWeek: scheduleDaySchema,
    startTime: z.string(),
    endTime: z.string(),
    status: availabilityStatusSchema
  })
  .superRefine(validatePeriod);

export const setAvailabilitySchema = z.object({
  slots: z.array(availabilitySlotSchema).max(40)
});

export const schedulePeriodSchema = z
  .object({
    dayOfWeek: scheduleDaySchema,
    startTime: z.string(),
    endTime: z.string()
  })
  .superRefine(validatePeriod);

export const createScheduleSlotSchema = z
  .object({
    courseId: z.string().uuid(),
    dayOfWeek: scheduleDaySchema,
    startTime: z.string(),
    endTime: z.string(),
    isPinned: z.boolean().optional()
  })
  .superRefine(validatePeriod);

export const autoFillSchema = z.object({
  courses: z
    .array(
      z.object({
        courseId: z.string().uuid(),
        weeklyHours: z.number().int().min(1).max(40).optional(),
        blocks: z.array(z.number().int().min(1).max(8)).min(1).optional()
      })
    )
    .optional()
});

export const pinSlotSchema = z.object({
  isPinned: z.boolean()
});

export const teacherIdParamSchema = z.string().uuid();
export const slotIdParamSchema = z.string().uuid();

export type SetAvailabilityInput = z.infer<typeof setAvailabilitySchema>;
export type CreateScheduleSlotInput = z.infer<typeof createScheduleSlotSchema>;
export type AutoFillInput = z.infer<typeof autoFillSchema>;
export type AvailabilitySlotInput = z.infer<typeof availabilitySlotSchema>;
