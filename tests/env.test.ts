import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("env", () => {
  it.each(["DATABASE_URL", "JWT_SECRET"])("fails fast when %s is missing", async (name) => {
    vi.stubEnv(name, "");

    await expect(import("../src/config/env.js")).rejects.toThrow(
      `Missing required environment variable: ${name}`
    );
  });

  it("reads numeric settings as numbers", async () => {
    vi.stubEnv("PORT", "4000");
    vi.stubEnv("BCRYPT_SALT_ROUNDS", "12");

    const { env } = await import("../src/config/env.js");

    expect(env.port).toBe(4000);
    expect(env.bcryptSaltRounds).toBe(12);
  });
});
