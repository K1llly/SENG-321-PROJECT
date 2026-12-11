import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";

describe("error handling", () => {
  it("returns a 400 problem+json for malformed JSON", async () => {
    const response = await request(createApp())
      .post("/health")
      .set("Content-Type", "application/json")
      .send("{ this is not valid json");

    expect(response.status).toBe(400);
    expect(response.headers["content-type"]).toContain("application/problem+json");
    expect(response.body).toMatchObject({ title: "Bad Request", status: 400, code: "INVALID_JSON" });
    expect(JSON.stringify(response.body)).not.toContain("Unexpected token");
  });

  it("returns a problem+json for unknown routes", async () => {
    const response = await request(createApp()).get("/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.headers["content-type"]).toContain("application/problem+json");
    expect(response.body).toMatchObject({ status: 404, code: "NOT_FOUND" });
  });
});
