import type { Request, Response } from "express";
import { z } from "zod";
import { HttpError } from "../../middleware/error";
import { getAuthUser } from "../../types/auth";
import {
  autoFillSchema,
  createScheduleSlotSchema,
  pinSlotSchema,
  setAvailabilitySchema,
  slotIdParamSchema,
  teacherIdParamSchema
} from "./scheduling.schema";
import {
  autoFillSchedule,
  createScheduleSlot,
  deleteScheduleSlot,
  getSchedule,
  getTeacherAvailability,
  pinScheduleSlot,
  publishSchedule,
  setTeacherAvailability
} from "./scheduling.service";

function parseOrThrow<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new HttpError(400, "Invalid request payload", "VALIDATION_ERROR");
  }
  return result.data;
}

export async function getScheduleHandler(req: Request, res: Response): Promise<void> {
  res.status(200).json(await getSchedule(getAuthUser(req)));
}

export async function autoFillHandler(req: Request, res: Response): Promise<void> {
  const input = parseOrThrow(autoFillSchema, req.body ?? {});
  res.status(200).json(await autoFillSchedule(getAuthUser(req), input));
}

export async function publishScheduleHandler(req: Request, res: Response): Promise<void> {
  res.status(200).json(await publishSchedule(getAuthUser(req)));
}

export async function createScheduleSlotHandler(req: Request, res: Response): Promise<void> {
  const input = parseOrThrow(createScheduleSlotSchema, req.body);
  res.status(201).json(await createScheduleSlot(getAuthUser(req), input));
}

export async function pinScheduleSlotHandler(req: Request, res: Response): Promise<void> {
  const slotId = parseOrThrow(slotIdParamSchema, req.params.slotId);
  const { isPinned } = parseOrThrow(pinSlotSchema, req.body);
  res.status(200).json(await pinScheduleSlot(getAuthUser(req), slotId, isPinned));
}

export async function deleteScheduleSlotHandler(req: Request, res: Response): Promise<void> {
  const slotId = parseOrThrow(slotIdParamSchema, req.params.slotId);
  res.status(200).json(await deleteScheduleSlot(getAuthUser(req), slotId));
}

export async function getMyAvailabilityHandler(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  res.status(200).json(await getTeacherAvailability(user, user.id));
}

export async function setMyAvailabilityHandler(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const input = parseOrThrow(setAvailabilitySchema, req.body);
  res.status(200).json(await setTeacherAvailability(user, user.id, input));
}

export async function getTeacherAvailabilityHandler(req: Request, res: Response): Promise<void> {
  const teacherId = parseOrThrow(teacherIdParamSchema, req.params.teacherId);
  res.status(200).json(await getTeacherAvailability(getAuthUser(req), teacherId));
}

export async function setTeacherAvailabilityHandler(req: Request, res: Response): Promise<void> {
  const teacherId = parseOrThrow(teacherIdParamSchema, req.params.teacherId);
  const input = parseOrThrow(setAvailabilitySchema, req.body);
  res.status(200).json(await setTeacherAvailability(getAuthUser(req), teacherId, input));
}
