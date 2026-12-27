import { expect, type APIRequestContext, type APIResponse } from "@playwright/test";
import { API_URL } from "./env";

// Demo accounts from prisma/seed.ts.
export const PASSWORD = process.env.SEED_PASSWORD ?? "Password123!";
export const MANAGER = { username: "manager_gokay", fullName: "Gökay Göktaş" };
export const TEACHER = { username: "teacher_ahmet", fullName: "Ahmet Yılmaz" };

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export interface Account {
  id: string;
  username: string;
  fullName: string;
}

let counter = 0;
// Unique names keep the tests independent of each other and of retries.
export function unique(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter}`;
}

export class ApiUser {
  private constructor(
    private readonly request: APIRequestContext,
    private readonly token: string
  ) {}

  static async login(request: APIRequestContext, username: string): Promise<ApiUser> {
    const response = await request.post(`${API_URL}/auth/login`, {
      data: { username, password: PASSWORD }
    });
    expect(response.status(), `login of ${username}`).toBe(200);
    return new ApiUser(request, (await response.json()).token);
  }

  send(method: Method, path: string, data?: unknown): Promise<APIResponse> {
    return this.request.fetch(`${API_URL}${path}`, {
      method,
      data,
      headers: { Authorization: `Bearer ${this.token}` }
    });
  }

  // For test preparation: fails the test if the request does not succeed.
  async must<T = { id: string }>(method: Method, path: string, data?: unknown): Promise<T> {
    const response = await this.send(method, path, data);
    expect(response.ok(), `${method} ${path}: ${response.status()} ${await response.text()}`).toBe(true);
    return response.json();
  }
}

export async function createAccount(manager: ApiUser, role: "TEACHER" | "STUDENT"): Promise<Account> {
  const username = unique(role.toLowerCase());
  return manager.must<Account>("POST", "/users", {
    username,
    fullName: `Test ${username}`,
    password: PASSWORD,
    role
  });
}

export interface Classroom {
  classId: string;
  className: string;
  courseId: string;
  courseName: string;
  teacher: Account;
  student: Account;
}

// A class with one course, an assigned teacher and an enrolled student.
export async function createClassroom(manager: ApiUser): Promise<Classroom> {
  const teacher = await createAccount(manager, "TEACHER");
  const student = await createAccount(manager, "STUDENT");
  const className = unique("Class");
  const courseName = unique("Course");
  const { id: classId } = await manager.must("POST", "/classes", { name: className, capacity: 5 });
  const { id: courseId } = await manager.must("POST", `/classes/${classId}/courses`, { name: courseName });
  await manager.must("POST", `/classes/${classId}/teachers`, { courseId, teacherId: teacher.id });
  await manager.must("POST", `/classes/${classId}/enrollments`, { studentId: student.id });
  return { classId, className, courseId, courseName, teacher, student };
}

export async function saveOrganization(
  manager: ApiUser,
  rules: {
    passingScore: number;
    absenceThreshold: number;
    institutionType?: "HIGH_SCHOOL" | "UNIVERSITY" | "COURSES";
  }
): Promise<void> {
  await manager.must("PUT", "/setup/preset", {
    institutionType: "HIGH_SCHOOL",
    academicTerm: "2026-2027 1st term",
    organizationName: "E2E Institution",
    ...rules
  });
}

export interface MockExam {
  templateId: string;
  sessionId: string;
  // In the order of the template: Math with 20 questions, Science with 10.
  sectionIds: string[];
}

export const mockExamTemplate = () => ({
  name: unique("Template"),
  wrongPenaltyRatio: 3,
  sections: [
    { subject: "Math", questionCount: 20 },
    { subject: "Science", questionCount: 10 }
  ]
});

// A template in which three wrong answers cancel one correct answer, and a session of it for the class.
export async function createMockExam(manager: ApiUser, classId: string): Promise<MockExam> {
  const template = await manager.must<{ id: string; sections: { id: string }[] }>(
    "POST",
    "/mock-exams/templates",
    mockExamTemplate()
  );
  const session = await manager.must("POST", "/mock-exams/sessions", {
    templateId: template.id,
    classroomId: classId,
    title: unique("Mock exam"),
    examDate: "2026-12-20"
  });
  return {
    templateId: template.id,
    sessionId: session.id,
    sectionIds: template.sections.map((section) => section.id)
  };
}

// One student's correct and wrong answers per section, as the results endpoint expects them.
export function mockExamAnswers(
  exam: MockExam,
  studentId: string,
  answers: { correct: number; wrong: number }[]
) {
  return {
    studentId,
    sections: answers.map((answer, index) => ({ sectionId: exam.sectionIds[index], ...answer }))
  };
}

export const DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"] as const;
export type Day = (typeof DAYS)[number];

// The eight lesson periods of a day; period 1 is the first.
const PERIOD_STARTS = ["08:00", "08:45", "09:30", "10:15", "11:00", "11:45", "12:30", "13:15"];
const PERIOD_ENDS = [...PERIOD_STARTS.slice(1), "14:00"];

export function lesson(dayOfWeek: Day, period: number) {
  return { dayOfWeek, startTime: PERIOD_STARTS[period - 1], endTime: PERIOD_ENDS[period - 1] };
}

export type Lesson = ReturnType<typeof lesson>;

// Availability in which the teacher is only free in the given lessons.
export function onlyFreeAt(free: Lesson[]) {
  const isFree = (item: Lesson) =>
    free.some((other) => other.dayOfWeek === item.dayOfWeek && other.startTime === item.startTime);
  return {
    slots: DAYS.flatMap((day) =>
      PERIOD_STARTS.map((_, index) => {
        const item = lesson(day, index + 1);
        return { ...item, status: isFree(item) ? "AVAILABLE" : "UNAVAILABLE" };
      })
    )
  };
}

export interface Timetable {
  status: "DRAFT" | "PUBLISHED";
  slots: (Lesson & { id: string; courseId: string; isPinned: boolean })[];
}

// There is one timetable for the whole institution, so each scheduling test starts with an empty one.
export async function clearTimetable(manager: ApiUser): Promise<void> {
  const { slots } = await manager.must<Timetable>("GET", "/schedule");
  for (const slot of slots) {
    await manager.must("DELETE", `/schedule/slots/${slot.id}`);
  }
}
