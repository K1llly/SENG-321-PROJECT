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

export interface PresetSubtype {
  value: string;
  label: string;
}

export interface LetterGrade {
  letter: string;
  minScore: number;
  coefficient: number;
}

export interface PresetTemplate {
  institutionType: InstitutionTypeValue;
  label: string;
  description: string;
  gradingSystem: GradingSystem;
  gradeScale: string;
  passingScore: number;
  absenceThreshold: number | null;
  absenceUnit: "DAYS" | "WEEKS" | null;
  absenceRule: string;
  reportName: string;
  termStructure: string;
  defaultAcademicTerm: string;
  gradeLevels: string[];
  subtypes: PresetSubtype[];
  letterGrades: LetterGrade[];
  suggestedExamWeights: ExamWeightSuggestion[];
}

// MEB: two written exams and one performance grade per term.
const MEB_SCHOOL_WEIGHTS: ExamWeightSuggestion[] = [
  { examType: "WRITTEN_1", weightPercentage: 35 },
  { examType: "WRITTEN_2", weightPercentage: 35 },
  { examType: "PERFORMANCE", weightPercentage: 30 }
];

// MEB high-school attendance rule (Ortaöğretim Kurumları Yönetmeliği): more than 10 days unexcused or
// 30 days in total fails the year. The absence counter tracks the unexcused days.
const MEB_HIGH_SCHOOL_ABSENCE_RULE =
  "More than 10 days of unexcused absence (or 30 days in total) fails the school year.";

// Primary and middle schools follow the basic-education rules; the counter warns at the limit.
const MEB_BASIC_EDUCATION_ABSENCE_RULE =
  "The absence counter warns once unexcused absence passes the limit; MEB basic-education rules decide year repetition.";

// The 4.00 scale most Turkish universities use (YÖK); DD passes conditionally.
const UNIVERSITY_LETTER_GRADES: LetterGrade[] = [
  { letter: "AA", minScore: 90, coefficient: 4.0 },
  { letter: "BA", minScore: 85, coefficient: 3.5 },
  { letter: "BB", minScore: 80, coefficient: 3.0 },
  { letter: "CB", minScore: 75, coefficient: 2.5 },
  { letter: "CC", minScore: 70, coefficient: 2.0 },
  { letter: "DC", minScore: 65, coefficient: 1.5 },
  { letter: "DD", minScore: 60, coefficient: 1.0 },
  { letter: "FD", minScore: 50, coefficient: 0.5 },
  { letter: "FF", minScore: 0, coefficient: 0.0 }
];

const SCHOOL_TERMS = "Two terms per school year (1st and 2nd term)";

