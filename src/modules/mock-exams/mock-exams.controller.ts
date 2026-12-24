import type { Request, Response } from "express";
import { z } from "zod";
import { HttpError } from "../../middleware/error";
import { getAuthUser } from "../../types/auth";
import {
  createSessionSchema,
  saveResultsSchema,
  sessionListQuerySchema,
  templateSchema,
  uuidParamSchema
} from "./mock-exams.schema";
import * as service from "./mock-exams.service";

function parseOrThrow<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path.length ? `${issue.path.join(".")}: ` : "";
    throw new HttpError(400, `${where}${issue?.message ?? "Invalid request payload"}`, "VALIDATION_ERROR");
  }
  return result.data;
}

export async function getPolicyHandler(_req: Request, res: Response): Promise<void> {
  res.status(200).json(await service.getMockExamPolicy());
}

export async function listTemplatesHandler(_req: Request, res: Response): Promise<void> {
  res.status(200).json(await service.listTemplates());
}

export async function getTemplateHandler(req: Request, res: Response): Promise<void> {
  const templateId = parseOrThrow(uuidParamSchema, req.params.templateId);
  res.status(200).json(await service.getTemplate(templateId));
}

export async function createTemplateHandler(req: Request, res: Response): Promise<void> {
  const input = parseOrThrow(templateSchema, req.body);
  res.status(201).json(await service.createTemplate(input, getAuthUser(req)));
}

export async function updateTemplateHandler(req: Request, res: Response): Promise<void> {
  const templateId = parseOrThrow(uuidParamSchema, req.params.templateId);
  const input = parseOrThrow(templateSchema, req.body);
  res.status(200).json(await service.updateTemplate(templateId, input));
}

export async function deleteTemplateHandler(req: Request, res: Response): Promise<void> {
  const templateId = parseOrThrow(uuidParamSchema, req.params.templateId);
  await service.deleteTemplate(templateId);
  res.status(204).end();
}

export async function listSessionsHandler(req: Request, res: Response): Promise<void> {
  const query = parseOrThrow(sessionListQuerySchema, req.query);
  res.status(200).json(await service.listSessions(query, getAuthUser(req)));
}

export async function createSessionHandler(req: Request, res: Response): Promise<void> {
  const input = parseOrThrow(createSessionSchema, req.body);
  res.status(201).json(await service.createSession(input, getAuthUser(req)));
}

export async function getSessionHandler(req: Request, res: Response): Promise<void> {
  const sessionId = parseOrThrow(uuidParamSchema, req.params.sessionId);
  res.status(200).json(await service.getSession(sessionId, getAuthUser(req)));
}

export async function deleteSessionHandler(req: Request, res: Response): Promise<void> {
  const sessionId = parseOrThrow(uuidParamSchema, req.params.sessionId);
  await service.deleteSession(sessionId);
  res.status(204).end();
}

export async function saveResultsHandler(req: Request, res: Response): Promise<void> {
  const sessionId = parseOrThrow(uuidParamSchema, req.params.sessionId);
  const input = parseOrThrow(saveResultsSchema, req.body);
  res.status(200).json(await service.saveResults(sessionId, input, getAuthUser(req)));
}

export async function getStudentResultsHandler(req: Request, res: Response): Promise<void> {
  const studentId = parseOrThrow(uuidParamSchema, req.params.studentId);
  res.status(200).json(await service.getStudentResults(studentId, getAuthUser(req)));
}
