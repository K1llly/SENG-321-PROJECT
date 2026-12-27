import { useCallback, useEffect, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Alert, Badge, Card, Empty, Field, Loading, StatCard, Table } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { ClassRoom, Course, ExamConfig, GradeScale, LetterGrade, ReportCard, ReportStatus } from '../types'

const DEFAULT_WEIGHTS: ExamConfig[] = [
  { examType: 'MIDTERM', weightPercentage: 40 },
  { examType: 'FINAL', weightPercentage: 60 }
]
const DEFAULT_SCALE: GradeScale = { passingScore: 50, letterGrades: [] }

interface StudentOption {
  id: string
  fullName: string
  username: string
}

function sortLetterGrades(grades: LetterGrade[]): LetterGrade[] {
  return [...grades].sort((left, right) => Number(right.minScore) - Number(left.minScore))
}

function statusTone(status: ReportStatus): 'green' | 'red' | 'amber' {
  if (status === 'PASSED') return 'green'
  if (status === 'FAILED') return 'red'
  return 'amber'
}

function studentOptions(enrollments: Array<{ studentId: string; student?: { fullName: string; username: string } }>): StudentOption[] {
  return enrollments.map((enrollment) => ({
    id: enrollment.studentId,
    fullName: enrollment.student?.fullName ?? enrollment.studentId,
    username: enrollment.student?.username ?? ''
  }))
}

interface ComboboxOption {
  value: string
  label: string
  description?: string
}

function SearchableSelect({
  id,
  label,
  options,
  value,
  onChange,
  placeholder,
  emptyText = 'No results found',
  disabled = false
}: {
  id: string
  label: string
  options: ComboboxOption[]
  value: string
  onChange: (value: string) => void
  placeholder: string
  emptyText?: string
  disabled?: boolean
}) {
  const selected = options.find((option) => option.value === value) ?? null
  const selectedLabel = selected?.label ?? value
  const [query, setQuery] = useState(selectedLabel)
  const [open, setOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(0)
  const listboxId = `${id}-listbox`

  useEffect(() => {
    setQuery(selectedLabel)
  }, [selectedLabel])

  useEffect(() => {
    if (disabled) setOpen(false)
  }, [disabled])

  const typed = open && query !== selectedLabel ? query.trim().toLowerCase() : ''
  const filtered =
    typed === ''
      ? options
      : options.filter(
          (option) =>
            option.label.toLowerCase().includes(typed) ||
            (option.description?.toLowerCase().includes(typed) ?? false)
        )
  const activeIndex = Math.min(highlighted, Math.max(filtered.length - 1, 0))

  function openList() {
    if (disabled) return
    setOpen(true)
    const selectedIndex = options.findIndex((option) => option.value === value)
    setHighlighted(selectedIndex >= 0 ? selectedIndex : 0)
  }

  function choose(option: ComboboxOption) {
    onChange(option.value)
    setQuery(option.label)
    setOpen(false)
    setHighlighted(0)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (disabled) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) {
        openList()
      } else {
        setHighlighted((current) => Math.min(current + 1, filtered.length - 1))
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (open) {
        setHighlighted((current) => Math.max(current - 1, 0))
      }
    } else if (event.key === 'Enter' && open) {
      event.preventDefault()
      const option = filtered[activeIndex]
      if (option) choose(option)
    } else if (event.key === 'Escape') {
      setOpen(false)
      setQuery(selectedLabel)
    }
  }

  return (
    <div className="block">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={
            open && filtered[activeIndex] ? `${listboxId}-option-${activeIndex}` : undefined
          }
          autoComplete="off"
          className="input pr-8"
          value={query}
          disabled={disabled}
          onFocus={openList}
          onClick={openList}
          onBlur={() => {
            setOpen(false)
            setQuery(selectedLabel)
          }}
          onChange={(event) => {
            if (disabled) return
            setQuery(event.target.value)
            setOpen(true)
            setHighlighted(0)
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          required
        />
        <svg
          viewBox="0 0 20 20"
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          aria-hidden
        >
          <path d="M5 7l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {open && !disabled && (
          <ul
            id={listboxId}
            role="listbox"
            className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-line bg-white py-1 shadow-lg"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-2 text-sm text-muted">{emptyText}</li>
            ) : (
              filtered.map((option, index) => (
                <li
                  key={`${option.value}-${index}`}
                  id={`${listboxId}-option-${index}`}
                  role="option"
                  tabIndex={-1}
                  aria-selected={option.value === value}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(option)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      choose(option)
                    }
                  }}
                  onMouseEnter={() => setHighlighted(index)}
                  className={`cursor-pointer px-3 py-2 text-sm ${
                    index === activeIndex ? 'bg-primary-50 text-primary-700' : 'text-ink'
                  }`}
                >
                  <span className="block font-medium">{option.label}</span>
                  {option.description && (
                    <span className="block text-xs text-muted">{option.description}</span>
                  )}
                </li>
              ))
            )}
          </ul>
        )}
      </div>
    </div>
  )
}