export const PRESET_TEMPLATES: Record<InstitutionTypeValue, PresetTemplate> = {
  PRIMARY_SCHOOL: {
    institutionType: "PRIMARY_SCHOOL",
    label: "Primary school (İlkokul)",
    description: "MEB primary school, grades 1–4. Report card (karne) at the end of each term.",
    gradingSystem: "MEB",
    gradeScale: "0-100",
    passingScore: 50,
    absenceThreshold: 10,
    absenceUnit: "DAYS",
    absenceRule: MEB_BASIC_EDUCATION_ABSENCE_RULE,
    reportName: "Karne",
    termStructure: SCHOOL_TERMS,
    defaultAcademicTerm: "2026-2027 1st term",
    gradeLevels: ["1", "2", "3", "4"],
    subtypes: [
      { value: "PUBLIC", label: "Public primary school (Devlet ilkokulu)" },
      { value: "PRIVATE", label: "Private primary school (Özel ilkokul)" }
    ],
    letterGrades: [],
    suggestedExamWeights: MEB_SCHOOL_WEIGHTS
  },
  MIDDLE_SCHOOL: {
    institutionType: "MIDDLE_SCHOOL",
    label: "Middle school (Ortaokul)",
    description: "MEB middle school, grades 5–8. Two written exams and a performance grade per term.",
    gradingSystem: "MEB",
    gradeScale: "0-100",
    passingScore: 50,
    absenceThreshold: 10,
    absenceUnit: "DAYS",
    absenceRule: MEB_BASIC_EDUCATION_ABSENCE_RULE,
    reportName: "Karne",
    termStructure: SCHOOL_TERMS,
    defaultAcademicTerm: "2026-2027 1st term",
    gradeLevels: ["5", "6", "7", "8"],
    subtypes: [
      { value: "PUBLIC", label: "Public middle school (Devlet ortaokulu)" },
      { value: "IMAM_HATIP", label: "İmam Hatip middle school (İmam Hatip ortaokulu)" },
      { value: "PRIVATE", label: "Private middle school (Özel ortaokul)" }
    ],
    letterGrades: [],
    suggestedExamWeights: MEB_SCHOOL_WEIGHTS
  },
  HIGH_SCHOOL: {
    institutionType: "HIGH_SCHOOL",
    label: "High school (Lise)",
    description:
      "MEB high school, grades 9–12 (with an optional prep year). Passing a course needs a year-end average of 50.",
    gradingSystem: "MEB",
    gradeScale: "0-100",
    passingScore: 50,
    absenceThreshold: 10,
    absenceUnit: "DAYS",
    absenceRule: MEB_HIGH_SCHOOL_ABSENCE_RULE,
    reportName: "Karne",
    termStructure: SCHOOL_TERMS,
    defaultAcademicTerm: "2026-2027 1st term",
    gradeLevels: ["Prep", "9", "10", "11", "12"],
    subtypes: [
      { value: "ANATOLIAN", label: "Anatolian high school (Anadolu Lisesi)" },
      { value: "SCIENCE", label: "Science high school (Fen Lisesi)" },
      { value: "SOCIAL_SCIENCES", label: "Social sciences high school (Sosyal Bilimler Lisesi)" },
      {
        value: "VOCATIONAL_TECHNICAL",
        label: "Vocational and technical high school (Mesleki ve Teknik Anadolu Lisesi)"
      },
      { value: "IMAM_HATIP", label: "Anatolian İmam Hatip high school (Anadolu İmam Hatip Lisesi)" },
      { value: "FINE_ARTS", label: "Fine arts high school (Güzel Sanatlar Lisesi)" },
      { value: "SPORTS", label: "Sports high school (Spor Lisesi)" },
      { value: "PRIVATE", label: "Private high school (Özel lise)" }
    ],
    letterGrades: [],
    suggestedExamWeights: MEB_SCHOOL_WEIGHTS
  },
  UNIVERSITY: {
    institutionType: "UNIVERSITY",
    label: "University (Üniversite)",
    description:
      "Associate, bachelor's and graduate programmes on the 4.00 letter-grade scale, with a transcript per term.",
    gradingSystem: "UNIVERSITY",
    gradeScale: "0-100 (letter grades AA-FF, 4.00 scale)",
    passingScore: 60,
    absenceThreshold: 4,
    absenceUnit: "WEEKS",
    absenceRule:
      "Students who miss more than 30% of a course's class hours (about 4 of 14 weeks) fail the course (FZ).",
    reportName: "Transcript",
    termStructure: "Fall and spring semesters of 14 weeks, plus an optional summer school",
    defaultAcademicTerm: "2026-2027 Fall",
    gradeLevels: ["Prep", "1", "2", "3", "4"],
    subtypes: [
      { value: "STATE", label: "State university (Devlet üniversitesi)" },
      { value: "FOUNDATION", label: "Foundation university (Vakıf üniversitesi)" },
      { value: "VOCATIONAL_SCHOOL", label: "Vocational school, associate degree (Meslek Yüksekokulu)" }
    ],
    letterGrades: UNIVERSITY_LETTER_GRADES,
    suggestedExamWeights: [
      { examType: "MIDTERM", weightPercentage: 40 },
      { examType: "FINAL", weightPercentage: 60 }
    ]
  },
  COURSES: {
    institutionType: "COURSES",
    label: "Private course / training centre",
    description: "Exam preparation, language or skills courses. Flexible terms and no absence limit by default.",
    gradingSystem: "COURSE",
    gradeScale: "0-100",
    passingScore: 50,
    absenceThreshold: null,
    absenceUnit: null,
    absenceRule: "No absence limit unless the institution sets one.",
    reportName: "Progress report",
    termStructure: "Flexible terms or modules set by the institution",
    defaultAcademicTerm: "2026-2027 Fall",
    gradeLevels: [],
    subtypes: [
      { value: "EXAM_PREP", label: "Exam preparation course (Etüt / sınav hazırlık)" },
      { value: "LANGUAGE", label: "Language school (Dil kursu)" },
      { value: "TRAINING_CENTRE", label: "Vocational or skills training centre" }
    ],
    letterGrades: [],
    suggestedExamWeights: [
      { examType: "MIDTERM", weightPercentage: 50 },
      { examType: "FINAL", weightPercentage: 50 }
    ]
  }
};

export function listPresetTemplates(): PresetTemplate[] {
  return Object.values(PRESET_TEMPLATES);
}

export function isValidSubtype(type: InstitutionTypeValue, subtype: string): boolean {
  return PRESET_TEMPLATES[type].subtypes.some((option) => option.value === subtype);
}
