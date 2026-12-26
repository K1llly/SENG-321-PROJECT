import type { Request, Response } from "express";
import { z } from "zod";
import { HttpError } from "../../middleware/error";
import { getAuthUser } from "../../types/auth";
import {
  createUserSchema,
  listUsersQuerySchema,
  loginSchema,
  resetPasswordSchema,
  updateStatusSchema,
  userIdParamSchema
} from "./auth.schema";
import {
  createUser,
  deleteUser,
  getCurrentUser,
  listUsers,
  login,
  resetPassword,
  setUserActive
} from "./auth.service";

function parseOrThrow<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new HttpError(400, "Invalid request payload", "VALIDATION_ERROR");
  }
  return result.data;
}

export async function loginHandler(req: Request, res: Response): Promise<void> {
  const input = parseOrThrow(loginSchema, req.body);
  res.status(200).json(await login(input));
}

export async function meHandler(req: Request, res: Response): Promise<void> {
  res.status(200).json(await getCurrentUser(getAuthUser(req).id));
}

export async function listUsersHandler(req: Request, res: Response): Promise<void> {
  const query = parseOrThrow(listUsersQuerySchema, req.query);
  res.status(200).json(await listUsers(query));
}

export async function createUserHandler(req: Request, res: Response): Promise<void> {
  const input = parseOrThrow(createUserSchema, req.body);
  res.status(201).json(await createUser(input));
}

export async function resetPasswordHandler(req: Request, res: Response): Promise<void> {
  const userId = parseOrThrow(userIdParamSchema, req.params.userId);
  const { newPassword } = parseOrThrow(resetPasswordSchema, req.body);
  res.status(200).json(await resetPassword(userId, newPassword));
}

export async function updateUserStatusHandler(req: Request, res: Response): Promise<void> {
  const userId = parseOrThrow(userIdParamSchema, req.params.userId);
  const { isActive } = parseOrThrow(updateStatusSchema, req.body);
  res.status(200).json(await setUserActive(getAuthUser(req), userId, isActive));
}

export async function deleteUserHandler(req: Request, res: Response): Promise<void> {
  const userId = parseOrThrow(userIdParamSchema, req.params.userId);
  res.status(200).json(await deleteUser(getAuthUser(req), userId));
}
