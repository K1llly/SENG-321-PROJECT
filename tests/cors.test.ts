import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { resolveCorsOrigins } from "../src/config/env";

const liveSite = "https://team23ems.vercel.app";

async function allowedOrigin(origin: string): Promise<string | undefined> {
  const response = await request(createApp()).get("/health").set("Origin", origin);
  return response.headers["access-control-allow-origin"];
}

describe("CORS", () => {
  it.each([liveSite, "http://localhost:5173"])("allows %s", async (origin) => {
    expect(await allowedOrigin(origin)).toBe(origin);
  });

  it.each(["https://evil.example", "http://localhost:5173.evil.example", `${liveSite}.evil.example`])(
    "does not allow %s",
    async (origin) => {
      expect(await allowedOrigin(origin)).toBeUndefined();
    }
  );

  it("does not allow localhost in production", () => {
    expect(resolveCorsOrigins(undefined, "production")).toEqual([liveSite]);
  });

  it("uses CORS_ORIGINS instead of the defaults", () => {
    expect(resolveCorsOrigins("https://a.example, https://b.example", "production")).toEqual([
      "https://a.example",
      "https://b.example"
    ]);
  });
});
