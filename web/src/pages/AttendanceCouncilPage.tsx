import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Card, Empty, Loading, Table } from '../components/ui'
import { api } from '../lib/api'
import type { AttendanceOverview, ClassRoom, CouncilCase } from '../types'

function riskBadge(status: string) {
  if (status === 'FAILED') return <Badge tone="red">Limit exceeded</Badge>
  if (status === 'WARNING') return <Badge tone="amber">Near limit</Badge>
  return <Badge tone="green">Normal</Badge>
}

function limitsSubtitle(overview: AttendanceOverview | null): string | undefined {
  if (!overview) return undefined
  if (overview.limits.unexcusedLimit === null || overview.limits.totalLimit === null) {
    return 'No absence limit set for this institution.'
  }
  return `Limits: ${overview.limits.unexcusedLimit} unexcused / ${overview.limits.totalLimit} total absences`
}

export default function AttendanceCouncilPage() {
  const [classes, setClasses] = useState<ClassRoom[]>([])
  const [classId, setClassId] = useState('')
  const [overview, setOverview] = useState<AttendanceOverview | null>(null)
  const [cases, setCases] = useState<CouncilCase[]>([])
  const [tab, setTab] = useState<'risk' | 'cases'>('risk')
  const [decisions, setDecisions] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const loadOverview = useCallback(async (selectedClassId: string) => {
    try {
      setOverview(await api.attendance.overview(selectedClassId || undefined))
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load attendance overview')
    }
  }, [])

  const loadCases = useCallback(async () => {
    try {
      setCases(await api.council.list())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load council cases')
    }
  }, [])

  useEffect(() => {
    Promise.all([api.classes.list(), api.attendance.overview(), api.council.list()])
      .then(([classList, initialOverview, initialCases]) => {
        setClasses(classList)
        setOverview(initialOverview)
        setCases(initialCases)
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : 'Failed to load attendance data')
      })
      .finally(() => setLoading(false))
  }, [])

  async function changeClass(nextClassId: string) {
    setClassId(nextClassId)
    setBusy(true)
    try {
      await loadOverview(nextClassId)
    } finally {
      setBusy(false)
    }
  }

  async function addToCouncil(studentId: string, label: string) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await api.council.create({ studentId, reason: `Absence: ${label}` })
      setMessage('Student added to the council agenda.')
      await loadCases()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the council case')
    } finally {
      setBusy(false)
    }
  }

  async function resolve(caseId: string) {
    const decision = decisions[caseId]?.trim()
    if (!decision) return
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await api.council.resolve(caseId, decision)
      setMessage('Council decision saved.')
      await loadCases()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the decision')
    } finally {
      setBusy(false)
    }
  }

  const openCases = cases.filter((item) => item.status === 'OPEN')

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Attendance &amp; Council</h1>
        <p className="text-sm text-muted">
          Attendance risk based on unexcused and total absences, and school council (ŞÖK) cases.
        </p>
      </div>

      <Alert kind="error">{error}</Alert>
      <Alert kind="success">{message}</Alert>

      {loading ? (
        <Loading />
      ) : (
        <Card
          title="Attendance risk and council"
          subtitle={limitsSubtitle(overview)}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1">
                <button
                  type="button"
                  className={tab === 'risk' ? 'btn-primary px-3 py-1' : 'btn-ghost px-3 py-1'}
                  onClick={() => setTab('risk')}
                >
                  Attendance risk
                </button>
                <button
                  type="button"
                  className={tab === 'cases' ? 'btn-primary px-3 py-1' : 'btn-ghost px-3 py-1'}
                  onClick={() => setTab('cases')}
                >
                  Council cases ({openCases.length})
                </button>
              </div>
              {tab === 'risk' && (
                <select
                  className="input max-w-[180px]"
                  value={classId}
                  onChange={(event) => void changeClass(event.target.value)}
                  disabled={busy}
                  aria-label="Filter by class"
                >
                  <option value="">All classes</option>
                  {classes.map((classroom) => (
                    <option key={classroom.id} value={classroom.id}>
                      {classroom.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          }
        >
          {tab === 'risk' &&
            (overview && overview.rows.length > 0 ? (
              <>
                <p className="mb-3 text-sm text-muted">
                  {overview.summary.failed} student(s) exceeded the limit, {overview.summary.warning} are near the limit.
                </p>
                <Table head={['Student', 'Class', 'Unexcused', 'Excused', 'Total', 'Status', '']}>
                  {overview.rows.map((row) => (
                    <tr key={row.studentId}>
                      <td className="px-3 py-2">
                        <p className="font-medium text-ink">{row.fullName}</p>
                        <p className="text-xs text-muted">{row.username}</p>
                      </td>
                      <td className="px-3 py-2">{row.className ?? '-'}</td>
                      <td className="px-3 py-2">{row.unexcused}</td>
                      <td className="px-3 py-2">{row.excused}</td>
                      <td className="px-3 py-2">{row.total}</td>
                      <td className="px-3 py-2">{riskBadge(row.status)}</td>
                      <td className="px-3 py-2 text-right">
                        {row.status !== 'OK' && (
                          <button
                            type="button"
                            className="btn-ghost px-3 py-1 text-xs"
                            onClick={() =>
                              void addToCouncil(
                                row.studentId,
                                `${row.unexcused} unexcused / ${row.total} total`
                              )
                            }
                            disabled={busy}
                          >
                            Add to council
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </Table>
              </>
            ) : (
              <Empty>No students found.</Empty>
            ))}

          {tab === 'cases' &&
            (cases.length === 0 ? (
              <Empty>No council cases yet.</Empty>
            ) : (
              <div className="space-y-3">
                {cases.map((item) => (
                  <div key={item.id} className="rounded-xl border border-line p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-ink">
                          {item.fullName} <span className="text-xs text-muted">{item.username}</span>
                        </p>
                        <p className="text-xs text-muted">
                          {item.className ?? '-'} - {item.reason}
                        </p>
                      </div>
                      <Badge tone={item.status === 'OPEN' ? 'amber' : 'green'}>
                        {item.status === 'OPEN' ? 'Open' : 'Resolved'}
                      </Badge>
                    </div>
                    {item.status === 'OPEN' ? (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <input
                          className="input max-w-md"
                          placeholder="Council decision (e.g. responsible passing)"
                          value={decisions[item.id] ?? ''}
                          onChange={(event) => setDecisions({ ...decisions, [item.id]: event.target.value })}
                          aria-label={`Decision for ${item.fullName}`}
                        />
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => void resolve(item.id)}
                          disabled={busy || !(decisions[item.id] ?? '').trim()}
                        >
                          Save decision
                        </button>
                      </div>
                    ) : (
                      <p className="mt-2 text-sm text-muted">
                        Decision: <span className="font-medium text-ink">{item.decision}</span>
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ))}
        </Card>
      )}
    </div>
  )
}
