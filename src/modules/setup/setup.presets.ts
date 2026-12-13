// US-06 setup wizard: built-in presets per institution type.
// Choosing an institution type applies these defaults; the manager can still override
// the passing score and absence limit in the wizard.

export type InstitutionTypeValue =
  | "COURSES"
  | "PRIMARY_SCHOOL"
  | "MIDDLE_SCHOOL"
  | "HIGH_SCHOOL"
  | "UNIVERSITY";

export type GradingSystem = "MEB" | "UNIVERSITY" | "COURSE";

export interface ExamWeightSuggestion {
  examType: "MIDTERM" | "FINAL" | "PERFORMANCE" | "WRITTEN_1" | "WRITTEN_2" | "LAB";
  weightPercentage: number;
}

export interface PresetTemplate {
  institutionType: InstitutionTypeValue;
  label: string;
  gradingSystem: GradingSystem;
  gradeScale: string;
  passingScore: number;
  absenceThreshold: number | null;
  absenceUnit: "DAYS" | "WEEKS" | null;
  reportName: string;
  suggestedExamWeights: ExamWeightSuggestion[];
}

const MEB_SCHOOL_WEIGHTS: ExamWeightSuggestion[] = [
  { examType: "WRITTEN_1", weightPercentage: 35 },
  { examType: "WRITTEN_2", weightPercentage: 35 },
  { examType: "PERFORMANCE", weightPercentage: 30 }
];

export const PRESET_TEMPLATES: Record<InstitutionTypeValue, PresetTemplate> = {
  PRIMARY_SCHOOL: {
    institutionType: "PRIMARY_SCHOOL",
    label: "Primary school (MEB)",
    gradingSystem: "MEB",
    gradeScale: "0-100",
    passingScore: 50,
    absenceThreshold: 10,
    absenceUnit: "DAYS",
    reportName: "Karne",
    suggestedExamWeights: MEB_SCHOOL_WEIGHTS
  },
  MIDDLE_SCHOOL: {
    institutionType: "MIDDLE_SCHOOL",
    label: "Middle school (MEB)",
    gradingSystem: "MEB",
    gradeScale: "0-100",
    passingScore: 50,
    absenceThreshold: 10,
    absenceUnit: "DAYS",
    reportName: "Karne",
    suggestedExamWeights: MEB_SCHOOL_WEIGHTS
  },
  HIGH_SCHOOL: {
    institutionType: "HIGH_SCHOOL",
    label: "High school (MEB)",
    gradingSystem: "MEB",
    gradeScale: "0-100",
    passingScore: 50,
    absenceThreshold: 10,
    absenceUnit: "DAYS",
    reportName: "Karne",
    suggestedExamWeights: MEB_SCHOOL_WEIGHTS
  },
  UNIVERSITY: {
    institutionType: "UNIVERSITY",
    label: "University",
    gradingSystem: "UNIVERSITY",
    gradeScale: "0-100 (letter grades AA-FF)",
    passingScore: 60,
    absenceThreshold: 4,
    absenceUnit: "WEEKS",
    reportName: "Transcript",
    suggestedExamWeights: [
      { examType: "MIDTERM", weightPercentage: 40 },
      { examType: "FINAL", weightPercentage: 60 }
    ]
  },
  COURSES: {
    institutionType: "COURSES",
    label: "Private course / training centre",
    gradingSystem: "COURSE",
    gradeScale: "0-100",
    passingScore: 50,
    absenceThreshold: null,
    absenceUnit: null,
    reportName: "Progress report",
    suggestedExamWeights: [
      { examType: "MIDTERM", weightPercentage: 50 },
      { examType: "FINAL", weightPercentage: 50 }
    ]
  }
};

export function listPresetTemplates(): PresetTemplate[] {
  return Object.values(PRESET_TEMPLATES);
}
