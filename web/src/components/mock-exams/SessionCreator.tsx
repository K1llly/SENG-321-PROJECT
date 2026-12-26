import { useState, type FormEvent } from 'react'
import { Alert, Card, Empty, Field } from '../ui'
import { api } from '../../lib/api'
import { todayIso } from '../../lib/mockExams'
import type { ClassRoom, MockExamPolicy, MockExamTemplate } from '../../types'

interface SessionCreatorProps {
  templates: MockExamTemplate[]
  classes: ClassRoom[]
  policy: MockExamPolicy | null
  onCreated: (message: string) => Promise<void>
}

export function SessionCreator({ templates, classes, policy, onCreated }: Readonly<SessionCreatorProps>) {
  const [templateId, setTemplateId] = useState('')
  const [classroomId, setClassroomId] = useState('')
  const [title, setTitle] = useState('')
  const [examDate, setExamDate] = useState(todayIso())
  const [affectsFinalGrade, setAffectsFinalGrade] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const impactAllowed = policy?.affectsFinalGradeAllowed === true

  async function create(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await api.mockExams.createSession({
        templateId,
        classroomId,
        title: title.trim(),
        examDate,
        affectsFinalGrade: impactAllowed && affectsFinalGrade
      })
      await onCreated('Mock exam session created.')
      setTitle('')
      setAffectsFinalGrade(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the session')
    } finally {
      setBusy(false)
    }
  }

  if (templates.length === 0 || classes.length === 0) {
    return (
      <Card title="New mock exam session" subtitle="Apply a saved template to a class.">
        <Empty>Create a template and at least one class before opening a session.</Empty>
      </Card>
    )
  }

  return (
    <Card title="New mock exam session" subtitle="Apply a saved template to a class; question counts come from the template.">
      <form className="space-y-4" onSubmit={create}>
        {error && <Alert>{error}</Alert>}
        <Field label="Title">
          <input
            className="input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. November Mock Exam"
            minLength={2}
            maxLength={80}
            required
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Template">
            <select className="input" value={templateId} onChange={(event) => setTemplateId(event.target.value)} required>
              <option value="">Select...</option>
              {templates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name} ({template.totalQuestions} questions)
                </option>
              ))}
            </select>
          </Field>
          <Field label="Class">
            <select className="input" value={classroomId} onChange={(event) => setClassroomId(event.target.value)} required>
              <option value="">Select...</option>
              {classes.map((classroom) => (
                <option key={classroom.id} value={classroom.id}>
                  {classroom.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Exam date">
            <input
              className="input"
              type="date"
              value={examDate}
              onChange={(event) => setExamDate(event.target.value)}
              required
            />
          </Field>
          <div className="space-y-2">
            <label className="flex items-center gap-2 pt-6 text-sm text-ink">
              <input
                type="checkbox"
                checked={impactAllowed && affectsFinalGrade}
                onChange={(event) => setAffectsFinalGrade(event.target.checked)}
                disabled={!impactAllowed || busy}
              />
              {' '}Count this exam towards the final grade
            </label>
            {policy && !policy.affectsFinalGradeAllowed && (
              <p className="text-xs text-muted">{policy.reason ?? 'This institution does not allow mock exams to affect final grades.'}</p>
            )}
          </div>
        </div>
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? 'Creating...' : 'Create session'}
        </button>
      </form>
    </Card>
  )
}
