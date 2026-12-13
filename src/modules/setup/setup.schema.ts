import { z } from "zod";

export const institutionTypeSchema = z.enum([
  "COURSES",
  "PRIMARY_SCHOOL",
  "MIDDLE_SCHOOL",
  "HIGH_SCHOOL",
  "UNIVERSITY"
]);

// passingScore and absenceThreshold are optional: when left out, the preset defaults apply.
export const updatePresetSchema = z.object({
  institutionType: institutionTypeSchema,
  academicTerm: z.string().trim().min(1),
  passingScore: z.number().min(0).max(100).optional(),
  absenceThreshold: z.number().int().min(0).nullable().optional()
});

export type UpdatePresetInput = z.infer<typeof updatePresetSchema>;
