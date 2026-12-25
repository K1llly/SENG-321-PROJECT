import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/lib/prisma";
import {
  getStudentAttendance,
  recordAttendance
} from "../../src/modules/attendance/attendance.service";

const runIntegration = process.env.RUN_INTEGRATION === "1";

async function clearDomainData(): Promise<void> {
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
  await prisma.institutionPreset.deleteMany();
}

describe.runIf(runIntegration)("US-03 attendance integration", () => {
  let managerId: string;
  let teacherId: string;
  let otherTeacherId: string;
  let studentAId: string;
  let studentBId: string;

  const manager = () => ({ id: managerId, username: "manager_att_it", role: "MANAGER" as const });
  const teacher = () => ({ id: teacherId, username: "teacher_att_it", role: "TEACHER" as const });
  const otherTeacher = () => ({
    id: otherTeacherId,
    username: "other_teacher_att_it",
    role: "TEACHER" as const
  });
  const studentA = () => ({
    id: studentAId,
    username: "student_a_att_it",
    role: "STUDENT" as const
  });

  async function setupClass(name: string, studentIds: string[] = [studentAId, studentBId]) {
    const classroom = await prisma.classroom.create({
      data: {
        name,
        capacity: 10,
        courses: {
          create: {
            name: "Mathematics",
            teachers: { create: { teacherId } }
          }
        },
        enrollments: {
          create: studentIds.map((studentId) => ({ studentId }))
        }
      }
    });
    return classroom;
  }

  beforeAll(async () => {
    await clearDomainData();
    await prisma.teacherAvailability.deleteMany();
    await prisma.user.deleteMany();

    const m = await prisma.user.create({
      data: { username: "manager_att_it", passwordHash: "x", fullName: "Manager", role: "MANAGER" }
    });
    const t1 = await prisma.user.create({
      data: { username: "teacher_att_it", passwordHash: "x", fullName: "Teacher 1", role: "TEACHER" }
    });
    const t2 = await prisma.user.create({
      data: {
        username: "other_teacher_att_it",
        passwordHash: "x",
        fullName: "Teacher 2",
        role: "TEACHER"
      }
    });
    const s1 = await prisma.user.create({
      data: {
        username: "student_a_att_it",
        passwordHash: "x",
        fullName: "Student A",
        role: "STUDENT"
      }
    });
    const s2 = await prisma.user.create({
      data: {
        username: "student_b_att_it",
        passwordHash: "x",
        fullName: "Student B",
        role: "STUDENT"
      }
    });

    managerId = m.id;
    teacherId = t1.id;
    otherTeacherId = t2.id;
    studentAId = s1.id;
    studentBId = s2.id;
  });

  beforeEach(async () => {
    await clearDomainData();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("records attendance statuses, summarizes counts and updates same-day entries without duplicating", async () => {
    const classroom = await setupClass("Class 10-A");

    await recordAttendance(
      classroom.id,
      {
        date: "2026-12-01",
        records: [
          { studentId: studentAId, status: "PRESENT" },
          { studentId: studentBId, status: "ABSENT" }
        ]
      },
      teacher()
    );
    await recordAttendance(
      classroom.id,
      {
        date: "2026-12-02",
        records: [{ studentId: studentAId, status: "LATE" }]
      },
      teacher()
    );
    await recordAttendance(
      classroom.id,
      {
        date: "2026-12-03",
        records: [{ studentId: studentAId, status: "EXCUSED" }]
      },
      teacher()
    );

    // Correcting 2026-12-01 for Student A must update the existing row, not create a duplicate.
    await recordAttendance(
      classroom.id,
      {
        date: "2026-12-01",
        records: [{ studentId: studentAId, status: "ABSENT" }]
      },
      teacher()
    );

    const summary = await getStudentAttendance(studentAId, {}, studentA());
    expect(summary.records).toHaveLength(3);
    expect(summary).toMatchObject({
      studentId: studentAId,
      totalPresent: 0,
      totalAbsent: 1,
      totalLate: 1,
      totalExcused: 1,
      absenceThreshold: null,
      overAbsenceLimit: false
    });
    expect(summary.records.map((r) => [r.date, r.status])).toEqual([
      ["2026-12-01", "ABSENT"],
      ["2026-12-02", "LATE"],
      ["2026-12-03", "EXCUSED"]
    ]);
  });

  it("flags overAbsenceLimit only when unexcused ABSENT exceeds the active preset threshold", async () => {
    await prisma.institutionPreset.create({
      data: {
        institutionType: "HIGH_SCHOOL",
        academicTerm: "2026-2027 1st term",
        passingScore: 50,
        absenceThreshold: 2
      }
    });
    const classroom = await setupClass("Class 11-B", [studentAId]);

    await recordAttendance(
      classroom.id,
      { date: "2026-12-01", records: [{ studentId: studentAId, status: "ABSENT" }] },
      teacher()
    );
    await recordAttendance(
      classroom.id,
      { date: "2026-12-02", records: [{ studentId: studentAId, status: "ABSENT" }] },
      teacher()
    );
    await recordAttendance(
      classroom.id,
      { date: "2026-12-03", records: [{ studentId: studentAId, status: "EXCUSED" }] },
      teacher()
    );
    await recordAttendance(
      classroom.id,
      { date: "2026-12-04", records: [{ studentId: studentAId, status: "LATE" }] },
      teacher()
    );

    const atLimit = await getStudentAttendance(studentAId, {}, teacher());
    expect(atLimit).toMatchObject({
      totalAbsent: 2,
      totalExcused: 1,
      totalLate: 1,
      absenceThreshold: 2,
      overAbsenceLimit: false
    });

    await recordAttendance(
      classroom.id,
      { date: "2026-12-05", records: [{ studentId: studentAId, status: "ABSENT" }] },
      teacher()
    );

    const overLimit = await getStudentAttendance(studentAId, {}, teacher());
    expect(overLimit).toMatchObject({
      totalAbsent: 3,
      absenceThreshold: 2,
      overAbsenceLimit: true
    });
  });

  it("filters attendance records by classId across multiple enrollments", async () => {
    const classOne = await setupClass("Class One", [studentAId]);
    const classTwo = await setupClass("Class Two", [studentAId]);

    await recordAttendance(
      classOne.id,
      { date: "2026-12-01", records: [{ studentId: studentAId, status: "PRESENT" }] },
      teacher()
    );
    await recordAttendance(
      classTwo.id,
      { date: "2026-12-02", records: [{ studentId: studentAId, status: "ABSENT" }] },
      teacher()
    );

    const filtered = await getStudentAttendance(studentAId, { classId: classTwo.id }, manager());
    expect(filtered.records).toHaveLength(1);
    expect(filtered.records[0]).toMatchObject({
      classroomId: classTwo.id,
      date: "2026-12-02",
      status: "ABSENT"
    });
  });

  it("rejects duplicate students, unenrolled students, missing classes and unassigned teachers", async () => {
    const classroom = await setupClass("Class 12-C", [studentAId]);

    await expect(
      recordAttendance(
        classroom.id,
        {
          date: "2026-12-01",
          records: [
            { studentId: studentAId, status: "PRESENT" },
            { studentId: studentAId, status: "ABSENT" }
          ]
        },
        teacher()
      )
    ).rejects.toMatchObject({ status: 400, code: "DUPLICATE_STUDENT" });

    await expect(
      recordAttendance(
        classroom.id,
        {
          date: "2026-12-01",
          records: [{ studentId: studentBId, status: "PRESENT" }]
        },
        teacher()
      )
    ).rejects.toMatchObject({ status: 400, code: "STUDENT_NOT_ENROLLED" });

    await expect(
      recordAttendance(
        classroom.id,
        {
          date: "2026-12-01",
          records: [{ studentId: studentAId, status: "PRESENT" }]
        },
        otherTeacher()
      )
    ).rejects.toMatchObject({ status: 403, code: "NOT_ASSIGNED" });

    await expect(
      recordAttendance(
        "00000000-0000-0000-0000-000000000000",
        {
          date: "2026-12-01",
          records: [{ studentId: studentAId, status: "PRESENT" }]
        },
        teacher()
      )
    ).rejects.toMatchObject({ status: 404, code: "CLASS_NOT_FOUND" });
  });

  it("enforces read visibility for students, teachers and managers", async () => {
    await setupClass("Class 9-A", [studentAId]);

    await expect(getStudentAttendance(studentBId, {}, studentA())).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN"
    });
    await expect(getStudentAttendance(studentAId, {}, otherTeacher())).rejects.toMatchObject({
      status: 403,
      code: "NOT_ASSIGNED"
    });
    await expect(getStudentAttendance(teacherId, {}, manager())).rejects.toMatchObject({
      status: 404,
      code: "STUDENT_NOT_FOUND"
    });

    await expect(getStudentAttendance(studentAId, {}, manager())).resolves.toMatchObject({
      studentId: studentAId,
      records: []
    });
  });
});
