import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Card, Empty, Loading, StatCard, Table } from '../components/ui'
import { api } from '../lib/api'
import type { ClassRoom, ReportCard, ReportStatus } from '../types'

interface ReportRow {
  studentId: string
  fullName: string
  username: string
  className: string
  report: ReportCard
}

function statusTone(status: ReportStatus): 'green' | 'red' | 'amber' {
  if (status === 'PASSED') return 'green'
  if (status === 'FAILED') return 'red'
  return 'amber'
}

export default function ReportsPage() {
  const [classes, setClasses] = useState<ClassRoom[]>([])
  const [classId, setClassId] = useState('')
  const [rows, setRows] = useState<ReportRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.classes
      .list()
      .then((classList) => {
        setClasses(classList)
        setClassId(classList[0]?.id ?? '')
        setError(null)
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : 'Failed to load classes')
      })
      .finally(() => setLoading(false))
  }, [])

  const loadReports = useCallback(async () => {
    if (!classId) {
      setRows([])
      return
    }
    setBusy(true)
    setError(null)
    try {
      const [detail, students] = await Promise.all([
        api.classes.get(classId),
        api.users.list('STUDENT')
      ])
      const names = new Map(students.map((student) => [student.id, student]))
      const nextRows = await Promise.all(
        detail.enrollments.map(async (enrollment): Promise<ReportRow> => {
          const report = await api.reportCard(enrollment.studentId, false)
          const student = names.get(enrollment.studentId)
          return {
            studentId: enrollment.studentId,
            fullName: student?.fullName ?? enrollment.student?.fullName ?? enrollment.studentId,
            username: student?.username ?? enrollment.student?.username ?? '',
            className: detail.name,
            report
          }
        })
      )
      setRows(nextRows)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load report cards')
    } finally {
      setBusy(false)
    }
  }, [classId])

  useEffect(() => {
    void loadReports()
  }, [loadReports])

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-ink">Report / Transcript Center</h1>
          <p className="text-sm text-muted">
            Class report summary for printing. Use Grades &amp; Report Analysis for a single student's course details.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <select
            className="input max-w-[220px]"
            value={classId}
            onChange={(event) => setClassId(event.target.value)}
            aria-label="Class"
          >
            <option value="">Select a class...</option>
            {classes.map((classroom) => (
              <option key={classroom.id} value={classroom.id}>
                {classroom.name}
              </option>
            ))}
          </select>
          <button type="button" className="btn-ghost" onClick={() => void loadReports()} disabled={busy || !classId}>
            Refresh
          </button>
          <button type="button" className="btn-primary" onClick={() => window.print()}>
            Print
          </button>
        </div>
      </div>

      <Alert kind="error">{error}</Alert>

      {loading || busy ? (
        <Loading label={busy ? 'Loading report cards...' : 'Loading...'} />
      ) : rows.length === 0 ? (
        <Card title="Class report cards">
          <Empty>Select a class with enrolled students to view report cards.</Empty>
        </Card>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Students" value={rows.length} />
            <StatCard
              label="Provisional"
              value={rows.filter((row) => row.report.status === 'PROVISIONAL').length}
            />
            <StatCard
              label="Finalized"
              value={rows.filter((row) => row.report.status !== 'PROVISIONAL').length}
            />
          </section>

          <Card title={`Class report summary (${rows.length})`}>
            <Table head={['Student', 'Class', 'Average', 'Status', 'Courses']}>
              {rows.map((row) => (
                <tr key={row.studentId}>
                  <td className="px-3 py-2">
                    <p className="font-medium text-ink">{row.fullName}</p>
                    <p className="text-xs text-muted">{row.username}</p>
                  </td>
                  <td className="px-3 py-2">{row.className}</td>
                  <td className="px-3 py-2">
                    {row.report.finalAverage === undefined ? '-' : row.report.finalAverage.toFixed(2)}
                  </td>
                  <td className="px-3 py-2">
                    <Badge tone={statusTone(row.report.status)}>{row.report.status}</Badge>
                  </td>
                  <td className="px-3 py-2">{row.report.courses.length}</td>
                </tr>
              ))}
            </Table>
          </Card>
        </>
      )}
    </div>
  )
}
