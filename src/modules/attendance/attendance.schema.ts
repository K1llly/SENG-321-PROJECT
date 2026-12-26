import { z } from "zod";

export const attendanceStatusSchema = z.enum(["PRESENT", "ABSENT", "LATE", "EXCUSED"]);

export const classIdParamSchema = z.string().uuid();
export const studentIdParamSchema = z.string().uuid();

// YYYY-MM-DD that is also a real calendar date (rejects 2026-02-30).
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
  });

export const recordAttendanceSchema = z.object({
  date: isoDate,
  records: z
    .array(
      z.object({
        studentId: z.string().uuid(),
        status: attendanceStatusSchema
      })
    )
    .min(1)
});

export const studentAttendanceQuerySchema = z.object({
  classId: z.string().uuid().optional()
});

export const attendanceOverviewQuerySchema = z.object({
  classId: z.string().uuid().optional()
});

export type RecordAttendanceInput = z.infer<typeof recordAttendanceSchema>;
export type StudentAttendanceQuery = z.infer<typeof studentAttendanceQuerySchema>;
export type AttendanceOverviewQuery = z.infer<typeof attendanceOverviewQuerySchema>;
