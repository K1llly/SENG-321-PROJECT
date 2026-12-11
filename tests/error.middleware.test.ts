import express, { type Express } from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { errorHandler, HttpError } from "../src/middleware/error";

function appThatThrows(error: unknown): Express {
  const app = express();
  app.get("/boom", () => {
    throw error;
  });
  app.use(errorHandler);
  return app;
}

describe("error handling", () => {
  it("maps an HttpError to its status, code and detail", async () => {
    const error = new HttpError(409, "Class is full", "CLASS_FULL");
    const response = await request(appThatThrows(error)).get("/boom");

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      status: 409,
      code: "CLASS_FULL",
      detail: "Class is full"
    });
  });

  it.each([
    ["an Error", new Error("boom")],
    ["a non-Error value", "boom"]
  ])("maps %s to a 500 problem body", async (_label, error) => {
    const response = await request(appThatThrows(error)).get("/boom");

    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({
      title: "Internal Server Error",
      status: 500,
      code: "INTERNAL_ERROR"
    });
  });

  it("returns a 404 problem body for an unknown route", async () => {
    const response = await request(createApp()).get("/unknown");

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ title: "Not Found", status: 404, code: "NOT_FOUND" });
  });
});

// Known defects reported in the review of PR #41. Each test describes the correct behaviour
// and is expected to fail for now. Once the defect is fixed, change `it.fails` to `it`.
describe("error handling: known defects (PR #41 review)", () => {
  it.fails("returns 400 for a malformed JSON body", async () => {
    const response = await request(createApp())
      .post("/health")
      .set("Content-Type", "application/json")
      .send("{bad");

    expect(response.status).toBe(400);
  });

  it.fails("does not expose internal error messages in a 500 response", async () => {
    const error = new Error("connection to db-host failed");
    const response = await request(appThatThrows(error)).get("/boom");

    expect(response.text).not.toContain("db-host");
  });

  it.fails("sends errors as application/problem+json (QM-11)", async () => {
    const response = await request(createApp()).get("/unknown");

    expect(response.headers["content-type"]).toContain("application/problem+json");
  });
});
