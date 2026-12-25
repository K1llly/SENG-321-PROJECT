import { expect, test } from "@playwright/test";
import {
  ApiUser,
  MANAGER,
  createAccount,
  createClassroom,
  createMockExam,
  mockExamAnswers,
  mockExamTemplate,
  saveOrganization,
  type Account,
  type Classroom,
  type MockExam
} from "./support/api";

// The web app has no mock exam screens yet, so these tests go through the API with each role's own
// sign-in. Replace them with screen tests once the screens are on main.

interface StudentRow {
  studentId: string;
  complete: boolean;
  sections: { subject: string; blank: number; net: number }[];
  totalCorrect: number;
  totalWrong: number;
  totalBlank: number;
  totalNet: number;
}
interface Session {
  id: string;
  affectsFinalGrade: boolean;
  participantCount: number | null;
  averageNet: number | null;
  students: StudentRow[];
}
interface History {
  sessions: { id: string; affectsFinalGrade: boolean; totalNet: number }[];
}

const RULES = { passingScore: 50, absenceThreshold: 10 };

test.describe("Mock exam flow (US-07)", () => {
  let manager: ApiUser;
  let teacher: ApiUser;
  let student: ApiUser;
  let classmate: Account;
  let room: Classroom;

  test.beforeEach(async ({ request }) => {
    manager = await ApiUser.login(request, MANAGER.username);
    await saveOrganization(manager, RULES);
    room = await createClassroom(manager);
    classmate = await createAccount(manager, "STUDENT");
    await manager.must("POST", `/classes/${room.classId}/enrollments`, { studentId: classmate.id });
    teacher = await ApiUser.login(request, room.teacher.username);
    student = await ApiUser.login(request, room.student.username);
  });

  const enterResults = (exam: MockExam, results: unknown[]) =>
    teacher.send("PUT", `/mock-exams/sessions/${exam.sessionId}/results`, { results });
  const openSession = (user: ApiUser, exam: MockExam) =>
    user.must<Session>("GET", `/mock-exams/sessions/${exam.sessionId}`);

  test("the manager creates an exam, the teacher enters results, and a student sees only their own", async ({
    request
  }) => {
    const exam = await createMockExam(manager, room.classId);
    // The exam shows up for the class's teacher and student without results.
    for (const user of [teacher, student]) {
      const sessions = await user.must<Session[]>("GET", "/mock-exams/sessions");
      expect(sessions.map(({ id }) => id)).toEqual([exam.sessionId]);
    }

    const saved = await enterResults(exam, [
      mockExamAnswers(exam, room.student.id, [
        { correct: 14, wrong: 4 },
        { correct: 6, wrong: 1 }
      ]),
      mockExamAnswers(exam, classmate.id, [
        { correct: 20, wrong: 0 },
        { correct: 8, wrong: 2 }
      ])
    ]);
    expect(saved.status(), await saved.text()).toBe(200);

    const forTeacher = await openSession(teacher, exam);
    expect(forTeacher).toMatchObject({ participantCount: 2, averageNet: 22.83 });
    expect(forTeacher.students.map(({ studentId }) => studentId).sort()).toEqual(
      [room.student.id, classmate.id].sort()
    );

    // Net = correct - wrong / 3. The total is 20 - 5 / 3, not the sum of the rounded section nets (18.34).
    const forStudent = await openSession(student, exam);
    expect(forStudent).toMatchObject({ participantCount: null, averageNet: null });
    expect(forStudent.students).toEqual([
      expect.objectContaining({
        studentId: room.student.id,
        complete: true,
        sections: [
          expect.objectContaining({ subject: "Math", blank: 2, net: 12.67 }),
          expect.objectContaining({ subject: "Science", blank: 3, net: 5.67 })
        ],
        totalCorrect: 20,
        totalWrong: 5,
        totalBlank: 5,
        totalNet: 18.33
      })
    ]);

    const other = await ApiUser.login(request, classmate.username);
    const history = await other.must<History>("GET", `/students/${classmate.id}/mock-exam-results`);
    expect(history.sessions).toEqual([expect.objectContaining({ id: exam.sessionId, totalNet: 27.33 })]);
  });

  test("results over the question count are rejected, and the teacher can correct saved results", async () => {
    const exam = await createMockExam(manager, room.classId);
    const answers = (correct: number, wrong: number) => [
      mockExamAnswers(exam, room.student.id, [
        { correct, wrong },
        { correct: 6, wrong: 0 }
      ])
    ];
    const totalNet = async () =>
      (await openSession(student, exam)).students.map((row) => row.totalNet);

    // Math has 20 questions.
    const rejected = await enterResults(exam, answers(18, 3));
    expect(rejected.status()).toBe(400);
    expect(await rejected.json()).toMatchObject({ code: "QUESTION_COUNT_EXCEEDED" });
    expect(await openSession(teacher, exam)).toMatchObject({ participantCount: 0 });

    expect((await enterResults(exam, answers(17, 3))).status()).toBe(200);
    expect(await totalNet()).toEqual([22]);
    expect((await enterResults(exam, answers(11, 9))).status()).toBe(200);
    expect(await totalNet()).toEqual([14]);
    expect(await openSession(teacher, exam)).toMatchObject({ participantCount: 1 });
  });

  test("a teacher of another class cannot save results", async ({ request }) => {
    const exam = await createMockExam(manager, room.classId);
    const outsider = await ApiUser.login(request, (await createAccount(manager, "TEACHER")).username);

    const response = await outsider.send("PUT", `/mock-exams/sessions/${exam.sessionId}/results`, {
      results: [
        mockExamAnswers(exam, room.student.id, [
          { correct: 20, wrong: 0 },
          { correct: 10, wrong: 0 }
        ])
      ]
    });

    expect(response.status()).toBe(403);
    // The status alone is not enough: the results must not have been stored either.
    expect(await openSession(teacher, exam)).toMatchObject({ participantCount: 0 });
  });

  test("a template cannot be changed or deleted once an exam uses it", async () => {
    const { templateId } = await createMockExam(manager, room.classId);
    const path = `/mock-exams/templates/${templateId}`;

    for (const response of [
      await manager.send("PUT", path, mockExamTemplate()),
      await manager.send("DELETE", path)
    ]) {
      expect(response.status()).toBe(409);
      expect(await response.json()).toMatchObject({ code: "TEMPLATE_IN_USE" });
    }
  });

  test("a mock exam does not change the official report card", async () => {
    const readReportCard = async () => ({
      ...(await student.must<object>("GET", `/students/${room.student.id}/report-card`)),
      generatedAt: null // The time of the request.
    });
    await teacher.must("PUT", `/courses/${room.courseId}/exam-config`, {
      weights: [
        { examType: "MIDTERM", weightPercentage: 40 },
        { examType: "FINAL", weightPercentage: 60 }
      ]
    });
    for (const examType of ["MIDTERM", "FINAL"]) {
      await teacher.must("POST", `/students/${room.student.id}/grades`, {
        courseId: room.courseId,
        examType,
        score: 70
      });
    }
    const before = await readReportCard();
    expect(before).toMatchObject({ finalAverage: 70, status: "PASSED" });

    const exam = await createMockExam(manager, room.classId);
    const saved = await enterResults(exam, [
      mockExamAnswers(exam, room.student.id, [
        { correct: 0, wrong: 20 },
        { correct: 0, wrong: 10 }
      ])
    ]);
    expect(saved.status(), await saved.text()).toBe(200);

    expect(await readReportCard()).toEqual(before);
  });

  test("only private courses can let a mock exam affect the final grade", async () => {
    const { templateId } = await createMockExam(manager, room.classId);
    const createCounting = () =>
      manager.send("POST", "/mock-exams/sessions", {
        templateId,
        classroomId: room.classId,
        title: "Counts towards the grade",
        examDate: "2026-12-21",
        affectsFinalGrade: true
      });

    for (const institutionType of ["HIGH_SCHOOL", "UNIVERSITY"] as const) {
      await saveOrganization(manager, { ...RULES, institutionType });
      expect(await teacher.must("GET", "/mock-exams/policy")).toMatchObject({
        institutionType,
        affectsFinalGradeAllowed: false
      });
      const rejected = await createCounting();
      expect(rejected.status(), institutionType).toBe(400);
      expect(await rejected.json()).toMatchObject({ code: "MOCK_EXAM_CANNOT_AFFECT_OFFICIAL_GRADE" });
    }

    await saveOrganization(manager, { ...RULES, institutionType: "COURSES" });
    const created = await createCounting();
    expect(created.status(), await created.text()).toBe(201);
    const { id } = await created.json();
    const affects = async () =>
      (await student.must<Session>("GET", `/mock-exams/sessions/${id}`)).affectsFinalGrade;
    expect(await affects()).toBe(true);

    // The lock is applied again when the institution becomes a school.
    await saveOrganization(manager, RULES);
    expect(await affects()).toBe(false);
  });
});
