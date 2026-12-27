import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import { env } from "../../src/config/env";
import { prisma } from "../../src/lib/prisma";
import {
  createUser,
  getCurrentUser,
  listUsers,
  login
} from "../../src/modules/auth/auth.service";

const runIntegration = process.env.RUN_INTEGRATION === "1";

async function clearAllData(): Promise<void> {
  await prisma.mockExamResult.deleteMany();
  await prisma.mockExamSession.deleteMany();
  await prisma.mockExamTemplate.deleteMany();
  await prisma.grade.deleteMany();
  await prisma.reportCard.deleteMany();
  await prisma.attendance.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.courseTeacher.deleteMany();
  await prisma.examConfig.deleteMany();
  await prisma.scheduleSlot.deleteMany();
  await prisma.course.deleteMany();
  await prisma.classroom.deleteMany();
  await prisma.teacherAvailability.deleteMany();
  await prisma.institutionPreset.deleteMany();
  await prisma.user.deleteMany();
}

describe.runIf(runIntegration)("US-01 auth integration", () => {
  beforeAll(async () => {
    await clearAllData();
  });

  beforeEach(async () => {
    await clearAllData();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("creates a user with a hashed password and omits passwordHash from the response", async () => {
    const created = await createUser({
      username: "manager_auth_it",
      password: "StrongPassword123!",
      fullName: "Manager Auth",
      role: "MANAGER"
    });

    expect(created).toMatchObject({
      username: "manager_auth_it",
      fullName: "Manager Auth",
      role: "MANAGER",
      isActive: true
    });
    expect(created).not.toHaveProperty("passwordHash");

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: created.id } });
    expect(stored.passwordHash).not.toBe("StrongPassword123!");
    expect(stored.passwordHash.startsWith("$2")).toBe(true);
  });

  it("rejects duplicate usernames with 409 USERNAME_TAKEN", async () => {
    await createUser({
      username: "dup_user_it",
      password: "StrongPassword123!",
      fullName: "First User",
      role: "STUDENT"
    });

    await expect(
      createUser({
        username: "dup_user_it",
        password: "AnotherPassword123!",
        fullName: "Second User",
        role: "TEACHER"
      })
    ).rejects.toMatchObject({ status: 409, code: "USERNAME_TAKEN" });
  });

  it("logs in with valid credentials and rejects wrong password, unknown or inactive users", async () => {
    const created = await createUser({
      username: "login_user_it",
      password: "StrongPassword123!",
      fullName: "Login User",
      role: "TEACHER"
    });

    const result = await login({ username: "login_user_it", password: "StrongPassword123!" });
    expect(result.tokenType).toBe("Bearer");
    expect(result.role).toBe("TEACHER");
    expect(result.expiresIn).toBeGreaterThan(0);

    const payload = jwt.verify(result.token, env.jwtSecret) as {
      sub: string;
      username: string;
      role: string;
    };
    expect(payload).toMatchObject({
      sub: created.id,
      username: "login_user_it",
      role: "TEACHER"
    });

    await expect(
      login({ username: "login_user_it", password: "WrongPassword!" })
    ).rejects.toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });

    await expect(
      login({ username: "missing_user_it", password: "StrongPassword123!" })
    ).rejects.toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });

    await prisma.user.update({ where: { id: created.id }, data: { isActive: false } });
    await expect(
      login({ username: "login_user_it", password: "StrongPassword123!" })
    ).rejects.toMatchObject({
      status: 403,
      code: "ACCOUNT_INACTIVE",
      message: "Your account is inactive, please contact your manager for further information."
    });
  });

  it("returns active user profile and rejects inactive or unknown user ids", async () => {
    const created = await createUser({
      username: "me_user_it",
      password: "StrongPassword123!",
      fullName: "Me User",
      role: "STUDENT"
    });

    await expect(getCurrentUser(created.id)).resolves.toMatchObject({
      id: created.id,
      username: "me_user_it",
      role: "STUDENT",
      isActive: true
    });

    await prisma.user.update({ where: { id: created.id }, data: { isActive: false } });
    await expect(getCurrentUser(created.id)).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED"
    });

    await expect(getCurrentUser("00000000-0000-0000-0000-000000000000")).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED"
    });
  });

  it("lists users ordered by role and username and filters by role", async () => {
    await createUser({
      username: "student_b_it",
      password: "StrongPassword123!",
      fullName: "Student B",
      role: "STUDENT"
    });
    await createUser({
      username: "teacher_a_it",
      password: "StrongPassword123!",
      fullName: "Teacher A",
      role: "TEACHER"
    });
    await createUser({
      username: "student_a_it",
      password: "StrongPassword123!",
      fullName: "Student A",
      role: "STUDENT"
    });

    const all = await listUsers({});
    expect(all).toHaveLength(3);

    const students = await listUsers({ role: "STUDENT" });
    expect(students.map((user) => user.username)).toEqual(["student_a_it", "student_b_it"]);
  });

  it("enforces JWT authentication and MANAGER RBAC across /auth and /users routes", async () => {
    const app = createApp();
    await createUser({
      username: "rbac_manager_it",
      password: "StrongPassword123!",
      fullName: "RBAC Manager",
      role: "MANAGER"
    });
    await createUser({
      username: "rbac_teacher_it",
      password: "StrongPassword123!",
      fullName: "RBAC Teacher",
      role: "TEACHER"
    });

    const unauth = await request(app).get("/auth/me");
    expect(unauth.status).toBe(401);

    const managerLogin = await request(app)
      .post("/auth/login")
      .send({ username: "rbac_manager_it", password: "StrongPassword123!" });
    expect(managerLogin.status).toBe(200);
    const managerToken = managerLogin.body.token as string;

    const meRes = await request(app)
      .get("/auth/me")
      .set("Authorization", `Bearer ${managerToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body).toMatchObject({ username: "rbac_manager_it", role: "MANAGER" });

    const createRes = await request(app)
      .post("/users")
      .set("Authorization", `Bearer ${managerToken}`)
      .send({
        username: "rbac_student_it",
        password: "StrongPassword123!",
        fullName: "RBAC Student",
        role: "STUDENT"
      });
    expect(createRes.status).toBe(201);

    const teacherLogin = await request(app)
      .post("/auth/login")
      .send({ username: "rbac_teacher_it", password: "StrongPassword123!" });
    const teacherToken = teacherLogin.body.token as string;

    const forbiddenList = await request(app)
      .get("/users")
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(forbiddenList.status).toBe(403);

    const forbiddenCreate = await request(app)
      .post("/users")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({
        username: "unauthorized_user",
        password: "StrongPassword123!",
        fullName: "Unauthorized User",
        role: "STUDENT"
      });
    expect(forbiddenCreate.status).toBe(403);
  });
});
