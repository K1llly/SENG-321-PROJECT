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
  role: roleSchema.optional()
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
