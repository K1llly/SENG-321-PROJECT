import { Prisma, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../../config/env";
import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/error";
import type { AuthUser } from "../../types/auth";
import type { CreateUserInput, ListUsersQuery, LoginInput } from "./auth.schema";

// Compared against when the username does not exist, so a wrong username and a
// wrong password take about the same time and return the same 401.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

const publicUserSelect = {
  id: true,
  username: true,
  fullName: true,
  role: true,
  isActive: true
} as const;

export interface AuthTokenResponse {
  token: string;
  tokenType: "Bearer";
  expiresIn: number;
  role: Role;
}

function invalidCredentials(): HttpError {
  return new HttpError(401, "Username or password is incorrect.", "INVALID_CREDENTIALS");
}

export function signAccessToken(user: { id: string; username: string; role: Role }): {
  token: string;
  expiresIn: number;
} {
  const token = jwt.sign({ username: user.username, role: user.role }, env.jwtSecret, {
    subject: user.id,
    expiresIn: env.jwtExpiresIn as SignOptions["expiresIn"]
  });
  const decoded = jwt.decode(token) as { iat: number; exp: number };
  return { token, expiresIn: decoded.exp - decoded.iat };
}

export async function login(input: LoginInput): Promise<AuthTokenResponse> {
  const user = await prisma.user.findUnique({
    where: { username: input.username },
    select: { id: true, username: true, role: true, isActive: true, passwordHash: true }
  });

  const passwordMatches = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !passwordMatches) {
    throw invalidCredentials();
  }
  if (!user.isActive) {
    throw new HttpError(
      403,
      "Your account is inactive, please contact your manager for further information.",
      "ACCOUNT_INACTIVE"
    );
  }

  const { token, expiresIn } = signAccessToken(user);
  return { token, tokenType: "Bearer", expiresIn, role: user.role };
}

export async function getCurrentUser(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: publicUserSelect });
  if (!user || !user.isActive) {
    throw new HttpError(401, "User no longer exists or is inactive", "UNAUTHORIZED");
  }
  return user;
}

export async function listUsers(query: ListUsersQuery) {
  const search = query.q?.trim();
  return prisma.user.findMany({
    where: {
      ...(query.role ? { role: query.role } : {}),
      ...(search
        ? {
            OR: [
              { username: { contains: search, mode: "insensitive" as const } },
              { fullName: { contains: search, mode: "insensitive" as const } }
            ]
          }
        : {})
    },
    select: publicUserSelect,
    orderBy: [{ role: "asc" }, { username: "asc" }]
  });
}

export async function createUser(input: CreateUserInput) {
  const passwordHash = await bcrypt.hash(input.password, env.bcryptSaltRounds);
  try {
    return await prisma.user.create({
      data: {
        username: input.username,
        passwordHash,
        fullName: input.fullName,
        role: input.role
      },
      select: publicUserSelect
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new HttpError(409, "A user with this username already exists", "USERNAME_TAKEN");
    }
    throw error;
  }
}

export async function resetPassword(userId: string, newPassword: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, username: true }
  });
  if (!user) {
    throw new HttpError(404, "User not found", "USER_NOT_FOUND");
  }
  const passwordHash = await bcrypt.hash(newPassword, env.bcryptSaltRounds);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  return { id: user.id, username: user.username, updated: true };
}

export async function setUserActive(requester: AuthUser, userId: string, isActive: boolean) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true }
  });
  if (!user) {
    throw new HttpError(404, "User not found", "USER_NOT_FOUND");
  }
  if (requester.id === userId && !isActive) {
    throw new HttpError(400, "You cannot deactivate your own account", "CANNOT_DEACTIVATE_SELF");
  }
  return prisma.user.update({
    where: { id: userId },
    data: { isActive },
    select: publicUserSelect
  });
}

export async function deleteUser(requester: AuthUser, userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true }
  });
  if (!user) {
    throw new HttpError(404, "User not found", "USER_NOT_FOUND");
  }
  if (requester.id === userId) {
    throw new HttpError(400, "You cannot delete your own account", "CANNOT_DELETE_SELF");
  }
  if (user.role === "MANAGER") {
    throw new HttpError(
      400,
      "Manager accounts cannot be deleted; deactivate them instead",
      "CANNOT_DELETE_MANAGER"
    );
  }
  await prisma.user.delete({ where: { id: userId } });
  return { id: userId, deleted: true };
}
