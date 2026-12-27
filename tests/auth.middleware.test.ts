import type { Role } from "@prisma/client";
import express, { type Express, type RequestHandler } from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../src/config/env";

const prismaMock = vi.hoisted(() => ({ user: { count: vi.fn() } }));
vi.mock("../src/lib/prisma", () => ({ prisma: prismaMock }));

import { authenticate, authorize } from "../src/middleware/auth";
import { errorHandler } from "../src/middleware/error";
import type { AuthenticatedRequest } from "../src/types/auth";

const validPayload = { userId: "u1", username: "teacher_ahmet", role: "TEACHER" };

beforeEach(() => {
  prismaMock.user.count.mockReset();
  prismaMock.user.count.mockResolvedValue(1);
});

function appWith(...middleware: RequestHandler[]): Express {
  const app = express();
  app.get("/protected", ...middleware, (req, res) => {
    res.json((req as AuthenticatedRequest).user);
  });
  app.use(errorHandler);
  return app;
}

function callWith(authorization: string) {
  return request(appWith(authenticate)).get("/protected").set("Authorization", authorization);
}

describe("authenticate (US-01, AC-01.4)", () => {
  it("accepts a valid token and exposes the user", async () => {
    const response = await callWith(`Bearer ${jwt.sign(validPayload, env.jwtSecret)}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: "u1", username: "teacher_ahmet", role: "TEACHER" });
  });

  it("accepts the standard sub claim as the user id", async () => {
    const token = jwt.sign({ sub: "u2", username: "student_ali", role: "STUDENT" }, env.jwtSecret);
    const response = await callWith(`Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.id).toBe("u2");
  });

  it("rejects a request without a token", async () => {
    const response = await request(appWith(authenticate)).get("/protected");

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("UNAUTHORIZED");
  });

  it("rejects a valid token when the account is inactive or deleted", async () => {
    prismaMock.user.count.mockResolvedValueOnce(0);
    const response = await callWith(`Bearer ${jwt.sign(validPayload, env.jwtSecret)}`);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("UNAUTHORIZED");
  });

  it("rejects a non-Bearer scheme", async () => {
    const response = await callWith("Basic dXNlcjpwYXNz");
    expect(response.status).toBe(401);
  });

  it("rejects an expired token", async () => {
    const token = jwt.sign(validPayload, env.jwtSecret, { expiresIn: -1 });
    const response = await callWith(`Bearer ${token}`);
    expect(response.status).toBe(401);
  });

  it("rejects a token signed with another secret", async () => {
    const token = jwt.sign(validPayload, `${env.jwtSecret}-other`);
    const response = await callWith(`Bearer ${token}`);
    expect(response.status).toBe(401);
  });

  it("rejects a token whose role was tampered with", async () => {
    const [header, , signature] = jwt.sign(validPayload, env.jwtSecret).split(".");
    const forged = Buffer.from(JSON.stringify({ ...validPayload, role: "MANAGER" })).toString(
      "base64url"
    );
    const response = await callWith(`Bearer ${header}.${forged}.${signature}`);
    expect(response.status).toBe(401);
  });

  it("rejects an unsigned token", async () => {
    const token = jwt.sign(validPayload, "", { algorithm: "none" });
    const response = await callWith(`Bearer ${token}`);
    expect(response.status).toBe(401);
  });

  it.each(["userId", "username", "role"])("rejects a token without %s", async (claim) => {
    const payload = Object.fromEntries(
      Object.entries(validPayload).filter(([key]) => key !== claim)
    );
    const response = await callWith(`Bearer ${jwt.sign(payload, env.jwtSecret)}`);
    expect(response.status).toBe(401);
  });
});

describe("authorize (FR-AUTH-03)", () => {
  function callAs(role: Role, ...allowed: Role[]) {
    const token = jwt.sign({ ...validPayload, role }, env.jwtSecret);
    return request(appWith(authenticate, authorize(...allowed)))
      .get("/protected")
      .set("Authorization", `Bearer ${token}`);
  }

  it("allows every listed role", async () => {
    expect((await callAs("MANAGER", "MANAGER", "TEACHER")).status).toBe(200);
    expect((await callAs("TEACHER", "MANAGER", "TEACHER")).status).toBe(200);
  });

  it("returns 403 for a role that is not listed", async () => {
    const response = await callAs("STUDENT", "MANAGER", "TEACHER");

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("FORBIDDEN");
  });

  it("returns 401 when no user was authenticated", async () => {
    const response = await request(appWith(authorize("MANAGER"))).get("/protected");
    expect(response.status).toBe(401);
  });
});
