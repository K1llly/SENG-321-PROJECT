import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Alert, Card, Empty, Field, Loading, Table, shortId } from '../components/ui'
import { api } from '../lib/api'
import type { AttendanceStatus, Enrollment, ExamConfig, ExamType } from '../types'

const ATTENDANCE_STATUSES: AttendanceStatus[] = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

export default function TeacherCoursePage() {
  const { classId = '', courseId = '' } = useParams()
  const location = useLocation()
  const courseName = (location.state as { courseName?: string } | null)?.courseName ?? 'Course'

  const [enrollments, setEnrollments] = useState<Enrollment[]>([])
  const [weights, setWeights] = useState<ExamConfig[]>([
    { examType: 'MIDTERM', weightPercentage: 40 },
    { examType: 'FINAL', weightPercentage: 60 }
  ])
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({})
  const [attendanceDate, setAttendanceDate] = useState(todayIso())
  const [gradeStudent, setGradeStudent] = useState('')
  const [gradeType, setGradeType] = useState<ExamType>('MIDTERM')
  const [gradeScore, setGradeScore] = useState('80')
  const [gradeMakeUp, setGradeMakeUp] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([api.classes.get(classId), api.courses.examConfig(courseId)])
      .then(([detail, config]) => {
        if (!active) return
        setEnrollments(detail.enrollments)
        const initial: Record<string, AttendanceStatus> = {}
        for (const enrollment of detail.enrollments) {
          initial[enrollment.studentId] = 'PRESENT'
        }
        setStatuses(initial)
        if (config.length > 0) {
          setWeights(
            config.map((item) => ({ examType: item.examType, weightPercentage: item.weightPercentage }))
          )
          const firstType = config.find((item) => item.examType !== 'MAKEUP')?.examType
          if (firstType) setGradeType(firstType)
        }
        setError(null)
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Failed to load the course')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [classId, courseId])

  const totalWeight = weights.reduce((sum, weight) => sum + Number(weight.weightPercentage || 0), 0)
  const gradeTypes = Array.from(new Set(weights.map((weight) => weight.examType))).filter(
    (type) => type !== 'MAKEUP'
  )

  function updateWeight(index: number, patch: Partial<ExamConfig>) {
    setWeights((previous) =>
      previous.map((weight, position) => (position === index ? { ...weight, ...patch } : weight))
    )
  }

  async function saveWeights(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await api.courses.saveExamConfig(
        courseId,
        weights.map((weight) => ({
          examType: weight.examType,
          weightPercentage: Number(weight.weightPercentage)
        }))
      )
      setMessage('Exam weights saved.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to save the weights')
    } finally {
      setBusy(false)
    }
  }

  async function saveGrade(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setMessage(null)
    try {
      await api.grades.enter(gradeStudent, {
        courseId,
        examType: gradeMakeUp ? 'FINAL' : gradeType,
        score: Number(gradeScore),
        isMakeUp: gradeMakeUp
      })
      setMessage('Grade saved.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to save the grade')
    }
  }

  async function saveAttendance(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setMessage(null)
    try {
      await api.attendance.record(classId, {
        date: attendanceDate,
        records: enrollments.map((enrollment) => ({
          studentId: enrollment.studentId,
          status: statuses[enrollment.studentId] ?? 'PRESENT'
        }))
      })
      setMessage('Attendance saved.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to save attendance')
    }
  }

  if (loading) {
    return <Loading />
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink">{courseName}</h1>
          <p className="text-sm text-muted">Class {shortId(classId)} · Course {shortId(courseId)}</p>
        </div>
        <Link className="btn-ghost" to="/dashboard/my-classes">
          ← My classes
        </Link>
      </div>

      <Alert kind="error">{error}</Alert>
      <Alert kind="success">{message}</Alert>

      <Card title="Exam weights" subtitle="Weights must add up to 100% (otherwise 422).">
        <form className="space-y-3" onSubmit={saveWeights}>
          {weights.map((weight, index) => (
            <div
              key={`${weight.examType}-${index}`}
              className="grid grid-cols-[minmax(0,1fr)_4.5rem_2.5rem] items-end gap-2 sm:flex sm:flex-wrap sm:gap-3"
            >
              <Field label="Exam name">
                <input
                  className="input sm:min-w-[160px]"
                  value={weight.examType}
                  onChange={(event) => updateWeight(index, { examType: event.target.value })}
                  placeholder="e.g. MIDTERM, QUIZ 1"
                  maxLength={60}
                  required
                />
              </Field>
              <Field label="Weight %">
                <input
                  className="input sm:w-28"
                  type="number"
                  min={0}
                  max={100}
                  value={weight.weightPercentage}
                  onChange={(event) => updateWeight(index, { weightPercentage: Number(event.target.value) })}
                />
              </Field>
              <button
                type="button"
                className="btn-ghost px-0 sm:px-4"
                aria-label="Remove exam type"
                onClick={() => setWeights((previous) => previous.filter((_, position) => position !== index))}
                disabled={weights.length === 1}
              >
                <span className="sm:hidden" aria-hidden>
                  ✕
                </span>
                <span className="hidden sm:inline">Remove</span>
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

      <Card title="Grade entry" subtitle="Score must be 0–100; only the assigned teacher may grade (403).">
        <form className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap" onSubmit={saveGrade}>
          <Field label="Student" className="col-span-2">
            <select className="input sm:min-w-[180px]" value={gradeStudent} onChange={(event) => setGradeStudent(event.target.value)} required>
              <option value="">Select…</option>
              {enrollments.map((enrollment) => (
                <option key={enrollment.studentId} value={enrollment.studentId}>
                  {studentLabel(enrollment)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Exam name">
            <input
              className="input sm:min-w-[150px]"
              list="teacher-configured-exam-names"
              value={gradeMakeUp ? 'FINAL' : gradeType}
              onChange={(event) => setGradeType(event.target.value)}
              disabled={gradeMakeUp}
              placeholder="e.g. MIDTERM, QUIZ 1"
              maxLength={60}
              required
            />
            <datalist id="teacher-configured-exam-names">
              {(gradeTypes.length > 0 ? gradeTypes : ['MIDTERM', 'FINAL']).map((type) => (
                <option key={type} value={type} />
              ))}
            </datalist>
          </Field>
          <Field label="Score">
            <input
              className="input sm:w-24"
              type="number"
              min={0}
              max={100}
              value={gradeScore}
              onChange={(event) => setGradeScore(event.target.value)}
              required
            />
          </Field>
          <label className="flex items-center gap-2 pb-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={gradeMakeUp}
              onChange={(event) => {
                setGradeMakeUp(event.target.checked)
                if (event.target.checked) setGradeType('FINAL')
              }}
            />
            <span>Make-up (FINAL)</span>
          </label>
          <button type="submit" className="btn-primary" disabled={!gradeStudent}>
            Save grade
          </button>
        </form>
      </Card>

      <Card title="Attendance">
        <form className="space-y-4" onSubmit={saveAttendance}>
          <Field label="Date">
            <input
              className="input w-48"
              type="date"
              value={attendanceDate}
              onChange={(event) => setAttendanceDate(event.target.value)}
              required
            />
          </Field>
          {enrollments.length === 0 ? (
            <Empty>No students enrolled in this class.</Empty>
          ) : (
            <Table head={['Student', 'Status']}>
              {enrollments.map((enrollment) => (
                <tr key={enrollment.studentId}>
                  <td className="px-3 py-2">{studentLabel(enrollment)}</td>
                  <td className="px-3 py-2">
                    <select
                      className="input w-40"
                      value={statuses[enrollment.studentId] ?? 'PRESENT'}
                      onChange={(event) =>
                        setStatuses((previous) => ({
                          ...previous,
                          [enrollment.studentId]: event.target.value as AttendanceStatus
                        }))
                      }
                    >
                      {ATTENDANCE_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </Table>
          )}
          <button type="submit" className="btn-primary" disabled={enrollments.length === 0}>
            Save attendance
          </button>
        </form>
      </Card>
    </div>
  )
}

function studentLabel(enrollment: Enrollment): string {
  return enrollment.student?.fullName ?? `Student ${shortId(enrollment.studentId)}`
}
