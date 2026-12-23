export type Role = 'MANAGER' | 'TEACHER' | 'STUDENT'

export type ExamType = 'MIDTERM' | 'FINAL' | 'PERFORMANCE' | 'WRITTEN_1' | 'WRITTEN_2' | 'LAB' | 'MAKEUP'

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
  totalWeight: number
  status: ReportStatus
}

export interface ReportCard {
  studentId: string
  status: ReportStatus
  finalAverage?: number
  generatedAt: string
  courses: CourseReport[]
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
