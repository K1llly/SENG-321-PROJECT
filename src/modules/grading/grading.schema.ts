import { z } from "zod";

const examType = z.enum([
  "MIDTERM",
  "FINAL",
  "MAKEUP",
  "PERFORMANCE",
  "WRITTEN_1",
  "WRITTEN_2",
  "LAB"
]);

export const courseIdParamSchema = z.string().uuid();
export const studentIdParamSchema = z.string().uuid();

export const examConfigItemSchema = z.object({
  examType,
  weightPercentage: z.coerce.number().min(0).max(100)
});

export const updateExamConfigSchema = z.object({
  weights: z.array(examConfigItemSchema).min(1)
});

export const addGradeSchema = z.object({
  courseId: z.string().uuid(),
  examType,
  score: z.coerce.number().min(0).max(100),
  isMakeUp: z.boolean().optional()
});

export const reportCardQuerySchema = z.object({
  courseId: z.string().uuid().optional(),
  final: z
    .union([z.literal("true"), z.literal("false")])
    .optional()
    .transform((value) => value === "true")
});

export type ExamConfigItem = z.infer<typeof examConfigItemSchema>;
export type AddGradeInput = z.infer<typeof addGradeSchema>;
export type ReportCardQuery = z.infer<typeof reportCardQuerySchema>;
