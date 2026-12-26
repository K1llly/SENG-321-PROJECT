import type { Request, Response } from "express";
import { z } from "zod";
import { HttpError } from "../../middleware/error";
import {
  councilCaseIdParamSchema,
  createCouncilCaseSchema,
  resolveCouncilCaseSchema
} from "./council.schema";
import { createCouncilCase, listCouncilCases, resolveCouncilCase } from "./council.service";

function parseOrThrow<S extends z.ZodType>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new HttpError(400, "Invalid request payload", "VALIDATION_ERROR");
  }
  return result.data;
}

export async function listCouncilCasesHandler(_req: Request, res: Response): Promise<void> {
  res.status(200).json(await listCouncilCases());
}

export async function createCouncilCaseHandler(req: Request, res: Response): Promise<void> {
  const input = parseOrThrow(createCouncilCaseSchema, req.body);
  res.status(201).json(await createCouncilCase(input));
}

export async function resolveCouncilCaseHandler(req: Request, res: Response): Promise<void> {
  const caseId = parseOrThrow(councilCaseIdParamSchema, req.params.caseId);
  const { decision } = parseOrThrow(resolveCouncilCaseSchema, req.body);
  res.status(200).json(await resolveCouncilCase(caseId, decision));
}
