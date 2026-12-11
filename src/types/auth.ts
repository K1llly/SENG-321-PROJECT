import type { Role } from "@prisma/client";
import type { Request } from "express";

export interface AuthUser {
  id: string;
  username: string;
  role: Role;
}

export type AuthenticatedRequest = Request & { user?: AuthUser };
