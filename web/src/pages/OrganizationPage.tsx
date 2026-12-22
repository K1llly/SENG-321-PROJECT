import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Alert, Badge, Card, Field, Loading, Table } from '../components/ui'
import { ApiError, PRESET_UPDATED_EVENT, api } from '../lib/api'
import type { InstitutionPreset, PresetTemplate } from '../types'

type Step = 1 | 2 | 3

interface FormState {
  institutionType: string
  subtype: string
  organizationName: string
  city: string
  contactEmail: string
  contactPhone: string
  academicTerm: string
  passingScore: string
  absenceThreshold: string
}

const EMPTY_FORM: FormState = {
  institutionType: '',
  subtype: '',
  organizationName: '',
  city: '',
  contactEmail: '',
  contactPhone: '',
  academicTerm: '',
  passingScore: '',
  absenceThreshold: ''
}

const STEPS: { step: Step; label: string }[] = [
  { step: 1, label: 'Institution type' },
  { step: 2, label: 'Organization details' },
  { step: 3, label: 'Rules & review' }
]

function unitLabel(unit: string | null | undefined): string {
  if (unit === 'DAYS') return 'days'
  if (unit === 'WEEKS') return 'weeks'
  return ''
}

function absenceText(threshold: number | null, unit: string | null | undefined): string {
  if (threshold === null) return 'No limit'
  return `${threshold} ${unitLabel(unit)}`.trim()
}

function levelsText(levels: string[] | undefined): string {
  if (!levels || levels.length === 0) return 'Set by the institution'
  return levels.join(', ')
}

function formFromPreset(preset: InstitutionPreset): FormState {
  return {
    institutionType: preset.institutionType,
    subtype: preset.subtype ?? '',
    organizationName: preset.organizationName ?? '',
    city: preset.city ?? '',
    contactEmail: preset.contactEmail ?? '',
    contactPhone: preset.contactPhone ?? '',
    academicTerm: preset.academicTerm,
    passingScore: String(preset.passingScore),
    absenceThreshold: preset.absenceThreshold === null ? '' : String(preset.absenceThreshold)
  }
}

