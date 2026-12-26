import type { Request, Response } from "express";
import { z } from "zod";
import { HttpError } from "../../middleware/error";
import { getAuthUser } from "../../types/auth";
import {
  addGradeSchema,
  courseIdParamSchema,
  reportCardQuerySchema,
  studentIdParamSchema,
  updateExamConfigSchema,
  updateGradeScaleSchema
} from "./grading.schema";
import {
  addGrade,
  getExamConfig,
  getGradeScale,
  getReportCard,
  updateExamConfig,
  updateGradeScale
} from "./grading.service";

function parseOrThrow<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new HttpError(400, "Invalid request payload", "VALIDATION_ERROR");
  }
  return result.data;
}

export async function getExamConfigHandler(req: Request, res: Response): Promise<void> {
  const courseId = parseOrThrow(courseIdParamSchema, req.params.courseId);
  res.status(200).json(await getExamConfig(courseId, getAuthUser(req)));
}

export async function updateExamConfigHandler(req: Request, res: Response): Promise<void> {
  const courseId = parseOrThrow(courseIdParamSchema, req.params.courseId);
  const { weights } = parseOrThrow(updateExamConfigSchema, req.body);
  res.status(200).json(await updateExamConfig(courseId, weights, getAuthUser(req)));
}

export async function getGradeScaleHandler(_req: Request, res: Response): Promise<void> {
  res.status(200).json(await getGradeScale());
}

export async function updateGradeScaleHandler(req: Request, res: Response): Promise<void> {
  const input = parseOrThrow(updateGradeScaleSchema, req.body);
  res.status(200).json(await updateGradeScale(input));
}

export async function addGradeHandler(req: Request, res: Response): Promise<void> {
  const studentId = parseOrThrow(studentIdParamSchema, req.params.studentId);
  const input = parseOrThrow(addGradeSchema, req.body);
  res.status(201).json(await addGrade(studentId, input, getAuthUser(req)));
}

export async function getReportCardHandler(req: Request, res: Response): Promise<void> {
  const studentId = parseOrThrow(studentIdParamSchema, req.params.studentId);
  const query = parseOrThrow(reportCardQuerySchema, req.query);
  res.status(200).json(await getReportCard(studentId, query, getAuthUser(req)));
}
