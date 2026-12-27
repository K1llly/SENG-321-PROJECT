import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/error";
import type { CreateCouncilCaseInput } from "./council.schema";

const caseInclude = {
  student: {
    select: {
      id: true,
      fullName: true,
      username: true,
      enrollments: {
        select: { classroom: { select: { name: true } } }
      }
    }
  }
} as const;

type CouncilCaseRow = Awaited<ReturnType<typeof prisma.councilCase.findUniqueOrThrow>> & {
  student: {
    id: string;
    fullName: string;
    username: string;
    enrollments: Array<{ classroom: { name: string } }>;
  };
};

function toCouncilCase(row: CouncilCaseRow) {
  const classNames = [
    ...new Set(row.student.enrollments.map((enrollment) => enrollment.classroom.name))
  ].join(", ");
  return {
    id: row.id,
    studentId: row.studentId,
    fullName: row.student.fullName,
    username: row.student.username,
    className: classNames || null,
    reason: row.reason,
    status: row.status,
    decision: row.decision,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

export async function listCouncilCases() {
  const rows = await prisma.councilCase.findMany({
    include: caseInclude,
    orderBy: { createdAt: "desc" }
  });
  return rows.map((row) => toCouncilCase(row as CouncilCaseRow));
}

export async function createCouncilCase(input: CreateCouncilCaseInput) {
  const student = await prisma.user.findFirst({
    where: { id: input.studentId, role: "STUDENT", isActive: true },
    select: { id: true }
  });
  if (!student) {
    throw new HttpError(404, "Student not found or not active", "STUDENT_NOT_FOUND");
  }
  const existing = await prisma.councilCase.findFirst({
    where: { studentId: input.studentId, status: "OPEN" },
    select: { id: true }
  });
  if (existing) {
    throw new HttpError(409, "An open council case already exists for this student", "COUNCIL_CASE_EXISTS");
  }
  try {
    const row = await prisma.councilCase.create({
      data: { studentId: input.studentId, reason: input.reason },
      include: caseInclude
    });
    return toCouncilCase(row as CouncilCaseRow);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new HttpError(
        409,
        "An open council case already exists for this student",
        "COUNCIL_CASE_EXISTS"
      );
    }
    throw error;
  }
}

export async function resolveCouncilCase(caseId: string, decision: string) {
  const existing = await prisma.councilCase.findUnique({
    where: { id: caseId },
    select: { id: true, status: true }
  });
  if (!existing) {
    throw new HttpError(404, "Council case not found", "CASE_NOT_FOUND");
  }
  if (existing.status === "RESOLVED") {
    throw new HttpError(409, "This council case is already resolved", "CASE_ALREADY_RESOLVED");
  }
  const row = await prisma.councilCase.update({
    where: { id: caseId },
    data: { decision, status: "RESOLVED" },
    include: caseInclude
  });
  return toCouncilCase(row as CouncilCaseRow);
}
