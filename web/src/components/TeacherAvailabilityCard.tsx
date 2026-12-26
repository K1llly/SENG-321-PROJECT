import { Alert, Card, Empty, Field, Loading } from './ui'
import {
  AVAILABILITY_LABELS,
  AVAILABILITY_STYLES,
  SCHEDULE_DAYS,
  SCHEDULE_PERIODS
} from '../lib/schedule'
import type { AvailabilityStatus } from '../types'

interface TeacherAvailabilityCardProps {
  teachers: Array<{ id: string; fullName: string }>
  selectedId: string
  onSelect: (id: string) => void
  grid: Record<string, AvailabilityStatus>
  loading: boolean
  error: string | null
}

export function TeacherAvailabilityCard({
  teachers,
  selectedId,
  onSelect,
  grid,
  loading,
  error
}: Readonly<TeacherAvailabilityCardProps>) {
  if (teachers.length === 0) {
    return (
      <Card title="Teacher availability">
        <Empty>No active teachers found.</Empty>
      </Card>
    )
  }

  return (
    <Card
      title="Teacher availability"
      subtitle="Read-only view of the selected teacher's weekly availability; auto-fill uses these constraints."
    >
      <div className="space-y-4">
        <Field label="Teacher">
          <select
            className="input max-w-sm"
            value={selectedId}
            onChange={(event) => onSelect(event.target.value)}
          >
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacher.fullName}
              </option>
            ))}
          </select>
        </Field>
        {error && <Alert kind="error">{error}</Alert>}
        {loading ? (
          <Loading />
        ) : (
          <table className="min-w-full border-collapse text-xs">
            <thead>
              <tr>
                <th className="border border-slate-200 bg-slate-50 px-2 py-2 text-slate-500">Day</th>
                {SCHEDULE_PERIODS.map((period) => (
                  <th key={period.period} className="border border-slate-200 bg-slate-50 px-2 py-2 text-slate-500">
                    {period.period}. {period.startTime}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SCHEDULE_DAYS.map((day) => (
                <tr key={day.value}>
                  <td className="whitespace-nowrap border border-slate-200 bg-slate-50 px-2 py-2 font-medium text-slate-600">
                    {day.short}
                  </td>
                  {SCHEDULE_PERIODS.map((period) => {
                    const status = grid[`${day.value}:${period.period}`] ?? 'AVAILABLE'
                    return (
                      <td key={`${day.value}-${period.period}`} className="border border-slate-200 p-1">
                        <span
                          className={`flex h-8 items-center justify-center rounded-md border text-[10px] font-semibold ${AVAILABILITY_STYLES[status]}`}
                        >
                          {AVAILABILITY_LABELS[status]}
                        </span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Card>
  )
}
