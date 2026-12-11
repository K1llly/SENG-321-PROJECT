import type { Request, Response } from "express";
import { z } from "zod";
import { HttpError } from "../../middleware/error";
import { getAuthUser } from "../../types/auth";
import {
  assignTeacherSchema,
  classIdSchema,
  createClassSchema,
  createCourseSchema,
  enrollStudentSchema
} from "./classes.schema";
import {
  assignTeacher,
  createClass,
  createCourse,
  enrollStudent,
  getClassDetail,
  listClasses,
  listCourses
} from "./classes.service";

function parseOrThrow<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new HttpError(400, "Invalid request payload", "VALIDATION_ERROR");
  }
  return result.data;
}

export async function listClassesHandler(req: Request, res: Response): Promise<void> {
  res.status(200).json(await listClasses(getAuthUser(req)));
}

export async function createClassHandler(req: Request, res: Response): Promise<void> {
  const input = parseOrThrow(createClassSchema, req.body);
  res.status(201).json(await createClass(input));
}

export async function getClassHandler(req: Request, res: Response): Promise<void> {
  const classId = parseOrThrow(classIdSchema, req.params.classId);
  res.status(200).json(await getClassDetail(getAuthUser(req), classId));
}

export async function enrollStudentHandler(req: Request, res: Response): Promise<void> {
  const classId = parseOrThrow(classIdSchema, req.params.classId);
  const { studentId } = parseOrThrow(enrollStudentSchema, req.body);
  res.status(201).json(await enrollStudent(classId, studentId));
}

export async function listCoursesHandler(req: Request, res: Response): Promise<void> {
  const classId = parseOrThrow(classIdSchema, req.params.classId);
  res.status(200).json(await listCourses(getAuthUser(req), classId));
}

export async function createCourseHandler(req: Request, res: Response): Promise<void> {
  const classId = parseOrThrow(classIdSchema, req.params.classId);
  const input = parseOrThrow(createCourseSchema, req.body);
  res.status(201).json(await createCourse(classId, input));
}

export async function assignTeacherHandler(req: Request, res: Response): Promise<void> {
  const classId = parseOrThrow(classIdSchema, req.params.classId);
  const input = parseOrThrow(assignTeacherSchema, req.body);
  res.status(201).json(await assignTeacher(classId, input));
}
