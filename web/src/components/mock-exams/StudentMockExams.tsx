import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Card, Empty, Loading, Table } from '../ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import type {
  MockExamHistorySession,
  MockExamSessionSummary,
  StudentMockExamResults
} from '../../types'

interface HistoryEntry {
  summary: MockExamSessionSummary
  result: MockExamHistorySession | null
}

function summaryFromHistory(session: MockExamHistorySession): MockExamSessionSummary {
  return {
    id: session.id,
    title: session.title,
    examDate: session.examDate,
    affectsFinalGrade: session.affectsFinalGrade,
    classroom: session.classroom,
    template: session.template,
    participantCount: null,
    createdAt: ''
  }
}

function buildEntries(
  sessions: MockExamSessionSummary[],
  results: StudentMockExamResults
): HistoryEntry[] {
  const byId = new Map(results.sessions.map((session) => [session.id, session]))
  const summaries =
    sessions.length > 0 ? sessions : results.sessions.map(summaryFromHistory)
  return summaries.map((summary) => ({
    summary,
    result: byId.get(summary.id) ?? null
  }))
}

export function StudentMockExams() {
  const { user } = useAuth()
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      const [sessions, results] = await Promise.all([
        api.mockExams.sessions(),
        api.mockExams.studentResults(user.id)
      ])
      setEntries(buildEntries(sessions, results))
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load mock exam results')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Mock Exams</h1>
        <p className="text-sm text-muted">
          Your mock exam results, answers and net scores. Only your own results are shown.
        </p>
      </div>

      <Alert kind="error">{error}</Alert>

      {loading ? (
        <Loading />
      ) : entries.length === 0 ? (
        <Card title="Mock exams">
          <Empty>No mock exam results yet.</Empty>
        </Card>
      ) : (
        entries.map(({ summary, result }) => (
          <Card
            key={summary.id}
            title={`${summary.title} - ${summary.classroom.name}`}
            subtitle={`${summary.examDate} - ${summary.template.name} (${summary.template.totalQuestions} questions)`}
            actions={
              summary.affectsFinalGrade ? (
                <Badge tone="amber">Affects final grade</Badge>
              ) : (
                <Badge tone="slate">Practice only</Badge>
              )
            }
          >
            {result ? (
              <>
                <Table head={['Subject', 'Questions', 'Correct', 'Wrong', 'Blank', 'Net']}>
                  {result.sections.map((section) => (
                    <tr key={section.sectionId}>
                      <td className="px-3 py-2 font-medium text-ink">{section.subject}</td>
                      <td className="px-3 py-2">{section.questionCount}</td>
                      <td className="px-3 py-2">{section.correct}</td>
                      <td className="px-3 py-2">{section.wrong}</td>
                      <td className="px-3 py-2">{section.blank}</td>
                      <td className="px-3 py-2 font-semibold text-ink">{section.net.toFixed(2)}</td>
                    </tr>
                  ))}
                </Table>
                <p className="mt-3 text-sm text-muted">
                  Total: <span className="font-semibold text-ink">{result.totalCorrect}</span> correct,{' '}
                  <span className="font-semibold text-ink">{result.totalWrong}</span> wrong,{' '}
                  <span className="font-semibold text-ink">{result.totalBlank}</span> blank, net{' '}
                  <span className="font-semibold text-ink">{result.totalNet.toFixed(2)}</span>
                </p>
              </>
            ) : (
              <Empty>Results have not been entered for this exam yet.</Empty>
            )}
          </Card>
        ))
      )}
    </div>
  )
}
