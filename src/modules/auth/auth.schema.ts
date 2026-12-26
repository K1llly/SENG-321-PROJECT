import { z } from "zod";

export const roleSchema = z.enum(["MANAGER", "TEACHER", "STUDENT"]);

export const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1)
});

export const createUserSchema = z.object({
  username: z.string().trim().min(3),
  password: z.string().min(8),
  fullName: z.string().trim().min(1),
  role: roleSchema
});

export const listUsersQuerySchema = z.object({
  role: roleSchema.optional(),
  q: z.string().trim().max(120).optional()
});

export const userIdParamSchema = z.string().uuid();

export const resetPasswordSchema = z.object({
  newPassword: z.string().min(8).max(72)
});

export const updateStatusSchema = z.object({
  isActive: z.boolean()
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;
