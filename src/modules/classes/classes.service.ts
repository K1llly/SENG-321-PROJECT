import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/error";
import type { AuthUser } from "../../types/auth";
import type { AssignTeacherInput, CreateClassInput, CreateCourseInput } from "./classes.schema";

interface ClassRoomWithCount {
  id: string;
  name: string;
  capacity: number;
  presetId: string | null;
  createdAt: Date;
  _count: { enrollments: number };
}

interface CourseRow {
  id: string;
  classroomId: string;
  name: string;
  code: string | null;
  teachers?: unknown[];
}

export function toClassRoom(classroom: ClassRoomWithCount) {
  const enrolled = classroom._count.enrollments;
  return {
    id: classroom.id,
    name: classroom.name,
    capacity: classroom.capacity,
    enrolled,
    remainingCapacity: Math.max(classroom.capacity - enrolled, 0),
    presetId: classroom.presetId ?? undefined,
    createdAt: classroom.createdAt
  };
}

export function toCourse(course: CourseRow) {
  return {
    id: course.id,
    classroomId: course.classroomId,
    name: course.name,
    ...(course.code ? { code: course.code } : {}),
    ...(course.teachers ? { teachers: course.teachers } : {})
  };
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function visibilityWhere(user: AuthUser): Prisma.ClassroomWhereInput {
  if (user.role === "MANAGER") {
    return {};
  }
  if (user.role === "TEACHER") {
    return { courses: { some: { teachers: { some: { teacherId: user.id } } } } };
  }
  return { enrollments: { some: { studentId: user.id } } };
}

async function assertClassAccess(user: AuthUser, classId: string): Promise<void> {
  const classroom = await prisma.classroom.findUnique({
    where: { id: classId },
    select: { id: true }
  });
  if (!classroom) {
    throw new HttpError(404, "Class not found", "CLASS_NOT_FOUND");
  }

  if (user.role === "MANAGER") {
    return;
  }

  if (user.role === "TEACHER") {
    const assignment = await prisma.courseTeacher.findFirst({
      where: { teacherId: user.id, course: { classroomId: classId } },
      select: { courseId: true }
    });
    if (!assignment) {
      throw new HttpError(403, "You are not assigned to this class", "FORBIDDEN");
    }
    return;
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: { studentId_classroomId: { studentId: user.id, classroomId: classId } },
    select: { id: true }
  });
  if (!enrollment) {
    throw new HttpError(403, "You are not enrolled in this class", "FORBIDDEN");
  }
}

export async function createClass(input: CreateClassInput) {
  if (input.presetId) {
    const preset = await prisma.institutionPreset.findUnique({
      where: { id: input.presetId },
      select: { id: true }
    });
    if (!preset) {
      throw new HttpError(400, "Institution preset not found", "INVALID_PRESET");
    }
  }

  try {
    const created = await prisma.classroom.create({
      data: {
        name: input.name,
        capacity: input.capacity,
        presetId: input.presetId ?? null
      }
    });

    return {
      id: created.id,
      name: created.name,
      capacity: created.capacity,
      enrolled: 0,
      remainingCapacity: created.capacity,
      presetId: created.presetId ?? undefined,
      createdAt: created.createdAt
    };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "A class with this name already exists", "CLASS_EXISTS");
    }
    throw error;
  }
}

export async function listClasses(user: AuthUser) {
  const classes = await prisma.classroom.findMany({
    where: visibilityWhere(user),
    orderBy: { createdAt: "asc" },
    include: { _count: { select: { enrollments: true } } }
  });
  return classes.map(toClassRoom);
}

export async function getClassDetail(user: AuthUser, classId: string) {
  await assertClassAccess(user, classId);

  const classroom = await prisma.classroom.findUnique({
    where: { id: classId },
    include: {
      _count: { select: { enrollments: true } },
      courses: { orderBy: { createdAt: "asc" }, include: { teachers: true } },
      // Teachers cannot list users, so the roster carries each student's name.
      enrollments: {
        orderBy: { enrolledAt: "asc" },
        include: { student: { select: { id: true, fullName: true, username: true } } }
      }
    }
  });

  if (!classroom) {
    throw new HttpError(404, "Class not found", "CLASS_NOT_FOUND");
  }

  const enrollments =
    user.role === "STUDENT"
      ? classroom.enrollments.filter((enrollment) => enrollment.studentId === user.id)
      : classroom.enrollments;
  const courses =
    user.role === "TEACHER"
      ? classroom.courses.filter((course) =>
          course.teachers.some((assignment) => assignment.teacherId === user.id)
        )
      : classroom.courses;

  return {
    ...toClassRoom(classroom),
    courses: courses.map(toCourse),
    enrollments
  };
}

export async function createCourse(classId: string, input: CreateCourseInput) {
  const classroom = await prisma.classroom.findUnique({
    where: { id: classId },
    select: { id: true }
  });
  if (!classroom) {
    throw new HttpError(404, "Class not found", "CLASS_NOT_FOUND");
  }

  try {
    const created = await prisma.course.create({
      data: {
        classroomId: classId,
        name: input.name,
        code: input.code ?? null
      }
    });
    return toCourse(created);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "A course with this name already exists in the class", "COURSE_EXISTS");
    }
    throw error;
  }
}

export async function listCourses(user: AuthUser, classId: string) {
  await assertClassAccess(user, classId);

  const courses = await prisma.course.findMany({
    where: {
      classroomId: classId,
      ...(user.role === "TEACHER"
        ? { teachers: { some: { teacherId: user.id } } }
        : {})
    },
    orderBy: { createdAt: "asc" },
    include: { teachers: true }
  });
  return courses.map(toCourse);
}

export async function assignTeacher(classId: string, input: AssignTeacherInput) {
  const course = await prisma.course.findFirst({
    where: { id: input.courseId, classroomId: classId },
    select: { id: true }
  });
  if (!course) {
    throw new HttpError(404, "Course not found in this class", "COURSE_NOT_FOUND");
  }

  const teacher = await prisma.user.findFirst({
    where: { id: input.teacherId, role: "TEACHER", isActive: true },
    select: { id: true }
  });
  if (!teacher) {
    throw new HttpError(400, "Teacher not found or not active", "INVALID_TEACHER");
  }

  try {
    return await prisma.courseTeacher.create({
      data: { courseId: input.courseId, teacherId: input.teacherId }
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "Teacher is already assigned to this course", "TEACHER_ALREADY_ASSIGNED");
    }
    throw error;
  }
}

export async function enrollStudent(classId: string, studentId: string) {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string; capacity: number }>>`
      SELECT "id", "capacity" FROM "Classroom" WHERE "id" = ${classId}::uuid FOR UPDATE
    `;
    if (locked.length === 0) {
      throw new HttpError(404, "Class not found", "CLASS_NOT_FOUND");
    }

    const student = await tx.user.findFirst({
      where: { id: studentId, role: "STUDENT", isActive: true },
      select: { id: true }
    });
    if (!student) {
      throw new HttpError(400, "Student not found or not active", "INVALID_STUDENT");
    }

    const alreadyEnrolled = await tx.enrollment.findUnique({
      where: { studentId_classroomId: { studentId, classroomId: classId } }
    });
    if (alreadyEnrolled) {
      throw new HttpError(409, "Student is already enrolled in this class", "ALREADY_ENROLLED");
    }

    const enrolledCount = await tx.enrollment.count({ where: { classroomId: classId } });
    if (enrolledCount >= locked[0].capacity) {
      throw new HttpError(409, "Class is full", "CLASS_FULL");
    }

    return tx.enrollment.create({ data: { studentId, classroomId: classId } });
  });
}
