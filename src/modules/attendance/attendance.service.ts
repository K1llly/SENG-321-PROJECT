import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/error";
import type { AuthUser } from "../../types/auth";
import type { RecordAttendanceInput, StudentAttendanceQuery } from "./attendance.schema";

type AttendanceStatusValue = "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";

interface AttendanceRecordResponse {
  id: string;
  studentId: string;
  classroomId: string;
  date: string;
  status: AttendanceStatusValue;
}

function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function toRecord(row: {
  id: string;
  date: Date;
  status: AttendanceStatusValue;
  enrollment: { studentId: string; classroomId: string };
}): AttendanceRecordResponse {
  return {
    id: row.id,
    studentId: row.enrollment.studentId,
    classroomId: row.enrollment.classroomId,
    date: toDateOnly(row.date),
    status: row.status
  };
}

// Only a teacher assigned to a course of this class may take its attendance.
async function assertAssignedTeacher(classId: string, teacherId: string): Promise<void> {
  const classroom = await prisma.classroom.findUnique({
    where: { id: classId },
    select: { id: true }
  });
  if (!classroom) {
    throw new HttpError(404, "Class not found", "CLASS_NOT_FOUND");
  }

  const assignment = await prisma.courseTeacher.findFirst({
    where: { teacherId, course: { classroomId: classId } },
    select: { courseId: true }
  });
  if (!assignment) {
    throw new HttpError(403, "You are not assigned to this class", "NOT_ASSIGNED");
  }
}

export async function recordAttendance(
  classId: string,
  input: RecordAttendanceInput,
  requester: AuthUser
): Promise<AttendanceRecordResponse[]> {
  await assertAssignedTeacher(classId, requester.id);

  const studentIds = input.records.map((record) => record.studentId);
  if (new Set(studentIds).size !== studentIds.length) {
    throw new HttpError(400, "A student appears more than once", "DUPLICATE_STUDENT");
  }

  const enrollments = await prisma.enrollment.findMany({
    where: { classroomId: classId, studentId: { in: studentIds } },
    select: { id: true, studentId: true }
  });
  const enrollmentByStudent = new Map(enrollments.map((e) => [e.studentId, e.id]));
  const missing = studentIds.filter((id) => !enrollmentByStudent.has(id));
  if (missing.length > 0) {
    throw new HttpError(
      400,
      `Students not enrolled in this class: ${missing.join(", ")}`,
      "STUDENT_NOT_ENROLLED"
    );
  }

  const date = new Date(`${input.date}T00:00:00.000Z`);
  const include = { enrollment: { select: { studentId: true, classroomId: true } } } as const;

  // Re-submitting a date updates the existing rows instead of duplicating them.
  const rows = await prisma.$transaction(
    input.records.map((record) => {
      const enrollmentId = enrollmentByStudent.get(record.studentId) as string;
      return prisma.attendance.upsert({
        where: { enrollmentId_date: { enrollmentId, date } },
        update: { status: record.status },
        create: { enrollmentId, date, status: record.status },
        include
      });
    })
  );

  return rows.map(toRecord);
}

async function assertCanViewStudent(studentId: string, requester: AuthUser): Promise<void> {
  if (requester.role === "STUDENT") {
    if (requester.id !== studentId) {
      throw new HttpError(403, "Students can only view their own attendance", "FORBIDDEN");
    }
    return;
  }

  if (requester.role === "TEACHER") {
    const shared = await prisma.enrollment.findFirst({
      where: {
        studentId,
        classroom: { courses: { some: { teachers: { some: { teacherId: requester.id } } } } }
      },
      select: { id: true }
    });
    if (!shared) {
      throw new HttpError(403, "You do not teach this student", "NOT_ASSIGNED");
    }
  }
}

export async function getStudentAttendance(
  studentId: string,
  query: StudentAttendanceQuery,
  requester: AuthUser
) {
  await assertCanViewStudent(studentId, requester);

  const student = await prisma.user.findUnique({
    where: { id: studentId },
    select: { role: true }
  });
  if (!student || student.role !== "STUDENT") {
    throw new HttpError(404, "Student not found", "STUDENT_NOT_FOUND");
  }

  const rows = await prisma.attendance.findMany({
    where: {
      enrollment: { studentId, ...(query.classId ? { classroomId: query.classId } : {}) }
    },
    include: { enrollment: { select: { studentId: true, classroomId: true } } },
    orderBy: { date: "asc" }
  });
  const records = rows.map(toRecord);

  const count = (status: AttendanceStatusValue) =>
    records.filter((record) => record.status === status).length;

  // Absence counter: unexcused absences count towards the limit; excused ones are reported separately.
  const totalAbsent = count("ABSENT");
  const preset = await prisma.institutionPreset.findFirst({
    orderBy: { updatedAt: "desc" },
    select: { absenceThreshold: true }
  });
  const absenceThreshold = preset?.absenceThreshold ?? null;

  return {
    studentId,
    records,
    totalAbsent,
    totalExcused: count("EXCUSED"),
    totalLate: count("LATE"),
    totalPresent: count("PRESENT"),
    absenceThreshold,
    overAbsenceLimit: absenceThreshold !== null && totalAbsent > absenceThreshold
  };
}
