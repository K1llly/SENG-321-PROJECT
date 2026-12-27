export type Role = 'MANAGER' | 'TEACHER' | 'STUDENT'

export type ExamType = string

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED'

export type ReportStatus = 'PROVISIONAL' | 'PASSED' | 'FAILED'

export interface User {
  id: string
  username: string
  fullName: string
  role: Role
  isActive: boolean
}

export interface AuthToken {
  token: string
  tokenType: string
  expiresIn: number
  role: Role
}

export interface ClassRoom {
  id: string
  name: string
  capacity: number
  enrolled: number
  remainingCapacity: number
  presetId?: string
  createdAt: string
}

export interface CourseTeacher {
  courseId: string
  teacherId: string
  assignedAt: string
}

export interface Course {
  id: string
  classroomId: string
  name: string
  code?: string
  teachers?: CourseTeacher[]
}

export interface Enrollment {
  id: string
  studentId: string
  classroomId: string
  enrolledAt: string
  student?: { id: string; fullName: string; username: string }
}

export interface ClassDetail extends ClassRoom {
  courses: Course[]
  enrollments: Enrollment[]
}

export interface ExamConfig {
  id?: string
  examType: ExamType
  weightPercentage: number
}

export interface CourseReport {
  courseId: string
  courseName: string
  weightedAverage?: number
  letterGrade?: string
  totalWeight: number
  status: ReportStatus
}

export interface ReportCard {
  studentId: string
  status: ReportStatus
  finalAverage?: number
  finalLetterGrade?: string
  generatedAt: string
  courses: CourseReport[]
}

export interface GradeScale {
  passingScore: number
  letterGrades: LetterGrade[]
}

export interface AttendanceRecord {
  id: string
  studentId: string
  classroomId: string
  date: string
  status: AttendanceStatus
}

export interface StudentAttendance {
  studentId: string
  records: AttendanceRecord[]
  totalAbsent: number
  totalExcused: number
  totalLate: number
  totalPresent: number
  absenceThreshold: number | null
  overAbsenceLimit: boolean
}

export interface ExamWeightSuggestion {
  examType: ExamType
  weightPercentage: number
}

export interface PresetSubtype {
  value: string
  label: string
}

export interface LetterGrade {
  letter: string
  minScore: number
  coefficient: number
}

export interface PresetTemplate {
  institutionType: string
  label: string
  description?: string
  gradingSystem: string
  gradeScale: string
  passingScore: number
  absenceThreshold: number | null
  absenceUnit: string | null
  absenceRule?: string
  reportName: string
  termStructure?: string
  defaultAcademicTerm?: string
  gradeLevels?: string[]
  subtypes?: PresetSubtype[]
  letterGrades?: LetterGrade[]
  suggestedExamWeights: ExamWeightSuggestion[]
}

export interface InstitutionPreset {
  id: string
  organizationName?: string | null
  institutionType: string
  institutionLabel?: string
  subtype?: string | null
  subtypeLabel?: string | null
  city?: string | null
  contactEmail?: string | null
  contactPhone?: string | null
  academicTerm: string
  passingScore: number
  absenceThreshold: number | null
  gradingSystem?: string
  gradeScale?: string
  absenceUnit?: string | null
  absenceRule?: string
  reportName?: string
  termStructure?: string
  gradeLevels?: string[]
  letterGrades?: LetterGrade[]
  suggestedExamWeights?: ExamWeightSuggestion[]
}

export type DayOfWeek = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY'

export type AvailabilityStatus = 'AVAILABLE' | 'PREFER_NOT' | 'UNAVAILABLE'

export type ScheduleStatus = 'DRAFT' | 'PUBLISHED'

export interface TeacherAvailabilitySlot {
  id?: string
  teacherId?: string
  dayOfWeek: DayOfWeek
  startTime: string
  endTime: string
  status: AvailabilityStatus
}

export interface TeacherAvailability {
  teacherId: string
  fullName: string
  slots: TeacherAvailabilitySlot[]
}

export interface ScheduleTeacher {
  id: string
  fullName: string
}

export interface ScheduleSlot {
  id: string
  classroomId: string
  classroomName: string
  courseId: string | null
  courseName: string | null
  teachers: ScheduleTeacher[]
  dayOfWeek: DayOfWeek
  startTime: string
  endTime: string
  isPinned: boolean
  isManualOverride: boolean
}

