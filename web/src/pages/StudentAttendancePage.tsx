import { useEffect, useState } from 'react'
import { Alert, Card, Empty, Loading, StatCard, Table } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { StudentAttendance } from '../types'

export default function StudentAttendancePage() {
  const { user } = useAuth()
  const [attendance, setAttendance] = useState<StudentAttendance | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    let active = true
    api.attendance
      .student(user.id)
      .then((data) => {
        if (active) setAttendance(data)
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Failed to load attendance')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [user])

  if (loading) {
    return <Loading />
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Attendance</h1>
        <p className="text-sm text-muted">Your attendance summary and records.</p>
      </div>

      <Alert kind="error">{error}</Alert>

      {attendance ? (
        <>
          {attendance.overAbsenceLimit && <Alert kind="error">The absence limit has been exceeded.</Alert>}

          <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard label="Present" value={attendance.totalPresent} />
            <StatCard label="Absent" value={attendance.totalAbsent} />
            <StatCard label="Excused" value={attendance.totalExcused} />
            <StatCard
              label="Late"
              value={attendance.totalLate}
              hint={attendance.absenceThreshold === null ? undefined : `Limit: ${attendance.absenceThreshold}`}
            />
          </section>

          <Card title="Records">
            {attendance.records.length === 0 ? (
              <Empty>No attendance records yet.</Empty>
            ) : (
              <Table head={['Date', 'Status']}>
                {attendance.records.map((record) => (
                  <tr key={record.id}>
                    <td className="px-3 py-2">{record.date}</td>
                    <td className="px-3 py-2">{record.status}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </>
      ) : null}
    </div>
  )
}
