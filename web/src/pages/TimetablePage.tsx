import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Badge, Card, Empty, Field } from '../components/ui'
import { TeacherAvailabilityCard } from '../components/TeacherAvailabilityCard'
import { TimetableGrid } from '../components/TimetableGrid'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { SCHEDULE_DAYS, SCHEDULE_PERIODS, findSchedulePeriod } from '../lib/schedule'
import type {
  AutoFillResult,
  AvailabilityStatus,
  DayOfWeek,
  ScheduleResponse,
  ScheduleSlot
} from '../types'

interface PlannerCourse {
  id: string
  name: string
  classroomName: string
  teacherNames: string[]
}

export default function TimetablePage() {
  const { user } = useAuth()
  const isManager = user?.role === 'MANAGER'

  const [schedule, setSchedule] = useState<ScheduleResponse | null>(null)
  const [courses, setCourses] = useState<PlannerCourse[]>([])
  const [weeklyHours, setWeeklyHours] = useState<Record<string, string>>({})
  const [teachers, setTeachers] = useState<Array<{ id: string; fullName: string }>>([])
  const [availabilityTeacherId, setAvailabilityTeacherId] = useState('')
  const [availabilityGrid, setAvailabilityGrid] = useState<Record<string, AvailabilityStatus>>({})
  const [availabilityLoading, setAvailabilityLoading] = useState(false)
  const [availabilityError, setAvailabilityError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [autoFillResult, setAutoFillResult] = useState<AutoFillResult | null>(null)

  const [formCourse, setFormCourse] = useState('')
  const [formDay, setFormDay] = useState<DayOfWeek>('MONDAY')
  const [formPeriod, setFormPeriod] = useState('1')
  const [formPinned, setFormPinned] = useState(false)

  const loadSchedule = useCallback(async () => {
    try {
      setSchedule(await api.schedule.get())
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load the timetable')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadPlanner = useCallback(async () => {
    if (!isManager) return
    try {
      const [teacherList, classList] = await Promise.all([
        api.users.list('TEACHER'),
        api.classes.list()
      ])
      setTeachers(teacherList.map((teacher) => ({ id: teacher.id, fullName: teacher.fullName })))
      setAvailabilityTeacherId((previous) => previous || teacherList[0]?.id || '')
      const teacherNames = new Map(teacherList.map((teacher) => [teacher.id, teacher.fullName]))
      const groups = await Promise.all(
        classList.map(async (classroom) =>
          (await api.classes.courses(classroom.id)).map((course) => ({
            id: course.id,
            name: course.name,
            classroomName: classroom.name,
            teacherNames: (course.teachers ?? []).map(
              (assignment) => teacherNames.get(assignment.teacherId) ?? assignment.teacherId
            )
          }))
        )
      )
      const flat = groups.flat()
      setCourses(flat)
      setWeeklyHours((previous) => {
        const next = { ...previous }
        for (const course of flat) {
          if (next[course.id] === undefined) next[course.id] = '2'
        }
        return next
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load courses for auto-fill')
    }
  }, [isManager])

  useEffect(() => {
    void loadSchedule()
    void loadPlanner()
  }, [loadSchedule, loadPlanner])

  useEffect(() => {
    if (!isManager || !availabilityTeacherId) return
    let active = true
    setAvailabilityLoading(true)
    setAvailabilityError(null)
    api.availability
      .get(availabilityTeacherId)
      .then((data) => {
        if (!active) return
        const next: Record<string, AvailabilityStatus> = {}
        for (const slot of data.slots) {
          const period = findSchedulePeriod(slot.startTime, slot.endTime)
          if (period) {
            next[`${slot.dayOfWeek}:${period.period}`] = slot.status
          }
        }
        setAvailabilityGrid(next)
      })
      .catch((cause) => {
        if (active) {
          setAvailabilityError(
            cause instanceof Error ? cause.message : 'Failed to load teacher availability'
          )
        }
      })
      .finally(() => {
        if (active) setAvailabilityLoading(false)
      })
    return () => {
      active = false
    }
  }, [isManager, availabilityTeacherId])

  const byCell = useMemo(() => {
    const map = new Map<string, ScheduleSlot[]>()
    for (const slot of schedule?.slots ?? []) {
      const period = findSchedulePeriod(slot.startTime, slot.endTime)
      if (!period) continue
      const key = `${slot.dayOfWeek}:${period.period}`
      const list = map.get(key) ?? []
      list.push(slot)
      map.set(key, list)
    }
    return map
  }, [schedule])

  async function handleAutoFill() {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const configs = courses.map((course) => ({
        courseId: course.id,
        weeklyHours: Math.max(1, Number(weeklyHours[course.id] ?? 2) || 2)
      }))
      const result = await api.schedule.autoFill(configs)
      setAutoFillResult(result)
      setMessage(`${result.placedCount} period(s) placed. Review the draft and publish when ready.`)
      await loadSchedule()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Auto-fill failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleCreateSlot(event: FormEvent) {
    event.preventDefault()
    const period = SCHEDULE_PERIODS.find((entry) => entry.period === Number(formPeriod))
    if (!period) return
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await api.schedule.createSlot({
        courseId: formCourse,
        dayOfWeek: formDay,
        startTime: period.startTime,
        endTime: period.endTime,
        isPinned: formPinned
      })
      setMessage('Slot placed in the draft timetable.')
      await loadSchedule()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not place the slot')
    } finally {
      setBusy(false)
    }
  }

  async function handlePin(slot: ScheduleSlot) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await api.schedule.pin(slot.id, !slot.isPinned)
      await loadSchedule()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update the pin')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(slot: ScheduleSlot) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await api.schedule.remove(slot.id)
      setMessage('Slot removed from the draft timetable.')
      await loadSchedule()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not remove the slot')
    } finally {
      setBusy(false)
    }
  }

  async function handlePublish() {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await api.schedule.publish()
      setMessage('Timetable published; teachers and students can now see it.')
      await loadSchedule()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not publish the timetable')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-ink">Timetable</h1>
          <p className="text-sm text-muted">
            {isManager
              ? 'Build the weekly schedule manually or with auto-fill, then publish it.'
              : 'Your published weekly schedule.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {user?.role === 'TEACHER' && (
            <Link className="btn-ghost" to="/dashboard/availability">
              My availability
            </Link>
          )}
          {isManager && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => void handlePublish()}
              disabled={busy || !schedule || schedule.status === 'PUBLISHED' || schedule.slots.length === 0}
            >
              Publish timetable
            </button>
          )}
        </div>
      </div>

      <Alert kind="error">{error}</Alert>
      <Alert kind="success">{message}</Alert>

      {isManager && (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card
            title="Auto-fill settings"
            subtitle="Weekly hours per course. Blocks are split into 2-3 period chunks and distributed across days."
            actions={
              <button
                type="button"
                className="btn-primary"
                onClick={() => void handleAutoFill()}
                disabled={busy || courses.length === 0}
              >
                {busy ? 'Working...' : 'Auto-fill schedule'}
              </button>
            }
          >
            {courses.length === 0 ? (
              <Empty>Create at least one class and course before auto-filling.</Empty>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {courses.map((course) => (
                  <div key={course.id} className="rounded-xl border border-line p-3">
                    <p className="text-sm font-semibold text-ink">
                      {course.classroomName} - {course.name}
                    </p>
                    <p className="mb-2 text-xs text-muted">
                      {course.teacherNames.join(', ') || 'No teacher assigned'}
                    </p>
                    <Field label="Weekly hours">
                      <input
                        className="input"
                        type="number"
                        min={1}
                        max={40}
                        value={weeklyHours[course.id] ?? '2'}
                        onChange={(event) =>
                          setWeeklyHours((previous) => ({
                            ...previous,
                            [course.id]: event.target.value
                          }))
                        }
                      />
                    </Field>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Manual placement" subtitle="Add a course to a free period. Pinned slots are preserved by auto-fill.">
            <form className="space-y-4" onSubmit={handleCreateSlot}>
              <Field label="Course">
                <select
                  className="input"
                  value={formCourse}
                  onChange={(event) => setFormCourse(event.target.value)}
                  required
                >
                  <option value="">Select...</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.classroomName} - {course.name}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Day">
                  <select
                    className="input"
                    value={formDay}
                    onChange={(event) => setFormDay(event.target.value as DayOfWeek)}
                  >
                    {SCHEDULE_DAYS.map((day) => (
                      <option key={day.value} value={day.value}>
                        {day.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Period">
                  <select
                    className="input"
                    value={formPeriod}
                    onChange={(event) => setFormPeriod(event.target.value)}
                  >
                    {SCHEDULE_PERIODS.map((period) => (
                      <option key={period.period} value={period.period}>
                        {period.period} ({period.startTime}-{period.endTime})
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <label className="flex items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={formPinned}
                  onChange={(event) => setFormPinned(event.target.checked)}
                />
                {' '}Pin this slot (hard lock)
              </label>
              <button type="submit" className="btn-primary" disabled={busy || !formCourse}>
                Place slot
              </button>
            </form>
          </Card>
        </div>
      )}

      {isManager && (
        <TeacherAvailabilityCard
          teachers={teachers}
          selectedId={availabilityTeacherId}
          onSelect={setAvailabilityTeacherId}
          grid={availabilityGrid}
          loading={availabilityLoading}
          error={availabilityError}
        />
      )}

      {autoFillResult && autoFillResult.unplaced.length > 0 && (
        <Card title="Unplaced blocks" subtitle="The solver keeps going when a block cannot be placed and reports the reason.">
          <ul className="space-y-2 text-sm">
            {autoFillResult.unplaced.map((item) => (
              <li key={item.blockId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2">
                <span>{item.label} ({item.hours}h)</span>
                <Badge tone="amber">{item.reason}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <TimetableGrid
        schedule={schedule}
        loading={loading}
        isManager={isManager}
        busy={busy}
        byCell={byCell}
        onPin={(slot) => void handlePin(slot)}
        onDelete={(slot) => void handleDelete(slot)}
      />
    </div>
  )
}
