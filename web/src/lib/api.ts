import type {
  AttendanceStatus,
  AuthToken,
  ClassDetail,
  ClassRoom,
  Course,
  Enrollment,
  ExamConfig,
  InstitutionPreset,
  PresetTemplate,
  ReportCard,
  StudentAttendance,
  User
} from '../types'

/** Dispatched on window after the organization (institution preset) is saved. */
export const PRESET_UPDATED_EVENT = 'ems:preset-updated'

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api'
const TOKEN_KEY = 'ems.token'
const USER_KEY = 'ems.user'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

interface Problem {
  title?: string
  status?: number
  code?: string
  detail?: string
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

export function getStoredUser(): User | null {
  const raw = localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as User
  } catch {
    return null
  }
}

export function storeUser(user: User): void {
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken()
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  })

  if (response.status === 204) {
    return undefined as T
  }

  const contentType = response.headers.get('content-type') ?? ''
  const payload = contentType.includes('json') ? await response.json().catch(() => null) : null

  if (!response.ok) {
    const problem = (payload ?? {}) as Problem
    throw new ApiError(
      response.status,
      problem.code ?? 'ERROR',
      problem.detail || problem.title || `Request failed (${response.status})`
    )
  }

  return payload as T
}

const get = <T>(path: string) => request<T>(path)
const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })
const put = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'PUT', body: JSON.stringify(body) })

export const api = {
  login: (username: string, password: string) =>
    post<AuthToken>('/auth/login', { username, password }),
  me: () => get<User>('/auth/me'),

  users: {
    list: (role?: string) => get<User[]>(`/users${role ? `?role=${encodeURIComponent(role)}` : ''}`),
    create: (payload: { username: string; password: string; fullName: string; role: string }) =>
      post<User>('/users', payload)
  },

  setup: {
    presets: () => get<PresetTemplate[]>('/setup/presets'),
    preset: () => get<InstitutionPreset>('/setup/preset'),
    savePreset: (payload: {
      institutionType: string
      academicTerm: string
      passingScore: number
      absenceThreshold: number | null
      organizationName?: string
      subtype?: string | null
      city?: string | null
      contactEmail?: string | null
      contactPhone?: string | null
    }) => put<InstitutionPreset>('/setup/preset', payload)
  },

  classes: {
    list: () => get<ClassRoom[]>('/classes'),
    create: (payload: { name: string; capacity: number }) => post<ClassRoom>('/classes', payload),
    get: (id: string) => get<ClassDetail>(`/classes/${id}`),
    courses: (id: string) => get<Course[]>(`/classes/${id}/courses`),
    createCourse: (id: string, payload: { name: string; code?: string }) =>
      post<Course>(`/classes/${id}/courses`, payload),
    assignTeacher: (id: string, payload: { courseId: string; teacherId: string }) =>
      post<unknown>(`/classes/${id}/teachers`, payload),
    enroll: (id: string, payload: { studentId: string }) =>
      post<Enrollment>(`/classes/${id}/enrollments`, payload)
  },

  courses: {
    examConfig: (courseId: string) => get<ExamConfig[]>(`/courses/${courseId}/exam-config`),
    saveExamConfig: (courseId: string, weights: Array<{ examType: string; weightPercentage: number }>) =>
      put<ExamConfig[]>(`/courses/${courseId}/exam-config`, { weights })
  },

  grades: {
    enter: (
      studentId: string,
      payload: { courseId: string; examType: string; score: number; isMakeUp?: boolean }
    ) => post<unknown>(`/students/${studentId}/grades`, payload)
  },

  reportCard: (studentId: string, final: boolean) =>
    get<ReportCard>(`/students/${studentId}/report-card?final=${final}`),

  attendance: {
    record: (
      classId: string,
      payload: { date: string; records: Array<{ studentId: string; status: AttendanceStatus }> }
    ) => post<unknown>(`/classes/${classId}/attendance`, payload),
    student: (studentId: string) => get<StudentAttendance>(`/students/${studentId}/attendance`)
  }
}
