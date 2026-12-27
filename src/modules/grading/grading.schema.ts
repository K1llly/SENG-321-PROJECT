import { z } from "zod";

// Exam names are free text. They are trimmed and stored uppercase so that the reserved
// make-up handling keeps working for any casing the user types.
const examType = z
  .string()
  .trim()
  .min(1, "Exam name is required")
  .max(60, "Exam name must be at most 60 characters")
  .transform((value) => value.toUpperCase());

export const courseIdParamSchema = z.string().uuid();
export const studentIdParamSchema = z.string().uuid();

export const examConfigItemSchema = z.object({
  examType,
  weightPercentage: z.number().min(0).max(100)
});

export const updateExamConfigSchema = z.object({
  weights: z.array(examConfigItemSchema).min(1).max(20)
});

export const addGradeSchema = z.object({
  courseId: z.string().uuid(),
  examType,
  score: z.number().min(0).max(100),
  isMakeUp: z.boolean().optional()
});

export const letterGradeSchema = z.object({
  letter: z
    .string()
    .trim()
    .min(1, "Letter is required")
    .max(10, "Letter must be at most 10 characters")
    .transform((value) => value.toUpperCase()),
  minScore: z.number().min(0).max(100),
  coefficient: z.number().min(0).max(4).optional().default(0)
});

export const updateGradeScaleSchema = z
  .object({
    passingScore: z.number().min(0).max(100),
    letterGrades: z.array(letterGradeSchema).max(30)
  })
  .superRefine((value, context) => {
    const letters = new Set<string>();
    const thresholds = new Set<number>();
    value.letterGrades.forEach((grade, index) => {
      if (letters.has(grade.letter)) {
        context.addIssue({
          code: "custom",
          path: ["letterGrades", index, "letter"],
          message: "Letter grades must be unique"
        });
      }
      letters.add(grade.letter);

      if (thresholds.has(grade.minScore)) {
        context.addIssue({
          code: "custom",
          path: ["letterGrades", index, "minScore"],
          message: "Letter-grade minimum scores must be unique"
        });
      }
      thresholds.add(grade.minScore);
    });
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
export type LetterGradeItem = z.infer<typeof letterGradeSchema>;
export type UpdateGradeScaleInput = z.infer<typeof updateGradeScaleSchema>;
export type ReportCardQuery = z.infer<typeof reportCardQuerySchema>;
