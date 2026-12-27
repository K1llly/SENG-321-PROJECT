import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/error";
import { PRESET_TEMPLATES, isValidSubtype, listPresetTemplates } from "./setup.presets";
import type { UpdatePresetInput } from "./setup.schema";

interface StoredPreset {
  id: string;
  institutionType: keyof typeof PRESET_TEMPLATES;
  academicTerm: string;
  passingScore: number;
  letterGrades: unknown;
  absenceThreshold: number | null;
  organizationName: string | null;
  subtype: string | null;
  city: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  updatedAt: Date;
}

// The stored preset plus what the chosen institution type implies (grading system, report name,
// suggested exam weights, grade levels) so the UI can adapt its menus and forms.
function withTemplate(preset: StoredPreset) {
  const template = PRESET_TEMPLATES[preset.institutionType];
  const subtype = template.subtypes.find((option) => option.value === preset.subtype);
  return {
    id: preset.id,
    organizationName: preset.organizationName,
    institutionType: preset.institutionType,
    institutionLabel: template.label,
    subtype: subtype ? subtype.value : null,
    subtypeLabel: subtype ? subtype.label : null,
    city: preset.city,
    contactEmail: preset.contactEmail,
    contactPhone: preset.contactPhone,
    academicTerm: preset.academicTerm,
    passingScore: preset.passingScore,
    absenceThreshold: preset.absenceThreshold,
    updatedAt: preset.updatedAt,
    gradingSystem: template.gradingSystem,
    gradeScale: template.gradeScale,
    absenceUnit: template.absenceUnit,
    absenceRule: template.absenceRule,
    reportName: template.reportName,
    termStructure: template.termStructure,
    gradeLevels: template.gradeLevels,
    letterGrades: Array.isArray(preset.letterGrades)
      ? preset.letterGrades
      : template.letterGrades,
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

// Left out → keep the saved value (null when creating); null or "" → clear it.
function keepOrSet<T>(value: T | undefined, saved: T | null | undefined): T | null {
  return value === undefined ? (saved ?? null) : value;
}

export async function saveActivePreset(input: UpdatePresetInput) {
  const template = PRESET_TEMPLATES[input.institutionType];
  const existing = await findActivePreset();

  if (input.subtype && !isValidSubtype(input.institutionType, input.subtype)) {
    throw new HttpError(400, "The subtype does not belong to the institution type", "INVALID_SUBTYPE");
  }

  // A saved subtype that no longer fits a new institution type is dropped.
  let subtype = keepOrSet(input.subtype, existing?.subtype);
  if (subtype && !isValidSubtype(input.institutionType, subtype)) {
    subtype = null;
  }

  const institutionTypeChanged =
    existing !== null && existing.institutionType !== input.institutionType;

  const data = {
    institutionType: input.institutionType,
    academicTerm: input.academicTerm,
    passingScore: input.passingScore ?? template.passingScore,
    absenceThreshold:
      input.absenceThreshold === undefined ? template.absenceThreshold : input.absenceThreshold,
    ...(institutionTypeChanged ? { letterGrades: Prisma.DbNull } : {}),
    organizationName: keepOrSet(input.organizationName, existing?.organizationName),
    subtype,
    city: keepOrSet(input.city, existing?.city),
    contactEmail: keepOrSet(input.contactEmail, existing?.contactEmail),
    contactPhone: keepOrSet(input.contactPhone, existing?.contactPhone)
  };

  const saved = existing
    ? await prisma.institutionPreset.update({ where: { id: existing.id }, data })
    : await prisma.institutionPreset.create({ data });
  return withTemplate(saved);
}
