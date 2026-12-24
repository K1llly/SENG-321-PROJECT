import { Badge, Card, Empty, Loading } from './ui'
import { SCHEDULE_DAYS, SCHEDULE_PERIODS } from '../lib/schedule'
import type { ScheduleResponse, ScheduleSlot } from '../types'

interface TimetableGridProps {
  schedule: ScheduleResponse | null
  loading: boolean
  isManager: boolean
  busy: boolean
  byCell: Map<string, ScheduleSlot[]>
  onPin: (slot: ScheduleSlot) => void
  onDelete: (slot: ScheduleSlot) => void
}

function emptyTimetableMessage(isManager: boolean, schedule: ScheduleResponse | null): string {
  if (isManager) {
    return 'No slots yet. Use auto-fill or place a slot manually.'
  }
  if (schedule?.status === 'DRAFT') {
    return 'The timetable is still a draft. It will appear here after it is published.'
  }
  return 'No published timetable yet.'
}

export function TimetableGrid({
  schedule,
  loading,
  isManager,
  busy,
  byCell,
  onPin,
  onDelete
}: Readonly<TimetableGridProps>) {
  const subtitle = schedule
    ? `${schedule.planName}${schedule.publishedAt ? ` - published ${new Date(schedule.publishedAt).toLocaleString()}` : ''}`
    : undefined

  return (
    <Card
      title="Weekly schedule"
      subtitle={subtitle}
      actions={
        schedule ? (
          <Badge tone={schedule.status === 'PUBLISHED' ? 'green' : 'amber'}>
            {schedule.status === 'PUBLISHED' ? 'Published' : 'Draft'}
          </Badge>
        ) : undefined
      }
    >
      {loading ? (
        <Loading />
      ) : !schedule || schedule.slots.length === 0 ? (
        <Empty>{emptyTimetableMessage(isManager, schedule)}</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-xs">
            <thead>
              <tr>
                <th className="border border-slate-200 bg-slate-50 px-2 py-2 text-slate-500">Period</th>
                {SCHEDULE_DAYS.map((day) => (
                  <th key={day.value} className="border border-slate-200 bg-slate-50 px-2 py-2 text-slate-500">
                    {day.short}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SCHEDULE_PERIODS.map((period) => (
                <tr key={period.period}>
                  <td className="whitespace-nowrap border border-slate-200 bg-slate-50 px-2 py-2 text-center font-semibold text-slate-500">
                    {period.period}
                    <span className="block text-[10px] font-normal">
                      {period.startTime}-{period.endTime}
                    </span>
                  </td>
                  {SCHEDULE_DAYS.map((day) => (
                    <TimetableCell
                      key={`${day.value}-${period.period}`}
                      slots={byCell.get(`${day.value}:${period.period}`) ?? []}
                      isManager={isManager}
                      busy={busy}
                      onPin={onPin}
                      onDelete={onDelete}
                    />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

interface TimetableCellProps {
  slots: ScheduleSlot[]
  isManager: boolean
  busy: boolean
  onPin: (slot: ScheduleSlot) => void
  onDelete: (slot: ScheduleSlot) => void
}

function TimetableCell({ slots, isManager, busy, onPin, onDelete }: Readonly<TimetableCellProps>) {
  return (
    <td className="border border-slate-200 p-1 align-top">
      {slots.length === 0 ? (
        <span className="text-slate-200">-</span>
      ) : (
        slots.map((slot) => (
          <div key={slot.id} className="mb-1 rounded-md border border-slate-200 bg-primary-50 px-2 py-1 last:mb-0">
            <p className="font-semibold text-primary-700">{slot.courseName ?? 'Untitled course'}</p>
            <p className="text-[11px] text-muted">{slot.classroomName}</p>
            <p className="text-[11px] text-muted">
              {slot.teachers.map((teacher) => teacher.fullName).join(', ') || 'No teacher'}
            </p>
            <div className="mt-1 flex flex-wrap gap-1">
              {slot.isPinned && <Badge tone="amber">Pinned</Badge>}
              {slot.isManualOverride && <Badge tone="slate">Manual</Badge>}
            </div>
            {isManager && (
              <div className="mt-1 flex flex-wrap gap-1">
                <button
                  type="button"
                  className="btn-ghost px-2 py-0.5 text-[10px]"
                  onClick={() => onPin(slot)}
                  disabled={busy}
                >
                  {slot.isPinned ? 'Unpin' : 'Pin'}
                </button>
                <button
                  type="button"
                  className="btn-ghost px-2 py-0.5 text-[10px] text-red-600"
                  onClick={() => onDelete(slot)}
                  disabled={busy}
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        ))
      )}
    </td>
  )
}
