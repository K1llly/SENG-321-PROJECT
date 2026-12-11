import type { Role } from "@prisma/client";
import type { Request } from "express";

export interface AuthUser {
  id: string;
  username: string;
  role: Role;
}

export type AuthenticatedRequest = Request & { user?: AuthUser };

export function getAuthUser(req: Request): AuthUser {
  const user = (req as AuthenticatedRequest).user;
  if (!user) {
    throw new Error("Authenticated user is missing on the request");
  }
  return user;
}