export default function GradesAnalysisPage() {
  const { user } = useAuth()
  const isManager = user?.role === 'MANAGER'
  const [classes, setClasses] = useState<ClassRoom[]>([])
  const [classId, setClassId] = useState('')
  const [courses, setCourses] = useState<Course[]>([])
  const [students, setStudents] = useState<StudentOption[]>([])
  const [courseId, setCourseId] = useState('')
  const [studentId, setStudentId] = useState('')
  const [weights, setWeights] = useState<ExamConfig[]>(DEFAULT_WEIGHTS)
  const [weightsConfigured, setWeightsConfigured] = useState(false)
  const [examName, setExamName] = useState('MIDTERM')
  const [score, setScore] = useState('80')
  const [makeUp, setMakeUp] = useState(false)
  const [gradeScale, setGradeScale] = useState<GradeScale>(DEFAULT_SCALE)
  const [report, setReport] = useState<ReportCard | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [scaleBusy, setScaleBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    api.classes
      .list()
      .then((classList) => {
        setClasses(classList)
        setClassId(classList[0]?.id ?? '')
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : 'Failed to load classes')
      })
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    api.grading
      .gradeScale()
      .then((scale) => {
        setGradeScale({
          passingScore: scale.passingScore,
          letterGrades: sortLetterGrades(scale.letterGrades ?? [])
        })
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : 'Failed to load the grade scale')
      })
  }, [])

  const loadClass = useCallback(async (selectedClassId: string) => {
    if (!selectedClassId) {
      setCourses([])
      setStudents([])
      setCourseId('')
      setStudentId('')
      return
    }
    try {
      const detail = await api.classes.get(selectedClassId)
      const filteredCourses = detail.courses.filter(
        (course) =>
          isManager ||
          (course.teachers ?? []).some((assignment) => assignment.teacherId === user?.id)
      )
      const options = studentOptions(detail.enrollments)
      setCourses(filteredCourses)
      setStudents(options)
      setCourseId(filteredCourses[0]?.id ?? '')
      setStudentId(options[0]?.id ?? '')
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load the class')
    }
  }, [isManager, user?.id])

  useEffect(() => {
    void loadClass(classId)
  }, [classId, loadClass])

  const loadConfig = useCallback(async (selectedCourseId: string) => {
    if (!selectedCourseId) {
      setWeights(DEFAULT_WEIGHTS)
      setWeightsConfigured(false)
      return
    }
    try {
      const config = await api.courses.examConfig(selectedCourseId)
      setWeights(config.length > 0 ? config : DEFAULT_WEIGHTS)
      setWeightsConfigured(config.length > 0)
      const firstType = config.find((item) => item.examType !== 'MAKEUP')?.examType
      if (firstType) setExamName(firstType)
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load exam weights')
    }
  }, [])

  useEffect(() => {
    void loadConfig(courseId)
  }, [courseId, loadConfig])

  const loadReport = useCallback(async (selectedStudentId: string) => {
    if (!selectedStudentId) {
      setReport(null)
      return
    }
    try {
      setReport(await api.reportCard(selectedStudentId, false))
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load the report card')
    }
  }, [])

  useEffect(() => {
    void loadReport(studentId)
  }, [studentId, loadReport])

  function updateWeight(index: number, patch: Partial<ExamConfig>) {
    setWeights((previous) =>
      previous.map((weight, position) => (position === index ? { ...weight, ...patch } : weight))
    )
  }

  function updateLetterGrade(index: number, patch: Partial<LetterGrade>) {
    setGradeScale((previous) => ({
      ...previous,
      letterGrades: previous.letterGrades.map((grade, position) =>
        position === index ? { ...grade, ...patch } : grade
      )
    }))
  }

  async function saveWeights(event: FormEvent) {
    event.preventDefault()
    if (!courseId || isManager) return
    if (weights.some((weight) => weight.examType.trim() === '')) {
      setError('Every exam needs a name.')
      return
    }
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await api.courses.saveExamConfig(courseId, weights)
      setMessage('Exam weights saved.')
      await loadConfig(courseId)
      await loadReport(studentId)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to save exam weights')
    } finally {
      setBusy(false)
    }
  }

  async function saveGrade(event: FormEvent) {
    event.preventDefault()
    if (isManager || !courseId || !studentId) return
    const selectedExam = makeUp ? 'FINAL' : examName.trim()
    if (!selectedExam) {
      setError('Exam name is required.')
      return
    }
    const value = Number(score)
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      setError('Score must be between 0 and 100.')
      return
    }
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await api.grades.enter(studentId, {
        courseId,
        examType: selectedExam,
        score: value,
        isMakeUp: makeUp
      })
      setMessage('Grade saved.')
      await loadReport(studentId)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to save the grade')
    } finally {
      setBusy(false)
    }
  }

  async function saveGradeScale(event: FormEvent) {
    event.preventDefault()
    if (!isManager) return
    const passingScore = Number(gradeScale.passingScore)
    if (!Number.isFinite(passingScore) || passingScore < 0 || passingScore > 100) {
      setError('Passing score must be between 0 and 100.')
      return
    }
    const letterGrades = gradeScale.letterGrades.map((grade) => ({
      ...grade,
      letter: grade.letter.trim().toUpperCase(),
      minScore: Number(grade.minScore)
    }))
    if (letterGrades.some((grade) => grade.letter === '')) {
      setError('Every letter grade needs a letter.')
      return
    }
    if (letterGrades.some((grade) => !Number.isFinite(grade.minScore) || grade.minScore < 0 || grade.minScore > 100)) {
      setError('Letter-grade minimum scores must be between 0 and 100.')
      return
    }
    const uniqueLetters = new Set(letterGrades.map((grade) => grade.letter))
    if (uniqueLetters.size !== letterGrades.length) {
      setError('Letter grades must be unique.')
      return
    }
    const uniqueThresholds = new Set(letterGrades.map((grade) => grade.minScore))
    if (uniqueThresholds.size !== letterGrades.length) {
      setError('Letter-grade minimum scores must be unique.')
      return
    }
    setScaleBusy(true)
    setError(null)
    setMessage(null)
    try {
      const saved = await api.grading.saveGradeScale({ passingScore, letterGrades })
      setGradeScale({
        passingScore: saved.passingScore,
        letterGrades: sortLetterGrades(saved.letterGrades ?? [])
      })
      setMessage('Grade scale saved.')
      await loadReport(studentId)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to save the grade scale')
    } finally {
      setScaleBusy(false)
    }
  }

  const totalWeight = weights.reduce((sum, weight) => sum + Number(weight.weightPercentage || 0), 0)
  const configuredTypes = Array.from(
    new Set(weights.map((weight) => weight.examType.trim().toUpperCase()))
  ).filter((type) => type !== '' && type !== 'MAKEUP')
  const gradeTypes = configuredTypes.length > 0 ? configuredTypes : ['MIDTERM', 'FINAL']
  const selectedStudent = students.find((student) => student.id === studentId) ?? null

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Grades &amp; Report Analysis</h1>
        <p className="text-sm text-muted">
          {isManager
            ? 'Select a class, course and student to review the report card and exam weights.'
            : 'Select a class, course and student to set grade weights, enter grades in the 0-100 range and review the report card.'}
        </p>
      </div>

      <Alert kind="error">{error}</Alert>
      <Alert kind="success">{message}</Alert>

      <Card title="Student and course selection" subtitle="Select a class, course and student.">
        {loading ? (
          <Loading />
        ) : classes.length === 0 ? (
          <Empty>No classes available.</Empty>
        ) : (
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Class">
              <select className="input" value={classId} onChange={(event) => setClassId(event.target.value)}>
                {classes.map((classroom) => (
                  <option key={classroom.id} value={classroom.id}>
                    {classroom.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Course">
              <select className="input" value={courseId} onChange={(event) => setCourseId(event.target.value)}>
                <option value="">Select a course...</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Student">
              <select className="input" value={studentId} onChange={(event) => setStudentId(event.target.value)}>
                <option value="">Select a student...</option>
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.fullName}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}
      </Card>

      <Card
        title="Pass/fail and letter grade scale"
        subtitle="Set the passing score and the minimum score for each letter grade. Averages at or above the passing score pass; letter intervals apply from the highest boundary down."
      >
        {!isManager && <Alert kind="info">Read-only: only a manager can change the grade scale.</Alert>}
        <form className="space-y-4" onSubmit={saveGradeScale}>
          <div className="grid gap-3 sm:grid-cols-[220px_1fr] sm:items-end">
            <Field label="Passing score (0-100)" hint="Minimum course average required to pass.">
              <input
                className="input"
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={gradeScale.passingScore}
                onChange={(event) =>
                  setGradeScale((previous) => ({ ...previous, passingScore: Number(event.target.value) }))
                }
                disabled={!isManager}
                required
              />
            </Field>
          </div>

          {gradeScale.letterGrades.length === 0 ? (
            <p className="text-sm text-muted">No letter grade intervals configured yet.</p>
          ) : (
            <div className="space-y-3">
              {gradeScale.letterGrades.map((grade, index) => (
                <div key={index} className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
                  <Field label="Letter">
                    <input
                      className="input"
                      value={grade.letter}
                      onChange={(event) => updateLetterGrade(index, { letter: event.target.value })}
                      placeholder="e.g. AA"
                      maxLength={10}
                      disabled={!isManager}
                      required
                    />
                  </Field>
                  <Field label="Minimum score (0-100)">
                    <input
                      className="input"
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      value={grade.minScore}
                      onChange={(event) => updateLetterGrade(index, { minScore: Number(event.target.value) })}
                      disabled={!isManager}
                      required
                    />
                  </Field>
                  {isManager && (
                    <button
                      type="button"
                      className="btn-ghost text-xs text-red-600"
                      onClick={() =>
                        setGradeScale((previous) => ({
                          ...previous,
                          letterGrades: previous.letterGrades.filter((_, position) => position !== index)
                        }))
                      }
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {isManager && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="btn-ghost"
                onClick={() =>
                  setGradeScale((previous) => ({
                    ...previous,
                    letterGrades: [
                      ...previous.letterGrades,
                      { letter: '', minScore: 0, coefficient: 0 }
                    ]
                  }))
                }
              >
                Add letter grade
              </button>
              <button type="submit" className="btn-primary" disabled={scaleBusy}>
                Save grade scale
              </button>
            </div>
          )}
        </form>
      </Card>

      {courseId && isManager && (
        <Card
          title="Exam weights"
          subtitle="Read-only: the assigned teacher manages the weights for this course."
        >
          {weightsConfigured ? (
            <Table head={['Exam', 'Weight %']}>
              {weights.map((weight, index) => (
                <tr key={index}>
                  <td className="px-3 py-2 font-medium text-ink">{weight.examType}</td>
                  <td className="px-3 py-2">{weight.weightPercentage}%</td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No exam weights configured yet.</Empty>
          )}
        </Card>
      )}

      {courseId && !isManager && (
        <Card title="Exam weights (grade range)" subtitle="Type any exam name; weights must add up to 100% and scores use the 0-100 range.">
          <form className="space-y-3" onSubmit={saveWeights}>
            {weights.map((weight, index) => (
              <div key={index} className="grid gap-3 sm:grid-cols-[1fr_130px_auto] sm:items-end">
                <Field label="Exam name">
                  <input
                    className="input"
                    value={weight.examType}
                    onChange={(event) => updateWeight(index, { examType: event.target.value })}
                    placeholder="e.g. MIDTERM, QUIZ 1"
                    maxLength={60}
                    required
                  />
                </Field>
                <Field label="Weight %">
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={100}
                    value={weight.weightPercentage}
                    onChange={(event) => updateWeight(index, { weightPercentage: Number(event.target.value) })}
                  />
                </Field>
                <button
                  type="button"
                  className="btn-ghost text-xs text-red-600"
                  onClick={() => setWeights((previous) => previous.filter((_, position) => position !== index))}
                  disabled={weights.length === 1}
                >
                  Remove
                </button>
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setWeights((previous) => [...previous, { examType: '', weightPercentage: 0 }])}
              >
                Add exam
              </button>
              <span className={totalWeight === 100 ? 'text-sm text-muted' : 'text-sm font-semibold text-danger'}>
                Total: {totalWeight}% (must be 100)
              </span>
              <button type="submit" className="btn-primary" disabled={busy}>
                Save weights
              </button>
            </div>
          </form>
        </Card>
      )}

      {courseId && studentId && !isManager && (
        <Card title="Grade entry" subtitle="Score range: 0-100. A make-up score overrides the FINAL score.">
          <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 xl:items-end" onSubmit={saveGrade}>
            <SearchableSelect
              id="grade-entry-student"
              label="Student"
              options={students.map((student) => ({
                value: student.id,
                label: student.fullName,
                description: student.username || undefined
              }))}
              value={studentId}
              onChange={setStudentId}
              placeholder="Search by student name..."
              emptyText="No students found"
            />
            <SearchableSelect
              id="grade-entry-exam"
              label="Exam name"
              options={gradeTypes.map((type) => ({ value: type, label: type }))}
              value={makeUp ? 'FINAL' : examName}
              onChange={setExamName}
              placeholder="Search exam name..."
              emptyText="No exams found"
              disabled={makeUp}
            />
            <Field label="Score (0-100)">
              <input
                className="input"
                type="number"
                min={0}
                max={100}
                value={score}
                onChange={(event) => setScore(event.target.value)}
                required
              />
            </Field>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="flex items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={makeUp}
                  onChange={(event) => {
                    setMakeUp(event.target.checked)
                    if (event.target.checked) setExamName('FINAL')
                  }}
                />
                {' '}Make-up (FINAL)
              </label>
              <button type="submit" className="btn-primary" disabled={busy}>
                Save grade
              </button>
            </div>
          </form>
        </Card>
      )}

      {studentId && report && (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Student" value={selectedStudent?.fullName ?? studentId} />
            <StatCard
              label="Overall average"
              value={report.finalAverage === undefined ? '-' : report.finalAverage.toFixed(2)}
            />
            <StatCard label="Letter grade" value={report.finalLetterGrade ?? '-'} />
            <StatCard
              label="Status"
              value={<Badge tone={statusTone(report.status)}>{report.status}</Badge>}
            />
          </section>

          <Card title={`Report card courses (${report.courses.length})`}>
            {report.courses.length === 0 ? (
              <Empty>No courses or grades for this student yet.</Empty>
            ) : (
              <Table head={['Course', 'Average', 'Letter', 'Total weight', 'Status']}>
                {report.courses.map((course) => (
                  <tr key={course.courseId}>
                    <td className="px-3 py-2 font-medium text-ink">{course.courseName}</td>
                    <td className="px-3 py-2">
                      {course.weightedAverage === undefined ? '-' : course.weightedAverage.toFixed(2)}
                    </td>
                    <td className="px-3 py-2">{course.letterGrade ?? '-'}</td>
                    <td className="px-3 py-2">{course.totalWeight}%</td>
                    <td className="px-3 py-2">
                      <Badge tone={statusTone(course.status)}>{course.status}</Badge>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
