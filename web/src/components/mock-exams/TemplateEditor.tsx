import { useEffect, useState, type FormEvent } from 'react'
import { Alert, Badge, Card, Field } from '../ui'
import { api } from '../../lib/api'
import { penaltyLabel } from '../../lib/mockExams'
import type { MockExamPenaltyRatio, MockExamTemplate, MockExamTemplateInput } from '../../types'

interface TemplateEditorProps {
  editing: MockExamTemplate | null
  onSaved: (message: string) => Promise<void>
  onCancelEdit: () => void
}

interface SectionDraft {
  subject: string
  questionCount: string
}

const EMPTY_SECTIONS: SectionDraft[] = [{ subject: '', questionCount: '20' }]

function initialRatio(template: MockExamTemplate | null): MockExamPenaltyRatio {
  if (!template) return 4
  if (template.wrongPenaltyRatio === 0 || template.wrongPenaltyRatio === 3) {
    return template.wrongPenaltyRatio
  }
  return 4
}

function initialSections(template: MockExamTemplate | null): SectionDraft[] {
  if (!template) return EMPTY_SECTIONS.map((section) => ({ ...section }))
  return template.sections.map((section) => ({
    subject: section.subject,
    questionCount: String(section.questionCount)
  }))
}

export function TemplateEditor({ editing, onSaved, onCancelEdit }: Readonly<TemplateEditorProps>) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [ratio, setRatio] = useState<MockExamPenaltyRatio>(4)
  const [sections, setSections] = useState<SectionDraft[]>(EMPTY_SECTIONS)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (editing) {
      setName(editing.name)
      setDescription(editing.description ?? '')
      setRatio(initialRatio(editing))
      setSections(initialSections(editing))
    } else {
      setName('')
      setDescription('')
      setRatio(4)
      setSections(EMPTY_SECTIONS.map((section) => ({ ...section })))
    }
    setError(null)
  }, [editing])

  function updateSection(index: number, patch: Partial<SectionDraft>) {
    setSections((previous) =>
      previous.map((section, position) => (position === index ? { ...section, ...patch } : section))
    )
  }

  function addSection() {
    setSections((previous) => [...previous, { subject: '', questionCount: '20' }])
  }

  function removeSection(index: number) {
    setSections((previous) => previous.filter((_, position) => position !== index))
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const parsedSections = sections.map((section) => ({
      subject: section.subject.trim(),
      questionCount: Number(section.questionCount)
    }))
    if (parsedSections.some((section) => section.subject.length === 0 || section.questionCount < 1)) {
      setError('Every section needs a subject and a positive question count.')
      return
    }
    if (name.trim().length < 2) {
      setError('Template name must be at least 2 characters.')
      return
    }
    const payload: MockExamTemplateInput = {
      name: name.trim(),
      description: description.trim(),
      wrongPenaltyRatio: ratio,
      sections: parsedSections
    }
    setBusy(true)
    try {
      if (editing) {
        await api.mockExams.updateTemplate(editing.id, payload)
        onCancelEdit()
        await onSaved('Template updated.')
      } else {
        await api.mockExams.createTemplate(payload)
        await onSaved('Template created.')
        setName('')
        setDescription('')
        setRatio(4)
        setSections(EMPTY_SECTIONS.map((section) => ({ ...section })))
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the template')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card
      title={editing ? 'Edit template' : 'New mock exam template'}
      subtitle="A template is reusable: define subjects, question counts and the wrong-answer penalty."
      actions={editing ? <Badge tone="amber">Editing</Badge> : undefined}
    >
      <form className="space-y-4" onSubmit={save}>
        {error && <Alert>{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Template name" className="sm:col-span-2">
            <input
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Grade 9 General Mock"
              minLength={2}
              maxLength={80}
              required
            />
          </Field>
          <Field label="Description" hint="Optional" className="sm:col-span-2">
            <input
              className="input"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="e.g. Monthly practice exam"
              maxLength={300}
            />
          </Field>
          <Field label="Wrong answer penalty">
            <select
              className="input"
              value={ratio}
              onChange={(event) => setRatio(Number(event.target.value) as MockExamPenaltyRatio)}
            >
              <option value={0}>0 — no penalty</option>
              <option value={3}>3 — three wrong cancel one correct</option>
              <option value={4}>4 — four wrong cancel one correct</option>
            </select>
          </Field>
          <div className="flex items-end">
            <p className="text-sm text-muted">
              Selected rule: <span className="font-semibold text-ink">{penaltyLabel(ratio)}</span>
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-ink">Sections</p>
            <button type="button" className="btn-ghost px-3 py-1 text-xs" onClick={addSection} disabled={busy}>
              Add section
            </button>
          </div>
          {sections.map((section, index) => (
            <div key={`section-${index}`} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-[1fr_160px_auto] sm:items-end">
              <Field label="Subject">
                <input
                  className="input"
                  value={section.subject}
                  onChange={(event) => updateSection(index, { subject: event.target.value })}
                  placeholder="e.g. Mathematics"
                  required
                />
              </Field>
              <Field label="Question count">
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={200}
                  value={section.questionCount}
                  onChange={(event) => updateSection(index, { questionCount: event.target.value })}
                  required
                />
              </Field>
              <button
                type="button"
                className="btn-ghost px-3 py-2 text-xs text-red-600"
                onClick={() => removeSection(index)}
                disabled={busy || sections.length === 1}
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? 'Saving...' : editing ? 'Save template' : 'Create template'}
          </button>
          {editing && (
            <button type="button" className="btn-ghost" onClick={onCancelEdit} disabled={busy}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </Card>
  )
}
