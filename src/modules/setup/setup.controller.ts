import type { Request, Response } from "express";
import { HttpError } from "../../middleware/error";
import { updatePresetSchema } from "./setup.schema";
import { getActivePreset, getPresetTemplates, saveActivePreset } from "./setup.service";

export function listPresetTemplatesHandler(_req: Request, res: Response): void {
  res.status(200).json(getPresetTemplates());
}

export async function getPresetHandler(_req: Request, res: Response): Promise<void> {
  res.status(200).json(await getActivePreset());
}

export async function updatePresetHandler(req: Request, res: Response): Promise<void> {
  const result = updatePresetSchema.safeParse(req.body);
  if (!result.success) {
    throw new HttpError(400, "Invalid request payload", "VALIDATION_ERROR");
  }
  res.status(200).json(await saveActivePreset(result.data));
}
