import { expect, test } from "@playwright/test";
import {
  ApiUser,
  MANAGER,
  createAccount,
  createClassroom,
  createMockExam,
  lesson,
  mockExamAnswers,
  mockExamTemplate,
  onlyFreeAt,
  type Classroom,
  type Method,
  type MockExam
} from "./support/api";
import { expectMessage, pageTitle, signIn } from "./support/ui";

type Actor = "manager" | "teacher" | "otherTeacher" | "student" | "otherStudent";

type Room = Classroom & { exam: MockExam; slotId: string };

interface Rule {
  name: string;
  actors: Actor[];
  method: Method;
  path: (room: Room) => string;
  data?: (room: Room) => unknown;
}

const examConfig = {
  weights: [
    { examType: "MIDTERM", weightPercentage: 40 },
    { examType: "FINAL", weightPercentage: 60 }
  ]
};
const grade = (room: Room) => ({ courseId: room.courseId, examType: "MIDTERM", score: 90 });
const attendance = (room: Room) => ({
  date: "2026-12-01",
  records: [{ studentId: room.student.id, status: "PRESENT" }]
});

const mockExamResults = ({ exam, student }: Room) => ({
  results: [
    mockExamAnswers(exam, student.id, [
      { correct: 10, wrong: 3 },
      { correct: 5, wrong: 0 }
    ])
  ]
});

// Valid request bodies, so a 403 can only come from the permission check.
const forbidden: Rule[] = [
  { name: "list users", actors: ["teacher", "student"], method: "GET", path: () => "/users" },
  {
    name: "create a user",
    actors: ["teacher", "student"],
    method: "POST",
    path: () => "/users",
    data: () => ({ username: "intruder", fullName: "Intruder", password: "Password123!", role: "MANAGER" })
  },
  {
    name: "change the organization",
    actors: ["teacher", "student"],
    method: "PUT",
    path: () => "/setup/preset",
    data: () => ({ institutionType: "COURSES", academicTerm: "Any" })
  },
  {
    name: "create a class",
    actors: ["teacher", "student"],
    method: "POST",
    path: () => "/classes",
    data: () => ({ name: "Not allowed", capacity: 5 })
  },
  {
    name: "add a course",
    actors: ["teacher", "student"],
    method: "POST",
    path: (room) => `/classes/${room.classId}/courses`,
    data: () => ({ name: "Not allowed" })
  },
  {
    name: "assign a teacher",
    actors: ["teacher", "student"],
    method: "POST",
    path: (room) => `/classes/${room.classId}/teachers`,
    data: (room) => ({ courseId: room.courseId, teacherId: room.teacher.id })
  },
  {
    name: "enroll a student",
    actors: ["teacher", "student"],
    method: "POST",
    path: (room) => `/classes/${room.classId}/enrollments`,
    data: (room) => ({ studentId: room.student.id })
  },
  {
    name: "change exam weights",
    actors: ["manager", "otherTeacher", "student"],
    method: "PUT",
    path: (room) => `/courses/${room.courseId}/exam-config`,
    data: () => examConfig
  },
  {
    name: "enter a grade",
    actors: ["manager", "otherTeacher", "student"],
    method: "POST",
    path: (room) => `/students/${room.student.id}/grades`,
    data: grade
  },
  {
    name: "record attendance",
    actors: ["manager", "otherTeacher", "student"],
    method: "POST",
    path: (room) => `/classes/${room.classId}/attendance`,
    data: attendance
  },
  {
    name: "read another student's report card",
    actors: ["otherTeacher", "otherStudent"],
    method: "GET",
    path: (room) => `/students/${room.student.id}/report-card`
  },
  {
    name: "read another student's attendance",
    actors: ["otherTeacher", "otherStudent"],
    method: "GET",
    path: (room) => `/students/${room.student.id}/attendance`
  },
  {
    name: "list mock exam templates",
    actors: ["student"],
    method: "GET",
    path: () => "/mock-exams/templates"
  },
  {
    name: "create a mock exam template",
    actors: ["teacher", "student"],
    method: "POST",
    path: () => "/mock-exams/templates",
    data: mockExamTemplate
  },
  {
    name: "create a mock exam session",
    actors: ["teacher", "student"],
    method: "POST",
    path: () => "/mock-exams/sessions",
    data: (room) => ({
      templateId: room.exam.templateId,
      classroomId: room.classId,
      title: "Not allowed",
      examDate: "2026-12-20"
    })
  },
  {
    name: "delete a mock exam session",
    actors: ["teacher", "student"],
    method: "DELETE",
    path: (room) => `/mock-exams/sessions/${room.exam.sessionId}`
  },
  {
    name: "enter mock exam results",
    actors: ["manager", "otherTeacher", "student"],
    method: "PUT",
    path: (room) => `/mock-exams/sessions/${room.exam.sessionId}/results`,
    data: mockExamResults
  },
  {
    name: "open another class's mock exam",
    actors: ["otherTeacher", "otherStudent"],
    method: "GET",
    path: (room) => `/mock-exams/sessions/${room.exam.sessionId}`
  },
  {
    name: "read another student's mock exam results",
    actors: ["otherTeacher", "otherStudent"],
    method: "GET",
    path: (room) => `/students/${room.student.id}/mock-exam-results`
  },
  {
    name: "auto-fill the timetable",
    actors: ["teacher", "student"],
    method: "POST",
    path: () => "/schedule/auto-fill",
    data: (room) => ({ courses: [{ courseId: room.courseId, weeklyHours: 2 }] })
  },
  {
    name: "place a lesson",
    actors: ["teacher", "student"],
    method: "POST",
    path: () => "/schedule/slots",
    data: (room) => ({ courseId: room.courseId, ...lesson("FRIDAY", 8) })
  },
  {
    name: "pin a lesson",
    actors: ["teacher", "student"],
    method: "PATCH",
    path: (room) => `/schedule/slots/${room.slotId}/pin`,
    data: () => ({ isPinned: true })
  },
  {
    name: "delete a lesson",
    actors: ["teacher", "student"],
    method: "DELETE",
    path: (room) => `/schedule/slots/${room.slotId}`
  },
  {
    name: "publish the timetable",
    actors: ["teacher", "student"],
    method: "POST",
    path: () => "/schedule/publish"
  },
  {
    name: "read another teacher's availability",
    actors: ["otherTeacher", "student"],
    method: "GET",
    path: (room) => `/teachers/${room.teacher.id}/availability`
  },
  {
    name: "change another teacher's availability",
    actors: ["otherTeacher", "student"],
    method: "PUT",
    path: (room) => `/teachers/${room.teacher.id}/availability`,
    data: () => onlyFreeAt([])
  },
  {
    name: "save availability as a teacher",
    actors: ["manager", "student"],
    method: "PUT",
    path: () => "/teachers/me/availability",
    data: () => onlyFreeAt([])
  },
  {
    name: "change the grade scale",
    actors: ["teacher", "student"],
    method: "PUT",
    path: () => "/grading/grade-scale",
    data: () => ({ passingScore: 95, letterGrades: [] })
  }
];

