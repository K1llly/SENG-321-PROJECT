import type { Request, Response } from "express";
import { z } from "zod";
import { HttpError } from "../../middleware/error";
import { getAuthUser } from "../../types/auth";
import {
  attendanceOverviewQuerySchema,
  classIdParamSchema,
  recordAttendanceSchema,
  studentAttendanceQuerySchema,
  studentIdParamSchema
} from "./attendance.schema";
import {
  getAttendanceOverview,
  getStudentAttendance,
  recordAttendance
} from "./attendance.service";

function parseOrThrow<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new HttpError(400, "Invalid request payload", "VALIDATION_ERROR");
  }
  return result.data;
}

export async function recordAttendanceHandler(req: Request, res: Response): Promise<void> {
  const classId = parseOrThrow(classIdParamSchema, req.params.classId);
  const input = parseOrThrow(recordAttendanceSchema, req.body);
  res.status(201).json(await recordAttendance(classId, input, getAuthUser(req)));
}

export async function getStudentAttendanceHandler(req: Request, res: Response): Promise<void> {
  const studentId = parseOrThrow(studentIdParamSchema, req.params.studentId);
  const query = parseOrThrow(studentAttendanceQuerySchema, req.query);
  res.status(200).json(await getStudentAttendance(studentId, query, getAuthUser(req)));
}

export async function getAttendanceOverviewHandler(req: Request, res: Response): Promise<void> {
  const query = parseOrThrow(attendanceOverviewQuerySchema, req.query);
  res.status(200).json(await getAttendanceOverview(query));
}
