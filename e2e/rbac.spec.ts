import { expect, test } from "@playwright/test";
import {
  ApiUser,
  MANAGER,
  createAccount,
  createClassroom,
  type Classroom,
  type Method
} from "./support/api";
import { expectMessage, pageTitle, signIn } from "./support/ui";

type Actor = "manager" | "teacher" | "otherTeacher" | "student" | "otherStudent";

interface Rule {
  name: string;
  actors: Actor[];
  method: Method;
  path: (room: Classroom) => string;
  data?: (room: Classroom) => unknown;
}

const examConfig = {
  weights: [
    { examType: "MIDTERM", weightPercentage: 40 },
    { examType: "FINAL", weightPercentage: 60 }
  ]
};
const grade = (room: Classroom) => ({ courseId: room.courseId, examType: "MIDTERM", score: 90 });
const attendance = (room: Classroom) => ({
  date: "2026-12-01",
  records: [{ studentId: room.student.id, status: "PRESENT" }]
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
  }
];

test.describe("Role permissions (403)", () => {
  let room: Classroom;
  let users: Record<Actor, ApiUser>;

  test.beforeAll(async ({ playwright }) => {
    const request = await playwright.request.newContext();
    const manager = await ApiUser.login(request, MANAGER.username);
    room = await createClassroom(manager);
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
  });

  test("web: a student does not see manager pages and gets no data by opening the address", async ({ page }) => {
    await signIn(page, room.student.username);
    await expect(pageTitle(page, "Report Card")).toBeVisible();
    await expect(page.getByRole("link", { name: "Users & Assignments" })).toHaveCount(0);

    await page.goto("/dashboard/users");
    await expectMessage(page, "Access denied");
    await expect(page.getByText(MANAGER.username)).toHaveCount(0);
  });
});
