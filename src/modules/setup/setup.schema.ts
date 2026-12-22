import { z } from "zod";

export const institutionTypeSchema = z.enum([
  "COURSES",
  "PRIMARY_SCHOOL",
  "MIDDLE_SCHOOL",
  "HIGH_SCHOOL",
  "UNIVERSITY"
]);

// Optional profile text: trimmed, and an empty string clears the value.
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional();

// passingScore and absenceThreshold are optional: when left out, the preset defaults apply.
// The organization fields are optional too; when left out on an update the saved values are kept.
export const updatePresetSchema = z.object({
  institutionType: institutionTypeSchema,
  academicTerm: z.string().trim().min(1).max(60),
  passingScore: z.number().min(0).max(100).optional(),
  absenceThreshold: z.number().int().min(0).nullable().optional(),
  organizationName: z.string().trim().min(2).max(120).optional(),
  subtype: optionalText(40),
  city: optionalText(60),
  contactEmail: z
    .union([z.literal(""), z.string().trim().email().max(120)])
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional(),
  contactPhone: optionalText(30)
});

export type UpdatePresetInput = z.infer<typeof updatePresetSchema>;
