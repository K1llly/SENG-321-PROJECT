import { useEffect, useState, type FormEvent } from 'react'
import { Alert, Card, Field } from '../ui'
import { api } from '../../lib/api'
import { previewScore } from '../../lib/mockExams'
import type { MockExamSessionDetail, MockExamStudentResultRow } from '../../types'

interface TeacherResultFormProps {
  session: MockExamSessionDetail
  student: MockExamStudentResultRow
  onSaved: (message: string) => Promise<void>
}

interface AnswerDraft {
  correct: string
  wrong: string
}

function initialAnswers(student: MockExamStudentResultRow): Record<string, AnswerDraft> {
  const answers: Record<string, AnswerDraft> = {}
  for (const section of student.sections) {
    answers[section.sectionId] = {
      correct: section.correct === null ? '' : String(section.correct),
      wrong: section.wrong === null ? '' : String(section.wrong)
    }
  }
  return answers
}

export function TeacherResultForm({ session, student, onSaved }: Readonly<TeacherResultFormProps>) {
  const [answers, setAnswers] = useState<Record<string, AnswerDraft>>(() => initialAnswers(student))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ratio = session.template.wrongPenaltyRatio

  useEffect(() => {
    setAnswers(initialAnswers(student))
    setError(null)
  }, [student])

  function update(sectionId: string, patch: Partial<AnswerDraft>) {
    setAnswers((previous) => ({
      ...previous,
      [sectionId]: { ...(previous[sectionId] ?? { correct: '', wrong: '' }), ...patch }
    }))
  }

  const rows = session.sections.map((section) => {
    const draft = answers[section.id] ?? { correct: '', wrong: '' }
    const correctText = draft.correct.trim()
    const wrongText = draft.wrong.trim()
    const entered = correctText !== '' || wrongText !== ''
    const correct = correctText === '' ? 0 : Number(correctText)
    const wrong = wrongText === '' ? 0 : Number(wrongText)
    const preview = entered ? previewScore(section.questionCount, correct, wrong, ratio) : null
    return { section, draft, entered, correct, wrong, preview }
  })
  const invalid = rows.some((row) => row.entered && !(row.preview?.valid ?? false))

  async function save(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (invalid) {
      setError('Correct + wrong cannot exceed the question count and cannot be negative.')
      return
    }
    const enteredRows = rows.filter((row) => row.entered)
    if (enteredRows.length === 0) {
      setError('Enter at least one section result.')
      return
    }
    setBusy(true)
    try {
      await api.mockExams.saveResults(session.id, {
        results: [
          {
            studentId: student.studentId,
            sections: enteredRows.map((row) => ({
              sectionId: row.section.id,
              correct: row.correct,
              wrong: row.wrong
            }))
          }
        ]
      })
      await onSaved('Results saved.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save results')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card
      title={`Enter results - ${student.fullName}`}
      subtitle="Enter correct and wrong counts; blank and net are calculated automatically (correct - wrong / penalty)."
    >
      <form className="space-y-4" onSubmit={save}>
        {error && <Alert>{error}</Alert>}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-3 py-2">Subject</th>
                <th className="px-3 py-2">Questions</th>
                <th className="px-3 py-2">Correct</th>
                <th className="px-3 py-2">Wrong</th>
                <th className="px-3 py-2">Blank</th>
                <th className="px-3 py-2">Net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(({ section, draft, preview }) => (
                <tr key={section.id}>
                  <td className="px-3 py-2 font-medium text-ink">{section.subject}</td>
                  <td className="px-3 py-2">{section.questionCount}</td>
                  <td className="px-3 py-2">
                    <Field label="Correct">
                      <input
                        className="input w-24"
                        type="number"
                        min={0}
                        max={section.questionCount}
                        value={draft.correct}
                        onChange={(event) => update(section.id, { correct: event.target.value })}
                        aria-label={`${section.subject} correct`}
                        placeholder="0"
                      />
                    </Field>
                  </td>
                  <td className="px-3 py-2">
                    <Field label="Wrong">
                      <input
                        className="input w-24"
                        type="number"
                        min={0}
                        max={section.questionCount}
                        value={draft.wrong}
                        onChange={(event) => update(section.id, { wrong: event.target.value })}
                        aria-label={`${section.subject} wrong`}
                        placeholder="0"
                      />
                    </Field>
                  </td>
                  <td className={`px-3 py-2 ${preview && !preview.valid ? 'text-red-600' : ''}`}>
                    {preview ? (preview.valid ? preview.blank : 'invalid') : '-'}
                  </td>
                  <td className={`px-3 py-2 font-semibold ${preview && !preview.valid ? 'text-red-600' : ''}`}>
                    {preview ? (preview.valid ? preview.net.toFixed(2) : 'invalid') : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="submit" className="btn-primary" disabled={busy || invalid}>
          {busy ? 'Saving...' : 'Save results'}
        </button>
      </form>
    </Card>
  )
}
