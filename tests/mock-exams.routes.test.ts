import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const service = vi.hoisted(() => ({
  createSession: vi.fn(),
  createTemplate: vi.fn(),
  deleteSession: vi.fn(),
  deleteTemplate: vi.fn(),
  getMockExamPolicy: vi.fn(),
  getSession: vi.fn(),
  getStudentResults: vi.fn(),
  getTemplate: vi.fn(),
  listSessions: vi.fn(),
  listTemplates: vi.fn(),
  saveResults: vi.fn(),
  updateTemplate: vi.fn()
}));

vi.mock("../src/modules/mock-exams/mock-exams.service", () => service);

const prismaMock = vi.hoisted(() => ({ user: { count: vi.fn() } }));
vi.mock("../src/lib/prisma", () => ({ prisma: prismaMock }));

import { createApp } from "../src/app";

type Role = "MANAGER" | "TEACHER" | "STUDENT";
type Method = "get" | "post" | "put" | "delete";

const id = "11111111-1111-4111-8111-111111111111";
const template = { name: "TYT", wrongPenaltyRatio: 4, sections: [{ subject: "Maths", questionCount: 40 }] };
const session = { templateId: id, classroomId: id, title: "Mock 1", examDate: "2026-12-20" };
const results = { results: [{ studentId: id, sections: [{ sectionId: id, correct: 30, wrong: 8 }] }] };

function send(role: Role | null, method: Method, path: string, body?: object) {
  const call = request(createApp())[method](path);
  if (role) {
    call.set("Authorization", `Bearer ${jwt.sign({ userId: "u1", username: "user", role }, "test-secret")}`);
  }
  return call.send(body);
}

const everyone: Role[] = ["MANAGER", "TEACHER", "STUDENT"];
const routes: { method: Method; path: string; roles: Role[]; status: number; handler: keyof typeof service; body?: object }[] = [
  { method: "get", path: "/mock-exams/policy", roles: everyone, status: 200, handler: "getMockExamPolicy" },
  { method: "get", path: "/mock-exams/templates", roles: ["MANAGER", "TEACHER"], status: 200, handler: "listTemplates" },
  { method: "post", path: "/mock-exams/templates", roles: ["MANAGER"], status: 201, handler: "createTemplate", body: template },
  { method: "get", path: `/mock-exams/templates/${id}`, roles: ["MANAGER", "TEACHER"], status: 200, handler: "getTemplate" },
  { method: "put", path: `/mock-exams/templates/${id}`, roles: ["MANAGER"], status: 200, handler: "updateTemplate", body: template },
  { method: "delete", path: `/mock-exams/templates/${id}`, roles: ["MANAGER"], status: 204, handler: "deleteTemplate" },
  { method: "get", path: "/mock-exams/sessions", roles: everyone, status: 200, handler: "listSessions" },
  { method: "post", path: "/mock-exams/sessions", roles: ["MANAGER"], status: 201, handler: "createSession", body: session },
  { method: "get", path: `/mock-exams/sessions/${id}`, roles: everyone, status: 200, handler: "getSession" },
  { method: "delete", path: `/mock-exams/sessions/${id}`, roles: ["MANAGER"], status: 204, handler: "deleteSession" },
  { method: "put", path: `/mock-exams/sessions/${id}/results`, roles: ["TEACHER"], status: 200, handler: "saveResults", body: results },
  { method: "get", path: `/students/${id}/mock-exam-results`, roles: everyone, status: 200, handler: "getStudentResults" }
];

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.user.count.mockResolvedValue(1);
  for (const handler of Object.values(service)) {
    handler.mockResolvedValue({});
  }
});

describe("mock exam permissions", () => {
  for (const { method, path, roles, status, handler, body } of routes) {
    it(`${method.toUpperCase()} ${path.replaceAll(id, ":id")} is for ${roles.join(", ")}`, async () => {
      expect((await send(null, method, path, body)).status).toBe(401);

      for (const role of everyone) {
        service[handler].mockClear();
        const response = await send(role, method, path, body);
        const allowed = roles.includes(role);

        expect(response.status, role).toBe(allowed ? status : 403);
        expect(service[handler], role).toHaveBeenCalledTimes(allowed ? 1 : 0);
      }
    });
  }
});

describe("mock exam validation", () => {
  it.each([
    { name: "a penalty ratio other than 0, 3 or 4", body: { ...template, wrongPenaltyRatio: 2 } },
    { name: "no sections", body: { ...template, sections: [] } },
    { name: "a section without questions", body: { ...template, sections: [{ subject: "Maths", questionCount: 0 }] } }
  ])("rejects a template with $name", async ({ body }) => {
    const response = await send("MANAGER", "post", "/mock-exams/templates", body);

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_ERROR");
    expect(service.createTemplate).not.toHaveBeenCalled();
  });

  it("does not let a session affect the final grade unless asked", async () => {
    await send("MANAGER", "post", "/mock-exams/sessions", session);

    expect(service.createSession.mock.calls[0][0].affectsFinalGrade).toBe(false);
  });

  it("rejects a wrongly formatted date", async () => {
    const response = await send("MANAGER", "post", "/mock-exams/sessions", { ...session, examDate: "20.12.2026" });

    expect(response.status).toBe(400);
  });

  it.each([-1, 1.5])("rejects %s as a correct count", async (correct) => {
    const response = await send("TEACHER", "put", `/mock-exams/sessions/${id}/results`, {
      results: [{ studentId: id, sections: [{ sectionId: id, correct, wrong: 0 }] }]
    });

    expect(response.status).toBe(400);
    expect(service.saveResults).not.toHaveBeenCalled();
  });

  it("rejects an id that is not a UUID", async () => {
    expect((await send("MANAGER", "get", "/mock-exams/sessions/1")).status).toBe(400);
  });
});
