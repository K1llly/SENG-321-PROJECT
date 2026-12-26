import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() }
}));

vi.mock("../src/lib/prisma", () => ({ prisma: prismaMock }));

import { login } from "../src/modules/auth/auth.service";

const passwordHash = bcrypt.hashSync("Password123!", 4);

beforeEach(() => {
  vi.resetAllMocks();
});

describe("login inactive account", () => {
  it("returns the inactive-account message when the password is correct", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: "u1",
      username: "inactive_user",
      role: "STUDENT",
      isActive: false,
      passwordHash
    });

    await expect(
      login({ username: "inactive_user", password: "Password123!" })
    ).rejects.toMatchObject({
      status: 403,
      code: "ACCOUNT_INACTIVE",
      message: "Your account is inactive, please contact your manager for further information."
    });
  });

  it("still returns invalid credentials for a wrong password", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: "u1",
      username: "inactive_user",
      role: "STUDENT",
      isActive: false,
      passwordHash
    });

    await expect(
      login({ username: "inactive_user", password: "WrongPassword!" })
    ).rejects.toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });
  });
});
