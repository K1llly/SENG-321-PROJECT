import { z } from "zod";

export const councilCaseIdParamSchema = z.string().uuid();

export const createCouncilCaseSchema = z.object({
  studentId: z.string().uuid(),
  reason: z.string().trim().min(1).max(300)
});

export const resolveCouncilCaseSchema = z.object({
  decision: z.string().trim().min(1).max(500)
});

export type CreateCouncilCaseInput = z.infer<typeof createCouncilCaseSchema>;
export type ResolveCouncilCaseInput = z.infer<typeof resolveCouncilCaseSchema>;
