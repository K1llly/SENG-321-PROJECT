import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Card, Empty, Loading, Table } from '../ui'
import { api } from '../../lib/api'
import { penaltyLabel } from '../../lib/mockExams'
import type {
  ClassRoom,
  MockExamPolicy,
  MockExamSessionDetail,
  MockExamSessionSummary,
  MockExamTemplate
} from '../../types'
import { MockExamSessionDetailCard } from './MockExamSessionDetailCard'
import { SessionCreator } from './SessionCreator'
import { TemplateEditor } from './TemplateEditor'

export function ManagerMockExams() {
  const [templates, setTemplates] = useState<MockExamTemplate[]>([])
  const [sessions, setSessions] = useState<MockExamSessionSummary[]>([])
  const [classes, setClasses] = useState<ClassRoom[]>([])
  const [policy, setPolicy] = useState<MockExamPolicy | null>(null)
  const [editingTemplate, setEditingTemplate] = useState<MockExamTemplate | null>(null)
  const [selectedSession, setSelectedSession] = useState<MockExamSessionDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true)
    try {
      const [templateList, sessionList, classList, activePolicy] = await Promise.all([
        api.mockExams.templates(),
        api.mockExams.sessions(),
        api.classes.list(),
        api.mockExams.policy()
      ])
      setTemplates(templateList)
      setSessions(sessionList)
      setClasses(classList)
      setPolicy(activePolicy)
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load mock exams')
    } finally {
      if (showLoading) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function afterChange(text: string): Promise<void> {
    await load(false)
    setMessage(text)
  }

  async function viewSession(sessionId: string) {
    setBusy(true)
    setError(null)
    try {
      setSelectedSession(await api.mockExams.session(sessionId))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the session')
    } finally {
      setBusy(false)
    }
  }

  async function deleteTemplate(template: MockExamTemplate) {
    if (!window.confirm(`Delete template "${template.name}"?`)) return
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await api.mockExams.deleteTemplate(template.id)
      if (editingTemplate?.id === template.id) setEditingTemplate(null)
      await afterChange('Template deleted.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete the template')
    } finally {
      setBusy(false)
    }
  }

  async function deleteSession(session: MockExamSessionSummary) {
    if (!window.confirm(`Delete session "${session.title}" and its results?`)) return
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await api.mockExams.deleteSession(session.id)
      if (selectedSession?.id === session.id) setSelectedSession(null)
      await afterChange('Session deleted.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete the session')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Mock Exams</h1>
        <p className="text-sm text-muted">
          Create reusable templates, open exam sessions for classes and review results.
        </p>
      </div>

      <Alert kind="error">{error}</Alert>
      <Alert kind="success">{message}</Alert>

      {loading ? (
        <Loading />
      ) : (
        <>
          <div className="grid gap-6 xl:grid-cols-2">
            <TemplateEditor
              editing={editingTemplate}
              onSaved={afterChange}
              onCancelEdit={() => setEditingTemplate(null)}
            />
            <SessionCreator
              templates={templates}
              classes={classes}
              policy={policy}
              onCreated={afterChange}
            />
          </div>

          <Card title={`Templates (${templates.length})`} subtitle="Templates used by a session are frozen; create a copy to change them.">
            {templates.length === 0 ? (
              <Empty>No mock exam templates yet.</Empty>
            ) : (
              <Table head={['Template', 'Penalty', 'Questions', 'Sections', 'Sessions', '']}>
                {templates.map((template) => (
                  <tr key={template.id}>
                    <td className="px-3 py-2">
                      <p className="font-medium text-ink">{template.name}</p>
                      {template.description && <p className="text-xs text-muted">{template.description}</p>}
                    </td>
                    <td className="px-3 py-2">{penaltyLabel(template.wrongPenaltyRatio)}</td>
                    <td className="px-3 py-2">{template.totalQuestions}</td>
                    <td className="px-3 py-2">{template.sections.length}</td>
                    <td className="px-3 py-2">
                      {template.inUse ? (
                        <Badge tone="amber">{template.sessionCount} session(s)</Badge>
                      ) : (
                        <Badge tone="slate">Unused</Badge>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className="btn-ghost px-3 py-1"
                          onClick={() => setEditingTemplate(template)}
                          disabled={busy || template.inUse}
                          title={template.inUse ? 'Templates in use cannot be edited' : undefined}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn-ghost px-3 py-1 text-red-600"
                          onClick={() => void deleteTemplate(template)}
                          disabled={busy || template.inUse}
                          title={template.inUse ? 'Templates in use cannot be deleted' : undefined}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>

          <Card title={`Sessions (${sessions.length})`} subtitle="Open a session to review all student results.">
            {sessions.length === 0 ? (
              <Empty>No mock exam sessions yet.</Empty>
            ) : (
              <Table head={['Session', 'Date', 'Class', 'Template', 'With results', 'Final grade', '']}>
                {sessions.map((session) => (
                  <tr key={session.id}>
                    <td className="px-3 py-2 font-medium text-ink">{session.title}</td>
                    <td className="px-3 py-2">{session.examDate}</td>
                    <td className="px-3 py-2">{session.classroom.name}</td>
                    <td className="px-3 py-2">{session.template.name}</td>
                    <td className="px-3 py-2">{session.participantCount ?? 0}</td>
                    <td className="px-3 py-2">
                      {session.affectsFinalGrade ? (
                        <Badge tone="amber">Affects final grade</Badge>
                      ) : (
                        <Badge tone="slate">Practice only</Badge>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className="btn-ghost px-3 py-1"
                          onClick={() => void viewSession(session.id)}
                          disabled={busy}
                        >
                          View results
                        </button>
                        <button
                          type="button"
                          className="btn-ghost px-3 py-1 text-red-600"
                          onClick={() => void deleteSession(session)}
                          disabled={busy}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>

          {selectedSession && <MockExamSessionDetailCard detail={selectedSession} />}
        </>
      )}
    </div>
  )
}
