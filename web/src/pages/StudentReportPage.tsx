import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Card, Empty, Loading, StatCard, Table } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { ReportCard, ReportStatus } from '../types'

function statusTone(status: ReportStatus): 'green' | 'red' | 'amber' {
  if (status === 'PASSED') return 'green'
  if (status === 'FAILED') return 'red'
  return 'amber'
}

export default function StudentReportPage() {
  const { user } = useAuth()
  const [report, setReport] = useState<ReportCard | null>(null)
  const [finalMode, setFinalMode] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(
    async (final: boolean) => {
      if (!user) return
      setLoading(true)
      setError(null)
      try {
        setReport(await api.reportCard(user.id, final))
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Failed to load the report card')
      } finally {
        setLoading(false)
      }
    },
    [user]
  )

  useEffect(() => {
    void load(false)
  }, [load])

  function switchMode(final: boolean) {
    setFinalMode(final)
    void load(final)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-ink">Report Card</h1>
          <p className="text-sm text-muted">Course averages based on the teacher's exam weights.</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className={finalMode ? 'btn-ghost' : 'btn-primary'}
            onClick={() => switchMode(false)}
            disabled={loading}
          >
            Provisional
          </button>
          <button
            type="button"
            className={finalMode ? 'btn-primary' : 'btn-ghost'}
            onClick={() => switchMode(true)}
            disabled={loading}
          >
            Finalized
          </button>
        </div>
      </div>

      <Alert kind="error">{error}</Alert>

      {loading ? (
        <Loading />
      ) : report ? (
        <>
          <section className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Overall average"
              value={report.finalAverage === undefined ? '—' : report.finalAverage.toFixed(2)}
            />
            <StatCard label="Status" value={<Badge tone={statusTone(report.status)}>{report.status}</Badge>} />
            <StatCard label="Courses" value={report.courses.length} hint={finalMode ? 'finalized' : 'provisional'} />
          </section>

          <Card title="Courses">
            {report.courses.length === 0 ? (
              <Empty>No grades have been entered yet.</Empty>
            ) : (
              <Table head={['Course', 'Average', 'Total weight', 'Status']}>
                {report.courses.map((course) => (
                  <tr key={course.courseId}>
                    <td className="px-3 py-2 font-medium text-ink">{course.courseName}</td>
                    <td className="px-3 py-2">
                      {course.weightedAverage === undefined ? '—' : course.weightedAverage.toFixed(2)}
                    </td>
                    <td className="px-3 py-2">{course.totalWeight}%</td>
                    <td className="px-3 py-2">
                      <Badge tone={statusTone(course.status)}>{course.status}</Badge>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
            <p className="mt-3 text-xs text-muted">
              A finalized report card requires every course's exam weights to sum to 100% (otherwise 422).
            </p>
          </Card>
        </>
      ) : null}
    </div>
  )
}