test.describe("Role permissions (403)", () => {
  let room: Room;
  let users: Record<Actor, ApiUser>;

  test.beforeAll(async ({ playwright }) => {
    const request = await playwright.request.newContext();
    const manager = await ApiUser.login(request, MANAGER.username);
    const classroom = await createClassroom(manager);
    const slot = await manager.must("POST", "/schedule/slots", {
      courseId: classroom.courseId,
      ...lesson("MONDAY", 1)
    });
    room = {
      ...classroom,
      exam: await createMockExam(manager, classroom.classId),
      slotId: slot.id
    };
    const login = (username: string) => ApiUser.login(request, username);
    users = {
      manager,
      teacher: await login(room.teacher.username),
      student: await login(room.student.username),
      otherTeacher: await login((await createAccount(manager, "TEACHER")).username),
      otherStudent: await login((await createAccount(manager, "STUDENT")).username)
    };
  });

  for (const rule of forbidden) {
    for (const actor of rule.actors) {
      test(`API: ${actor} cannot ${rule.name}`, async () => {
        const response = await users[actor].send(rule.method, rule.path(room), rule.data?.(room));

        expect(response.status(), await response.text()).toBe(403);
      });
    }
  }

  test("API: the assigned teacher can do what the others cannot", async () => {
    const { teacher } = users;
    await teacher.must("PUT", `/courses/${room.courseId}/exam-config`, examConfig);
    await teacher.must("POST", `/students/${room.student.id}/grades`, grade(room));
    await teacher.must("POST", `/classes/${room.classId}/attendance`, attendance(room));
    await teacher.must("GET", `/students/${room.student.id}/report-card`);
    await teacher.must("PUT", `/mock-exams/sessions/${room.exam.sessionId}/results`, mockExamResults(room));
    await teacher.must("GET", `/students/${room.student.id}/mock-exam-results`);
    await teacher.must("PUT", "/teachers/me/availability", onlyFreeAt([lesson("MONDAY", 1)]));
  });

  test("web: a student does not see manager pages and gets no data by opening the address", async ({ page }) => {
    await signIn(page, room.student.username);
    await expect(pageTitle(page, "Report Card")).toBeVisible();
    await expect(page.getByRole("link", { name: "Users & Assignments" })).toHaveCount(0);

    await page.goto("/dashboard/users");
    await expectMessage(page, "Access denied");
    await expect(page.getByText(MANAGER.username)).toHaveCount(0);
  });

  test("web: Grade Weights is only available to students", async ({ page }) => {
    const login = async (username: string) => {
      await signIn(page, username);
      await page.waitForLoadState("networkidle");
    };

    await login(MANAGER.username);
    await expect(pageTitle(page, "Dashboard")).toBeVisible();
    await expect(page.getByRole("link", { name: "Grade Weights" })).toHaveCount(0);
    await page.goto("/dashboard/weights");
    await expectMessage(page, "Access denied");
    expect(await page.locator("tbody tr").count()).toBe(0);

    await page.evaluate(() => localStorage.clear());
    await login(room.teacher.username);
    await expect(pageTitle(page, "My Classes")).toBeVisible();
    await expect(page.getByRole("link", { name: "Grade Weights" })).toHaveCount(0);
    await page.goto("/dashboard/weights");
    await expectMessage(page, "Access denied");
    expect(await page.locator("tbody tr").count()).toBe(0);
  });
});
