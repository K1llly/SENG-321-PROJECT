import { useEffect, useState } from 'react'
import { Alert, Card, Loading } from '../components/ui'
import { api } from '../lib/api'
import { SCHEDULE_DAYS, SCHEDULE_PERIODS, findSchedulePeriod } from '../lib/schedule'
import type { AvailabilityStatus } from '../types'

const CYCLE: Record<AvailabilityStatus, AvailabilityStatus> = {
  AVAILABLE: 'PREFER_NOT',
  PREFER_NOT: 'UNAVAILABLE',
  UNAVAILABLE: 'AVAILABLE'
}

const LABELS: Record<AvailabilityStatus, string> = {
  AVAILABLE: 'Available',
  PREFER_NOT: 'Prefer not',
  UNAVAILABLE: 'Unavailable'
}

const STYLES: Record<AvailabilityStatus, string> = {
  AVAILABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PREFER_NOT: 'bg-amber-50 text-amber-700 border-amber-200',
  UNAVAILABLE: 'bg-red-50 text-red-700 border-red-200'
}

export default function AvailabilityPage() {
  const [grid, setGrid] = useState<Record<string, AvailabilityStatus>>({})
  const [teacherName, setTeacherName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    api.availability
      .me()
      .then((data) => {
        if (!active) return
        const next: Record<string, AvailabilityStatus> = {}
        for (const slot of data.slots) {
          const period = findSchedulePeriod(slot.startTime, slot.endTime)
          if (period) {
            next[`${slot.dayOfWeek}:${period.period}`] = slot.status
          }
        }
        setGrid(next)
        setTeacherName(data.fullName)
        setError(null)
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Failed to load availability')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  function cycle(day: string, period: number) {
    const key = `${day}:${period}`
    const current = grid[key] ?? 'AVAILABLE'
    setGrid((previous) => ({ ...previous, [key]: CYCLE[current] }))
  }

  async function save() {
    setSaving(true)
    setError(null)
    setMessage(null)
    try {
      const slots = SCHEDULE_DAYS.flatMap((day) =>
        SCHEDULE_PERIODS.map((period) => ({
          dayOfWeek: day.value,
          startTime: period.startTime,
          endTime: period.endTime,
          status: grid[`${day.value}:${period.period}`] ?? ('AVAILABLE' as AvailabilityStatus)
        }))
      )
      await api.availability.setMe(slots)
      setMessage('Availability saved. Auto-fill will respect your unavailable periods.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save availability')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Availability</h1>
        <p className="text-sm text-muted">
          {teacherName ? `${teacherName} - ` : ''}Click a cell to cycle: Available &rarr; Prefer not &rarr; Unavailable.
        </p>
      </div>

      <Alert kind="error">{error}</Alert>
      <Alert kind="success">{message}</Alert>

      <Card
        title="Weekly availability"
        subtitle="Unavailable periods are hard constraints; prefer-not periods are soft constraints for auto-fill."
        actions={
          <button type="button" className="btn-primary" onClick={() => void save()} disabled={saving || loading}>
            {saving ? 'Saving...' : 'Save availability'}
          </button>
        }
      >
        {loading ? (
          <Loading />
        ) : (
          <div className="overflow-x-auto">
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
                      {day.label}
                    </td>
                    {SCHEDULE_PERIODS.map((period) => {
                      const status = grid[`${day.value}:${period.period}`] ?? 'AVAILABLE'
                      return (
                        <td key={`${day.value}-${period.period}`} className="border border-slate-200 p-1">
                          <button
                            type="button"
                            title={`${day.label} ${period.startTime}-${period.endTime}: ${LABELS[status]}`}
                            onClick={() => cycle(day.value, period.period)}
                            className={`h-8 w-full rounded-md border text-[10px] font-semibold ${STYLES[status]}`}
                          >
                            {LABELS[status]}
                          </button>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