export interface ScheduleResponse {
  planId: string
  planName: string
  status: ScheduleStatus
  publishedAt: string | null
  slots: ScheduleSlot[]
}

export interface AutoFillCourseConfig {
  courseId: string
  weeklyHours?: number
  blocks?: number[]
}

export interface AutoFillPlaced {
  classroomId: string
  courseId: string
  teacherIds: string[]
  dayOfWeek: DayOfWeek
  period: number
  startTime: string
  endTime: string
}

export type UnplacedReason =
  | 'INSUFFICIENT_TEACHER_AVAILABILITY'
  | 'NO_CONTIGUOUS_FREE_SLOT'
  | 'INVALID_BLOCK'

export interface AutoFillUnplaced {
  blockId: string
  label: string
  classroomId: string
  courseId: string
  hours: number
  reason: UnplacedReason
}

export interface AutoFillResult {
  planId: string
  planName: string
  placedCount: number
  placed: AutoFillPlaced[]
  unplaced: AutoFillUnplaced[]
}

export type MockExamPenaltyRatio = 0 | 3 | 4

export interface MockExamPolicy {
  institutionType: string | null
  affectsFinalGradeAllowed: boolean
  reason: string | null
}

export interface MockExamTemplateSection {
  id: string
  subject: string
  questionCount: number
  position?: number
}

export interface MockExamTemplate {
  id: string
  name: string
  description: string | null
  wrongPenaltyRatio: number
  totalQuestions: number
  sections: MockExamTemplateSection[]
  sessionCount: number
  inUse: boolean
  createdAt: string
  updatedAt: string
}

export interface MockExamTemplateInput {
  name: string
  description?: string
  wrongPenaltyRatio: MockExamPenaltyRatio
  sections: Array<{ subject: string; questionCount: number }>
}

export interface MockExamTemplateRef {
  id: string
  name: string
  wrongPenaltyRatio: number
  totalQuestions: number
}

export interface MockExamClassroom {
  id: string
  name: string
}

export interface MockExamSessionSummary {
  id: string
  title: string
  examDate: string
  affectsFinalGrade: boolean
  classroom: MockExamClassroom
  template: MockExamTemplateRef
  participantCount: number | null
  createdAt: string
}

export interface MockExamSectionResult {
  sectionId: string
  subject: string
  questionCount: number
  correct: number | null
  wrong: number | null
  blank: number | null
  net: number | null
}

export interface MockExamStudentResultRow {
  studentId: string
  fullName: string
  username: string
  hasResults: boolean
  complete: boolean
  sections: MockExamSectionResult[]
  totalCorrect: number
  totalWrong: number
  totalBlank: number
  totalNet: number
}

export interface MockExamSessionSection {
  id: string
  subject: string
  questionCount: number
  position: number
  averageNet: number | null
}

export interface MockExamSessionDetail extends MockExamSessionSummary {
  sections: MockExamSessionSection[]
  averageNet: number | null
  students: MockExamStudentResultRow[]
}

export interface MockExamHistorySection {
  sectionId: string
  subject: string
  questionCount: number
  correct: number
  wrong: number
  blank: number
  net: number
}

export interface MockExamHistorySession {
  id: string
  title: string
  examDate: string
  affectsFinalGrade: boolean
  classroom: MockExamClassroom
  template: MockExamTemplateRef
  sections: MockExamHistorySection[]
  totalCorrect: number
  totalWrong: number
  totalBlank: number
  totalNet: number
}

export interface StudentMockExamResults {
  studentId: string
  sessions: MockExamHistorySession[]
}

export interface SaveMockExamResultsInput {
  results: Array<{
    studentId: string
    sections: Array<{ sectionId: string; correct: number; wrong: number }>
  }>
}

export type AttendanceRiskStatus = 'OK' | 'WARNING' | 'FAILED'

export interface AttendanceOverviewRow {
  studentId: string
  fullName: string
  username: string
  className: string | null
  unexcused: number
  excused: number
  late: number
  total: number
  status: AttendanceRiskStatus
}

export interface AttendanceOverview {
  limits: { unexcusedLimit: number | null; totalLimit: number | null }
  summary: { failed: number; warning: number; ok: number }
  rows: AttendanceOverviewRow[]
}

export type CouncilCaseStatus = 'OPEN' | 'RESOLVED'

export interface CouncilCase {
  id: string
  studentId: string
  fullName: string
  username: string
  className: string | null
  reason: string
  status: CouncilCaseStatus
  decision: string | null
  createdAt: string
  updatedAt: string
}
