import type { Role } from '../types'

export interface MenuItem {
  key: string
  label: string
  path: string
}

/** Role-based navigation; every entry maps to a working screen. */
export function menuFor(role: Role): MenuItem[] {
  if (role === 'MANAGER') {
    return [
      { key: 'dashboard', label: 'Dashboard', path: '/dashboard' },
      { key: 'classes', label: 'Classes & Capacity', path: '/dashboard/classes' },
      { key: 'users', label: 'Users & Assignments', path: '/dashboard/users' },
      { key: 'organization', label: 'Organization', path: '/dashboard/organization' },
      { key: 'timetable', label: 'Timetable', path: '/dashboard/timetable' },
      { key: 'mock', label: 'Mock Exams', path: '/dashboard/mock-exams' },
      { key: 'grading', label: 'Grades & Report Analysis', path: '/dashboard/grading' },
      { key: 'council', label: 'Attendance & Council', path: '/dashboard/council' },
      { key: 'reports', label: 'Report / Transcript Center', path: '/dashboard/reports' }
    ]
  }

  if (role === 'TEACHER') {
    return [
      { key: 'my-classes', label: 'My Classes', path: '/dashboard/my-classes' },
      { key: 'timetable', label: 'Timetable', path: '/dashboard/timetable' },
      { key: 'availability', label: 'Availability', path: '/dashboard/availability' },
      { key: 'grades', label: 'Grades & Report Analysis', path: '/dashboard/grades' },
      { key: 'mock', label: 'Mock Exam Results', path: '/dashboard/mock-results' }
    ]
  }

  return [
    { key: 'report', label: 'Report Card', path: '/dashboard/report-card' },
    { key: 'weights', label: 'Grade Weights', path: '/dashboard/weights' },
    { key: 'attendance', label: 'Attendance', path: '/dashboard/attendance' },
    { key: 'timetable', label: 'Timetable', path: '/dashboard/timetable' },
    { key: 'mock', label: 'Mock Exams', path: '/dashboard/mock-exams' }
  ]
}

export function homeFor(role: Role): string {
  if (role === 'MANAGER') return '/dashboard'
  if (role === 'TEACHER') return '/dashboard/my-classes'
  return '/dashboard/report-card'
}