export default function OrganizationPage() {
  const [templates, setTemplates] = useState<PresetTemplate[]>([])
  const [preset, setPreset] = useState<InstitutionPreset | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [step, setStep] = useState<Step>(1)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [termTouched, setTermTouched] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    Promise.all([
      api.setup.presets(),
      api.setup.preset().catch((cause) => {
        if (cause instanceof ApiError && cause.status === 404) return null
        throw cause
      })
    ])
      .then(([templateList, saved]) => {
        setTemplates(templateList)
        setPreset(saved)
        if (!saved) setEditing(true)
      })
      .catch((cause) => setError(cause instanceof Error ? cause.message : 'Failed to load the organization'))
      .finally(() => setLoading(false))
  }, [])

  const template = useMemo(
    () => templates.find((item) => item.institutionType === form.institutionType) ?? null,
    [templates, form.institutionType]
  )

  function update(patch: Partial<FormState>) {
    setForm((previous) => ({ ...previous, ...patch }))
  }

  // Picking a type applies its defaults; a subtype from another type is dropped.
  function chooseType(next: PresetTemplate) {
    setForm((previous) => {
      const keepSubtype = next.subtypes?.some((option) => option.value === previous.subtype)
      // Keep a term the manager typed; replace the previous type's default (e.g. "1st term" → "Fall").
      const previousDefault = templates.find((item) => item.institutionType === previous.institutionType)
        ?.defaultAcademicTerm
      const keepTerm = termTouched && previous.academicTerm !== '' && previous.academicTerm !== previousDefault
      return {
        ...previous,
        institutionType: next.institutionType,
        subtype: keepSubtype ? previous.subtype : '',
        academicTerm: keepTerm ? previous.academicTerm : next.defaultAcademicTerm ?? '',
        passingScore: String(next.passingScore),
        absenceThreshold: next.absenceThreshold === null ? '' : String(next.absenceThreshold)
      }
    })
  }

  function startEditing() {
    if (preset) setForm(formFromPreset(preset))
    setTermTouched(true)
    setStep(1)
    setMessage(null)
    setError(null)
    setEditing(true)
  }

  function cancelEditing() {
    setEditing(false)
    setError(null)
  }

  const canContinue =
    step === 1
      ? form.institutionType !== ''
      : step === 2
        ? form.organizationName.trim().length >= 2 && form.academicTerm.trim() !== ''
        : true

  function next(event: FormEvent) {
    event.preventDefault()
    if (step < 3) {
      if (canContinue) setStep((step + 1) as Step)
      return
    }
    void save()
  }

  async function save() {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const saved = await api.setup.savePreset({
        institutionType: form.institutionType,
        academicTerm: form.academicTerm.trim(),
        passingScore: Number(form.passingScore),
        absenceThreshold: form.absenceThreshold === '' ? null : Number(form.absenceThreshold),
        organizationName: form.organizationName.trim(),
        subtype: form.subtype || null,
        city: form.city.trim(),
        contactEmail: form.contactEmail.trim(),
        contactPhone: form.contactPhone.trim()
      })
      setMessage(preset ? 'Organization updated.' : 'Organization created.')
      setPreset(saved)
      setEditing(false)
      window.dispatchEvent(new Event(PRESET_UPDATED_EVENT))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to save the organization')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <Loading />

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-ink">Organization</h1>
          <p className="text-sm text-muted">
            The institution type drives grading, pass criteria, the absence limit and the report name.
          </p>
        </div>
        {preset && !editing && (
          <button type="button" className="btn-ghost" onClick={startEditing}>
            Edit organization
          </button>
        )}
      </div>

      <Alert kind="error">{error}</Alert>
      <Alert kind="success">{message}</Alert>

      {editing ? (
        <Card
          title={preset ? 'Edit organization' : 'Create organization'}
          subtitle={
            preset
              ? 'Changing the type applies its defaults; you can adjust them in the last step.'
              : 'Set up your institution in three steps. You can change everything later.'
          }
        >
          <ol className="mb-6 grid grid-cols-3 gap-2">
            {STEPS.map((item) => {
              const state = item.step === step ? 'current' : item.step < step ? 'done' : 'todo'
              return (
                <li key={item.step} className="min-w-0">
                  <button
                    type="button"
                    className="flex w-full min-w-0 items-center gap-2 text-left disabled:cursor-not-allowed"
                    onClick={() => setStep(item.step)}
                    disabled={item.step > step}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        state === 'current'
                          ? 'bg-primary text-white'
                          : state === 'done'
                            ? 'bg-primary-100 text-primary-700'
                            : 'bg-slate-100 text-muted'
                      }`}
                    >
                      {state === 'done' ? '✓' : item.step}
                    </span>
                    <span
                      className={`hidden truncate text-sm sm:block ${
                        state === 'current' ? 'font-semibold text-ink' : 'text-muted'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                  <span className={`mt-2 block h-1 rounded-full ${item.step <= step ? 'bg-primary' : 'bg-slate-100'}`} />
                </li>
              )
            })}
          </ol>
          <p className="mb-4 text-sm font-semibold text-ink sm:hidden">
            Step {step} of 3 · {STEPS[step - 1].label}
          </p>

          <form className="space-y-6" onSubmit={next}>
            {step === 1 && (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {templates.map((item) => {
                  const selected = item.institutionType === form.institutionType
                  return (
                    <button
                      key={item.institutionType}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => chooseType(item)}
                      className={`flex min-w-0 flex-col gap-2 rounded-2xl border p-4 text-left transition ${
                        selected
                          ? 'border-primary bg-primary-50 ring-2 ring-primary-100'
                          : 'border-line bg-white hover:border-primary hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-ink">{item.label}</span>
                        {selected && <span className="text-sm font-bold text-primary">✓</span>}
                      </span>
                      {item.description && <span className="text-sm text-muted">{item.description}</span>}
                      <span className="mt-auto flex flex-wrap gap-1.5 pt-1">
                        <Badge tone="blue">{item.reportName}</Badge>
                        <Badge>Pass {item.passingScore}</Badge>
                        <Badge>
                          {item.absenceThreshold === null
                            ? 'No absence limit'
                            : `Absence ${absenceText(item.absenceThreshold, item.absenceUnit)}`}
                        </Badge>
                      </span>
                    </button>
                  )
                })}
              </div>
            )}

            {step === 2 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Organization name" className="sm:col-span-2">
                  <input
                    className="input"
                    value={form.organizationName}
                    onChange={(event) => update({ organizationName: event.target.value })}
                    placeholder="e.g. Atatürk Anadolu Lisesi"
                    minLength={2}
                    maxLength={120}
                    required
                    autoFocus
                  />
                </Field>
                <Field label="Institution subtype" hint="Optional">
                  <select className="input" value={form.subtype} onChange={(event) => update({ subtype: event.target.value })}>
                    <option value="">Not specified</option>
                    {(template?.subtypes ?? []).map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="City" hint="Optional">
                  <input
                    className="input"
                    value={form.city}
                    onChange={(event) => update({ city: event.target.value })}
                    placeholder="e.g. İzmir"
                    maxLength={60}
                  />
                </Field>
                <Field label="Academic term" hint={template?.termStructure}>
                  <input
                    className="input"
                    value={form.academicTerm}
                    onChange={(event) => {
                      setTermTouched(true)
                      update({ academicTerm: event.target.value })
                    }}
                    maxLength={60}
                    required
                  />
                </Field>
                <Field label="Contact email" hint="Optional">
                  <input
                    className="input"
                    type="email"
                    value={form.contactEmail}
                    onChange={(event) => update({ contactEmail: event.target.value })}
                    placeholder="info@school.edu.tr"
                    maxLength={120}
                  />
                </Field>
                <Field label="Contact phone" hint="Optional">
                  <input
                    className="input"
                    type="tel"
                    value={form.contactPhone}
                    onChange={(event) => update({ contactPhone: event.target.value })}
                    placeholder="+90 232 000 00 00"
                    maxLength={30}
                  />
                </Field>
              </div>
            )}

            {step === 3 && template && (
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Passing score" hint={`Preset: ${template.passingScore}`}>
                      <input
                        className="input"
                        type="number"
                        min={0}
                        max={100}
                        value={form.passingScore}
                        onChange={(event) => update({ passingScore: event.target.value })}
                        required
                      />
                    </Field>
                    <Field
                      label={`Absence limit${template.absenceUnit ? ` (${unitLabel(template.absenceUnit)})` : ''}`}
                      hint="Leave empty for no limit"
                    >
                      <input
                        className="input"
                        type="number"
                        min={0}
                        value={form.absenceThreshold}
                        onChange={(event) => update({ absenceThreshold: event.target.value })}
                      />
                    </Field>
                  </div>
                  {template.absenceRule && <Alert kind="info">{template.absenceRule}</Alert>}
                  <SuggestedWeights template={template} />
                </div>

                <dl className="space-y-2 rounded-2xl border border-line bg-page p-4 text-sm">
                  <SummaryRow label="Organization">{form.organizationName.trim() || '—'}</SummaryRow>
                  <SummaryRow label="Type">{template.label}</SummaryRow>
                  <SummaryRow label="Subtype">
                    {template.subtypes?.find((option) => option.value === form.subtype)?.label ?? '—'}
                  </SummaryRow>
                  <SummaryRow label="City">{form.city.trim() || '—'}</SummaryRow>
                  <SummaryRow label="Academic term">{form.academicTerm.trim()}</SummaryRow>
                  <SummaryRow label="Grade levels">{levelsText(template.gradeLevels)}</SummaryRow>
                  <SummaryRow label="Grading">
                    {template.gradingSystem} · {template.gradeScale}
                  </SummaryRow>
                  <SummaryRow label="Report">{template.reportName}</SummaryRow>
                </dl>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <div className="flex gap-2">
                {step > 1 && (
                  <button type="button" className="btn-ghost" onClick={() => setStep((step - 1) as Step)}>
                    ← Back
                  </button>
                )}
                {preset && (
                  <button type="button" className="btn-ghost" onClick={cancelEditing}>
                    Cancel
                  </button>
                )}
              </div>
              <button type="submit" className="btn-primary" disabled={!canContinue || busy}>
                {step < 3 ? 'Continue →' : busy ? 'Saving…' : preset ? 'Save changes' : 'Create organization'}
              </button>
            </div>
          </form>
        </Card>
      ) : (
        preset && <OrganizationProfile preset={preset} />
      )}
    </div>
  )
}

function OrganizationProfile({ preset }: { preset: InstitutionPreset }) {
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
      <div className="min-w-0 space-y-6">
        {!preset.organizationName && (
          <Alert kind="info">
            This institution was set up before organization profiles existed. Use “Edit organization” to add its name.
          </Alert>
        )}
        <Card
          title={preset.organizationName ?? 'Unnamed organization'}
          subtitle={[preset.institutionLabel ?? preset.institutionType, preset.subtypeLabel].filter(Boolean).join(' · ')}
        >
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <ProfileItem label="City">{preset.city || '—'}</ProfileItem>
            <ProfileItem label="Academic term">{preset.academicTerm}</ProfileItem>
            <ProfileItem label="Contact email">{preset.contactEmail || '—'}</ProfileItem>
            <ProfileItem label="Contact phone">{preset.contactPhone || '—'}</ProfileItem>
            <ProfileItem label="Grade levels">{levelsText(preset.gradeLevels)}</ProfileItem>
            <ProfileItem label="Term structure">{preset.termStructure ?? '—'}</ProfileItem>
          </dl>
        </Card>

        <Card title="Academic rules" subtitle="Used by grade entry, report cards and the absence counter.">
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <ProfileItem label="Grading system">{preset.gradingSystem ?? '—'}</ProfileItem>
            <ProfileItem label="Grade scale">{preset.gradeScale ?? '—'}</ProfileItem>
            <ProfileItem label="Passing score">{preset.passingScore}</ProfileItem>
            <ProfileItem label="Absence limit">{absenceText(preset.absenceThreshold, preset.absenceUnit)}</ProfileItem>
            <ProfileItem label="Report name">{preset.reportName ?? '—'}</ProfileItem>
          </dl>
          {preset.absenceRule && <p className="mt-4 text-sm text-muted">{preset.absenceRule}</p>}
        </Card>
      </div>

      <div className="min-w-0 space-y-6">
        <Card title="Suggested exam weights" subtitle="Teachers start from these on each course.">
          <Table head={['Exam', 'Weight']}>
            {(preset.suggestedExamWeights ?? []).map((weight) => (
              <tr key={weight.examType}>
                <td className="px-3 py-2 font-medium text-ink">{weight.examType}</td>
                <td className="px-3 py-2">{weight.weightPercentage}%</td>
              </tr>
            ))}
          </Table>
        </Card>
        {preset.letterGrades && preset.letterGrades.length > 0 && (
          <Card title="Letter grades" subtitle="4.00 scale">
            <Table head={['Letter', 'From', 'Coefficient']}>
              {preset.letterGrades.map((grade) => (
                <tr key={grade.letter}>
                  <td className="px-3 py-2 font-medium text-ink">{grade.letter}</td>
                  <td className="px-3 py-2">{grade.minScore}</td>
                  <td className="px-3 py-2">{grade.coefficient.toFixed(2)}</td>
                </tr>
              ))}
            </Table>
          </Card>
        )}
      </div>
    </div>
  )
}

function SuggestedWeights({ template }: { template: PresetTemplate }) {
  return (
    <div>
      <p className="label">Suggested exam weights</p>
      <div className="flex flex-wrap gap-1.5">
        {template.suggestedExamWeights.map((weight) => (
          <Badge key={weight.examType} tone="blue">
            {weight.examType} {weight.weightPercentage}%
          </Badge>
        ))}
      </div>
      {template.letterGrades && template.letterGrades.length > 0 && (
        <p className="mt-2 text-xs text-muted">
          Letter grades: {template.letterGrades.map((grade) => `${grade.letter} ≥ ${grade.minScore}`).join(' · ')}
        </p>
      )}
    </div>
  )
}

function SummaryRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-right font-semibold text-ink">{children}</dd>
    </div>
  )
}

function ProfileItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted">{label}</dt>
      <dd className="break-words font-semibold text-ink">{children}</dd>
    </div>
  )
}
