export type Role = "MANAGER" | "TEACHER" | "STUDENT" | "PARENT";

export interface User {
  id: string;
  username: string;
  fullName: string;
  role: Role;
  isActive: boolean;
}

export interface ClassRoom {
  id: string;
  name: string;
  capacity: number;
  enrolled: number;
  remainingCapacity?: number;
}

export interface CourseTeacher {
  courseId: string;
  teacherId: string;
}

export interface Course {
  id: string;
  classroomId: string;
  name: string;
  code?: string | null;
  teachers: CourseTeacher[];
}

export interface StudentProfile {
  id: string;
  username: string;
  fullName: string;
  role: Role;
}

export interface Enrollment {
  id: string;
  studentId: string;
  classroomId: string;
  student?: StudentProfile;
}

export interface ClassDetail extends ClassRoom {
  courses: Course[];
  enrollments: Enrollment[];
}

export type ExamType = "MIDTERM" | "FINAL" | "MAKEUP" | "PERFORMANCE" | "WRITTEN_1" | "WRITTEN_2" | "LAB";

export interface ExamConfig {
  examType: ExamType;
  weightPercentage: number;
}

export type ReportStatus = "PROVISIONAL" | "PASSED" | "FAILED";

export interface CourseReportCard {
  courseId: string;
  courseName: string;
  weightedAverage?: number | null;
  totalWeight?: number | null;
  status: ReportStatus;
}

export interface ReportCard {
  studentId: string;
  status: ReportStatus;
  finalAverage?: number | null;
  generatedAt: string;
  courses: CourseReportCard[];
}

export type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";

export interface AttendanceRecord {
  id: string;
  studentId: string;
  classroomId: string;
  date: string;
  status: AttendanceStatus;
}

export interface StudentAttendance {
  studentId: string;
  records: AttendanceRecord[];
  totalAbsent: number;
  totalExcused: number;
  totalLate: number;
  totalPresent: number;
  absenceThreshold?: number | null;
  overAbsenceLimit: boolean;
}

export type InstitutionType =
  | "COURSES"
  | "PRIMARY_SCHOOL"
  | "MIDDLE_SCHOOL"
  | "HIGH_SCHOOL"
  | "UNIVERSITY";

export interface InstitutionPreset {
  id: string;
  institutionType: InstitutionType;
  academicTerm: string;
  passingScore: number;
  absenceThreshold?: number | null;
  gradingSystem?: string;
  reportName?: string;
  suggestedExamWeights?: ExamConfig[];
}

export interface PresetTemplate {
  institutionType: InstitutionType;
  label?: string;
  passingScore: number;
  absenceThreshold?: number | null;
  gradingSystem?: string;
  reportName?: string;
  suggestedExamWeights?: ExamConfig[];
}
