import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Card, Empty, Loading, Table } from '../ui'
import { api } from '../../lib/api'
import { penaltyLabel } from '../../lib/mockExams'
import type {
  MockExamSessionDetail,
  MockExamSessionSummary,
  MockExamStudentResultRow
} from '../../types'
import { TeacherResultForm } from './TeacherResultForm'

function statusBadge(student: MockExamStudentResultRow) {
  if (!student.hasResults) return <Badge tone="slate">No results</Badge>
  if (student.complete) return <Badge tone="green">Complete</Badge>
  return <Badge tone="amber">Partial</Badge>
}

function resultCell(
  student: MockExamStudentResultRow,
  sectionId: string
): string {
  const result = student.sections.find((section) => section.sectionId === sectionId)
  if (!result || result.net === null) return '-'
  return `${result.correct ?? '-'} / ${result.wrong ?? '-'} / ${result.blank ?? '-'} = ${result.net.toFixed(2)}`
}

export function TeacherMockExams() {
  const [sessions, setSessions] = useState<MockExamSessionSummary[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [detail, setDetail] = useState<MockExamSessionDetail | null>(null)
  const [editingStudentId, setEditingStudentId] = useState('')
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const loadSessions = useCallback(async () => {
    setLoading(true)
    try {
      setSessions(await api.mockExams.sessions())
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load mock exams')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSessions()
  }, [loadSessions])

  useEffect(() => {
    if (!loading && sessions.length > 0 && !selectedId) {
      setSelectedId(sessions[0].id)
    }
  }, [loading, sessions, selectedId])

  const loadDetail = useCallback(async (sessionId: string) => {
    if (!sessionId) {
      setDetail(null)
      return
    }
    setDetailLoading(true)
    try {
      setDetail(await api.mockExams.session(sessionId))
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load the session')
    } finally {
      setDetailLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDetail(selectedId)
  }, [selectedId, loadDetail])

  async function afterSaved(text: string): Promise<void> {
    setMessage(text)
    if (selectedId) {
      setDetail(await api.mockExams.session(selectedId))
    }
  }

  const editingStudent = detail?.students.find((student) => student.studentId === editingStudentId)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Mock Exam Results</h1>
        <p className="text-sm text-muted">
          Review sessions for your classes and enter correct / wrong counts; blank and net are automatic.
        </p>
      </div>

      <Alert kind="error">{error}</Alert>
      <Alert kind="success">{message}</Alert>

      {loading ? (
        <Loading />
      ) : sessions.length === 0 ? (
        <Card title="Mock exam sessions">
          <Empty>No mock exam sessions for your classes yet.</Empty>
        </Card>
      ) : (
        <>
          <Card title={`Sessions (${sessions.length})`} subtitle="Only sessions of classes you teach are shown.">
            <Table head={['Session', 'Date', 'Class', 'Template', 'With results', '']}>
              {sessions.map((session) => (
                <tr key={session.id}>
                  <td className="px-3 py-2 font-medium text-ink">{session.title}</td>
                  <td className="px-3 py-2">{session.examDate}</td>
                  <td className="px-3 py-2">{session.classroom.name}</td>
                  <td className="px-3 py-2">{session.template.name}</td>
                  <td className="px-3 py-2">{session.participantCount ?? 0}</td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      className={selectedId === session.id ? 'btn-primary px-3 py-1' : 'btn-ghost px-3 py-1'}
                      onClick={() => {
                        setEditingStudentId('')
                        setSelectedId(session.id)
                      }}
                    >
                      {selectedId === session.id ? 'Selected' : 'Open results'}
                    </button>
                  </td>
                </tr>
              ))}
            </Table>
          </Card>

          {detailLoading && <Loading />}

          {detail && (
            <Card
              title={detail.title}
              subtitle={`${detail.classroom.name} - ${detail.examDate} - ${detail.template.name} (${detail.template.totalQuestions} questions, ${penaltyLabel(detail.template.wrongPenaltyRatio)})`}
              actions={
                detail.affectsFinalGrade ? <Badge tone="amber">Affects final grade</Badge> : <Badge tone="slate">Practice only</Badge>
              }
            >
              {detail.students.length === 0 ? (
                <Empty>No students are enrolled in this class.</Empty>
              ) : (
                <Table
                  head={[
                    'Student',
                    'Status',
                    ...detail.sections.map((section) => `${section.subject} (${section.questionCount})`),
                    'Total net',
                    ''
                  ]}
                >
                  {detail.students.map((student) => (
                    <tr key={student.studentId}>
                      <td className="px-3 py-2">
                        <p className="font-medium text-ink">{student.fullName}</p>
                        <p className="text-xs text-muted">{student.username}</p>
                      </td>
                      <td className="px-3 py-2">{statusBadge(student)}</td>
                      {detail.sections.map((section) => (
                        <td key={section.id} className="whitespace-nowrap px-3 py-2">
                          {resultCell(student, section.id)}
                        </td>
                      ))}
                      <td className="whitespace-nowrap px-3 py-2 font-semibold text-ink">
                        {student.hasResults ? student.totalNet.toFixed(2) : '-'}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          className="btn-ghost px-3 py-1"
                          onClick={() => setEditingStudentId(student.studentId)}
                        >
                          {student.hasResults ? 'Edit results' : 'Enter results'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </Table>
              )}
              {detail.averageNet !== null && (
                <p className="mt-3 text-sm text-muted">
                  Class average net: <span className="font-semibold text-ink">{detail.averageNet.toFixed(2)}</span>
                </p>
              )}
            </Card>
          )}

          {detail && editingStudent && (
            <TeacherResultForm session={detail} student={editingStudent} onSaved={afterSaved} />
          )}
        </>
      )}
    </div>
  )
}
