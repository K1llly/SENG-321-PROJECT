import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  user: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    count: vi.fn()
  }
}));

vi.mock("../src/lib/prisma", () => ({ prisma: prismaMock }));

import { createApp } from "../src/app";

const managerId = "11111111-1111-4111-8111-111111111111";
const targetId = "22222222-2222-4222-8222-222222222222";

function tokenFor(role: "MANAGER" | "TEACHER" | "STUDENT", id = managerId): string {
  return jwt.sign({ userId: id, username: "user", role }, "test-secret");
}

const userRow = {
  id: targetId,
  username: "new_teacher",
  fullName: "New Teacher",
  role: "TEACHER",
  isActive: true
};

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.user.count.mockResolvedValue(1);
});

describe("user management routes", () => {
  it("lists users with search and role filters for a manager", async () => {
    prismaMock.user.findMany.mockResolvedValue([userRow]);

    const response = await request(createApp())
      .get("/users?role=TEACHER&q=new")
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`);

    expect(response.status).toBe(200);
    expect(response.body[0]).toMatchObject({ username: "new_teacher" });
    const query = prismaMock.user.findMany.mock.calls[0]?.[0] as {
      where?: { role?: string; OR?: unknown[] };
    };
    expect(query.where?.role).toBe("TEACHER");
    expect(query.where?.OR).toHaveLength(2);
  });

  it("forbids non-managers", async () => {
    const response = await request(createApp())
      .get("/users")
      .set("Authorization", `Bearer ${tokenFor("TEACHER")}`);
    expect(response.status).toBe(403);
  });

  it("creates a user", async () => {
    prismaMock.user.create.mockResolvedValue(userRow);

    const response = await request(createApp())
      .post("/users")
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`)
      .send({
        username: "new_teacher",
        password: "Password123!",
        fullName: "New Teacher",
        role: "TEACHER"
      });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ id: targetId, role: "TEACHER" });
  });

  it("resets a user's password", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: targetId, username: "new_teacher" });
    prismaMock.user.update.mockResolvedValue({ id: targetId });

    const response = await request(createApp())
      .patch(`/users/${targetId}/password`)
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`)
      .send({ newPassword: "NewPassword123!" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: targetId, username: "new_teacher", updated: true });
    expect(prismaMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: targetId },
        data: expect.objectContaining({ passwordHash: expect.any(String) })
      })
    );
  });

  it("rejects a short reset password", async () => {
    const response = await request(createApp())
      .patch(`/users/${targetId}/password`)
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`)
      .send({ newPassword: "short" });
    expect(response.status).toBe(400);
  });

  it("toggles account status but cannot deactivate the current manager", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: targetId });
    prismaMock.user.update.mockResolvedValue({ ...userRow, isActive: false });

    const response = await request(createApp())
      .patch(`/users/${targetId}/status`)
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`)
      .send({ isActive: false });
    expect(response.status).toBe(200);
    expect(response.body.isActive).toBe(false);

    prismaMock.user.findUnique.mockResolvedValue({ id: managerId });
    const selfResponse = await request(createApp())
      .patch(`/users/${managerId}/status`)
      .set("Authorization", `Bearer ${tokenFor("MANAGER", managerId)}`)
      .send({ isActive: false });
    expect(selfResponse.status).toBe(400);
    expect(selfResponse.body.code).toBe("CANNOT_DEACTIVATE_SELF");
  });

  it("deletes a teacher/student but protects managers and the current user", async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce({ id: targetId, role: "TEACHER" });
    prismaMock.user.delete.mockResolvedValue({ id: targetId });

    const response = await request(createApp())
      .delete(`/users/${targetId}`)
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: targetId, deleted: true });

    prismaMock.user.findUnique.mockResolvedValueOnce({ id: targetId, role: "MANAGER" });
    const managerResponse = await request(createApp())
      .delete(`/users/${targetId}`)
      .set("Authorization", `Bearer ${tokenFor("MANAGER")}`);
    expect(managerResponse.status).toBe(400);
    expect(managerResponse.body.code).toBe("CANNOT_DELETE_MANAGER");

    prismaMock.user.findUnique.mockResolvedValueOnce({ id: managerId, role: "MANAGER" });
    const selfResponse = await request(createApp())
      .delete(`/users/${managerId}`)
      .set("Authorization", `Bearer ${tokenFor("MANAGER", managerId)}`);
    expect(selfResponse.status).toBe(400);
    expect(selfResponse.body.code).toBe("CANNOT_DELETE_SELF");
  });
});
