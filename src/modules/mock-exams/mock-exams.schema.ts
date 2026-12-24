import { z } from "zod";

export const uuidParamSchema = z.string().uuid();

// 0 = wrong answers cost nothing, 3 = three wrongs cancel one correct (LGS), 4 = four wrongs (YKS/TYT).
export const WRONG_PENALTY_RATIOS = [0, 3, 4] as const;

const wrongPenaltyRatio = z
  .number()
  .int()
  .refine((value) => (WRONG_PENALTY_RATIOS as readonly number[]).includes(value), {
    message: "wrongPenaltyRatio must be 0, 3 or 4"
  });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : null));

export const templateSectionSchema = z.object({
  subject: z.string().trim().min(1).max(60),
  questionCount: z.number().int().min(1).max(200)
});

export const templateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: optionalText(300),
  wrongPenaltyRatio,
  sections: z.array(templateSectionSchema).min(1).max(20)
});

export const createSessionSchema = z.object({
  templateId: z.string().uuid(),
  classroomId: z.string().uuid(),
  title: z.string().trim().min(2).max(80),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "examDate must be YYYY-MM-DD"),
  affectsFinalGrade: z.boolean().optional().default(false)
});

export const sessionListQuerySchema = z.object({
  classId: z.string().uuid().optional()
});

export const sectionAnswerSchema = z.object({
  sectionId: z.string().uuid(),
  correct: z.number().int().min(0),
  wrong: z.number().int().min(0)
});

export const saveResultsSchema = z.object({
  results: z
    .array(
      z.object({
        studentId: z.string().uuid(),
        sections: z.array(sectionAnswerSchema).min(1)
      })
    )
    .min(1)
});

export type TemplateInput = z.infer<typeof templateSchema>;
export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type SessionListQuery = z.infer<typeof sessionListQuerySchema>;
export type SaveResultsInput = z.infer<typeof saveResultsSchema>;
