import type { AvailabilityStatus, DayOfWeek } from '../types'

export interface SchedulePeriodOption {
  period: number
  startTime: string
  endTime: string
}

export const SCHEDULE_DAYS: Array<{ value: DayOfWeek; label: string; short: string }> = [
  { value: 'MONDAY', label: 'Monday', short: 'Mon' },
  { value: 'TUESDAY', label: 'Tuesday', short: 'Tue' },
  { value: 'WEDNESDAY', label: 'Wednesday', short: 'Wed' },
  { value: 'THURSDAY', label: 'Thursday', short: 'Thu' },
  { value: 'FRIDAY', label: 'Friday', short: 'Fri' }
]

export const SCHEDULE_PERIODS: SchedulePeriodOption[] = [
  { period: 1, startTime: '08:00', endTime: '08:45' },
  { period: 2, startTime: '08:45', endTime: '09:30' },
  { period: 3, startTime: '09:30', endTime: '10:15' },
  { period: 4, startTime: '10:15', endTime: '11:00' },
  { period: 5, startTime: '11:00', endTime: '11:45' },
  { period: 6, startTime: '11:45', endTime: '12:30' },
  { period: 7, startTime: '12:30', endTime: '13:15' },
  { period: 8, startTime: '13:15', endTime: '14:00' }
]

export function findSchedulePeriod(
  startTime: string,
  endTime: string
): SchedulePeriodOption | undefined {
  return SCHEDULE_PERIODS.find(
    (period) => period.startTime === startTime && period.endTime === endTime
  )
}

export function dayShort(day: DayOfWeek): string {
  return SCHEDULE_DAYS.find((entry) => entry.value === day)?.short ?? day
}

export const AVAILABILITY_LABELS: Record<AvailabilityStatus, string> = {
  AVAILABLE: 'Available',
  PREFER_NOT: 'Prefer not',
  UNAVAILABLE: 'Unavailable'
}

export const AVAILABILITY_STYLES: Record<AvailabilityStatus, string> = {
  AVAILABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PREFER_NOT: 'bg-amber-50 text-amber-700 border-amber-200',
  UNAVAILABLE: 'bg-red-50 text-red-700 border-red-200'
}
