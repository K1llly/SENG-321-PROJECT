import type { Role } from '../types'

export interface MenuItem {
  key: string
  label: string
  path: string
  disabled?: boolean
}

/**
 * Role-based menu. Items whose backend endpoint is not in the Sprint 3 API are
 * shown greyed out (like the Figma prototype placeholders) and are not clickable.
 */
export function menuFor(role: Role): MenuItem[] {
  if (role === 'MANAGER') {
    return [
      { key: 'dashboard', label: 'Dashboard', path: '/dashboard' },
      { key: 'classes', label: 'Classes & Capacity', path: '/dashboard/classes' },
      { key: 'users', label: 'Users & Assignments', path: '/dashboard/users' },
      { key: 'organization', label: 'Organization', path: '/dashboard/organization' },
      { key: 'timetable', label: 'Timetable', path: '/dashboard/timetable', disabled: true },
      { key: 'grading', label: 'Grades & Report Analysis', path: '/dashboard/grading', disabled: true },
      { key: 'weights', label: 'Grade Weights', path: '/dashboard/weights', disabled: true },
      { key: 'mock', label: 'Mock Exams', path: '/dashboard/mock-exams', disabled: true },
      { key: 'council', label: 'Attendance & Council', path: '/dashboard/council', disabled: true },
      { key: 'reports', label: 'Report / Transcript Center', path: '/dashboard/reports', disabled: true }
    ]
  }

  if (role === 'TEACHER') {
    return [
      { key: 'my-classes', label: 'My Classes', path: '/dashboard/my-classes' },
      { key: 'timetable', label: 'Timetable', path: '/dashboard/timetable', disabled: true },
      { key: 'availability', label: 'Availability', path: '/dashboard/availability', disabled: true },
      { key: 'mock', label: 'Mock Exam Results', path: '/dashboard/mock-results', disabled: true }
    ]
  }

  return [
    { key: 'report', label: 'Report Card', path: '/dashboard/report-card' },
    { key: 'attendance', label: 'Attendance', path: '/dashboard/attendance' },
    { key: 'timetable', label: 'Timetable', path: '/dashboard/timetable', disabled: true },
    { key: 'grades', label: 'My Grades', path: '/dashboard/grades', disabled: true },
    { key: 'mock', label: 'Mock Exams', path: '/dashboard/mock-exams', disabled: true }
  ]
}

export function homeFor(role: Role): string {
  if (role === 'MANAGER') return '/dashboard'
  if (role === 'TEACHER') return '/dashboard/my-classes'
  return '/dashboard/report-card'
}
