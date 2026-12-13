import { Prisma, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../../config/env";
import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/error";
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
  if (!user || !user.isActive || !passwordMatches) {
    throw invalidCredentials();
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
  return prisma.user.findMany({
    where: query.role ? { role: query.role } : undefined,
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
