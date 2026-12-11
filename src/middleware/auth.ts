import type { Role } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import type { AuthenticatedRequest } from "../types/auth";
import { HttpError } from "./error";

interface AccessTokenPayload {
  userId?: string;
  sub?: string;
  username?: string;
  role?: Role;
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    next(new HttpError(401, "Missing bearer token", "UNAUTHORIZED"));
    return;
  }

  const token = header.slice("Bearer ".length);
  try {
    const payload = jwt.verify(token, env.jwtSecret) as AccessTokenPayload;
    const id = payload.userId ?? payload.sub;
    if (!id || !payload.username || !payload.role) {
      next(new HttpError(401, "Invalid token payload", "UNAUTHORIZED"));
      return;
    }

    (req as AuthenticatedRequest).user = {
      id,
      username: payload.username,
      role: payload.role
    };
    next();
  } catch {
    next(new HttpError(401, "Invalid or expired token", "UNAUTHORIZED"));
  }
}

export function authorize(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      next(new HttpError(401, "Not authenticated", "UNAUTHORIZED"));
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      next(new HttpError(403, "Access denied", "FORBIDDEN"));
      return;
    }
    next();
  };
}
