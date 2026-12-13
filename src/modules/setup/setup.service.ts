import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/error";
import { PRESET_TEMPLATES, listPresetTemplates } from "./setup.presets";
import type { UpdatePresetInput } from "./setup.schema";

interface StoredPreset {
  id: string;
  institutionType: keyof typeof PRESET_TEMPLATES;
  academicTerm: string;
  passingScore: number;
  absenceThreshold: number | null;
  updatedAt: Date;
}

// The stored preset plus what the chosen institution type implies (grading system, report name,
// suggested exam weights) so the UI can adapt its menus and forms.
function withTemplate(preset: StoredPreset) {
  const template = PRESET_TEMPLATES[preset.institutionType];
  return {
    id: preset.id,
    institutionType: preset.institutionType,
    academicTerm: preset.academicTerm,
    passingScore: preset.passingScore,
    absenceThreshold: preset.absenceThreshold,
    updatedAt: preset.updatedAt,
    gradingSystem: template.gradingSystem,
    gradeScale: template.gradeScale,
    absenceUnit: template.absenceUnit,
    reportName: template.reportName,
    suggestedExamWeights: template.suggestedExamWeights
  };
}

// The active preset is the most recently updated one (the grading module reads it the same way).
async function findActivePreset(): Promise<StoredPreset | null> {
  return prisma.institutionPreset.findFirst({ orderBy: { updatedAt: "desc" } });
}

export function getPresetTemplates() {
  return listPresetTemplates();
}

export async function getActivePreset() {
  const preset = await findActivePreset();
  if (!preset) {
    throw new HttpError(404, "The institution has not been set up yet", "PRESET_NOT_FOUND");
  }
  return withTemplate(preset);
}

export async function saveActivePreset(input: UpdatePresetInput) {
  const template = PRESET_TEMPLATES[input.institutionType];
  const data = {
    institutionType: input.institutionType,
    academicTerm: input.academicTerm,
    passingScore: input.passingScore ?? template.passingScore,
    absenceThreshold:
      input.absenceThreshold === undefined ? template.absenceThreshold : input.absenceThreshold
  };

  const existing = await findActivePreset();
  const saved = existing
    ? await prisma.institutionPreset.update({ where: { id: existing.id }, data })
    : await prisma.institutionPreset.create({ data });
  return withTemplate(saved);
}
