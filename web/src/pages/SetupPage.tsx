import { useEffect, useState, type FormEvent } from 'react'
import { Alert, Card, Field } from '../components/ui'
import { ApiError, api } from '../lib/api'
import type { InstitutionPreset, PresetTemplate } from '../types'

export default function SetupPage() {
  const [templates, setTemplates] = useState<PresetTemplate[]>([])
  const [preset, setPreset] = useState<InstitutionPreset | null>(null)
  const [institutionType, setInstitutionType] = useState('COURSES')
  const [academicTerm, setAcademicTerm] = useState('2026-2027 Fall')
  const [passingScore, setPassingScore] = useState('50')
  const [absenceThreshold, setAbsenceThreshold] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.setup.presets().then(setTemplates).catch(() => undefined)
    api.setup
      .preset()
      .then((saved) => {
        setPreset(saved)
        setInstitutionType(saved.institutionType)
        setAcademicTerm(saved.academicTerm)
        setPassingScore(String(saved.passingScore))
        setAbsenceThreshold(saved.absenceThreshold === null ? '' : String(saved.absenceThreshold))
      })
      .catch((cause) => {
        if (!(cause instanceof ApiError) || cause.status !== 404) {
          setError(cause instanceof Error ? cause.message : 'Failed to load the preset')
        }
      })
  }, [])

  async function save(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const saved = await api.setup.savePreset({
        institutionType,
        academicTerm,
        passingScore: Number(passingScore),
        absenceThreshold: absenceThreshold === '' ? null : Number(absenceThreshold)
      })
      setPreset(saved)
      setMessage('Institution preset saved.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to save the preset')
    } finally {
      setBusy(false)
    }
  }

  const types = templates.length > 0 ? templates : null
  const labelFor = (type: string) => types?.find((template) => template.institutionType === type)?.label ?? type
  const typeOptions = types?.map((template) => template.institutionType) ?? [
    'COURSES',
    'PRIMARY_SCHOOL',
    'MIDDLE_SCHOOL',
    'HIGH_SCHOOL',
    'UNIVERSITY'
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Institution Setup</h1>
        <p className="text-sm text-muted">The institution preset drives grading, pass criteria and menu visibility.</p>
      </div>

      <Alert kind="error">{error}</Alert>
      <Alert kind="success">{message}</Alert>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <Card title="Preset">
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={save}>
            <Field label="Institution type">
              <select className="input" value={institutionType} onChange={(event) => setInstitutionType(event.target.value)}>
                {typeOptions.map((type) => (
                  <option key={type} value={type}>
                    {labelFor(type)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Academic term">
              <input className="input" value={academicTerm} onChange={(event) => setAcademicTerm(event.target.value)} required />
            </Field>
            <Field label="Passing score">
              <input
                className="input"
                type="number"
                min={0}
                max={100}
                value={passingScore}
                onChange={(event) => setPassingScore(event.target.value)}
                required
              />
            </Field>
            <Field label="Absence threshold (optional)">
              <input
                className="input"
                type="number"
                min={0}
                value={absenceThreshold}
                onChange={(event) => setAbsenceThreshold(event.target.value)}
              />
            </Field>
            <div className="sm:col-span-2">
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Saving…' : 'Save preset'}
              </button>
            </div>
          </form>
        </Card>

        <Card title="Active preset" subtitle="Read back from the API.">
          {preset ? (
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Type</dt>
                <dd className="font-semibold text-ink">{preset.institutionType}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Grading system</dt>
                <dd className="font-semibold text-ink">{preset.gradingSystem ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Report name</dt>
                <dd className="font-semibold text-ink">{preset.reportName ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Passing score</dt>
                <dd className="font-semibold text-ink">{preset.passingScore}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-muted">No preset configured yet.</p>
          )}
        </Card>
      </div>
    </div>
  )
}
