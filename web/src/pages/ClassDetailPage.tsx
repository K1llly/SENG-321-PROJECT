import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert, Badge, Card, Empty, Field, Loading, StatCard, Table } from '../components/ui'
import { api } from '../lib/api'
import type { ClassDetail, User } from '../types'

export default function ClassDetailPage() {
  const { classId = '' } = useParams()
  const [detail, setDetail] = useState<ClassDetail | null>(null)
  const [teachers, setTeachers] = useState<User[]>([])
  const [students, setStudents] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [courseName, setCourseName] = useState('')
  const [courseCode, setCourseCode] = useState('')
  const [assignCourse, setAssignCourse] = useState('')
  const [assignTeacher, setAssignTeacher] = useState('')
  const [enrollStudent, setEnrollStudent] = useState('')

  async function load() {
    setLoading(true)
    try {
      const [detailData, teacherData, studentData] = await Promise.all([
        api.classes.get(classId),
        api.users.list('TEACHER'),
        api.users.list('STUDENT')
      ])
      setDetail(detailData)
      setTeachers(teacherData)
      setStudents(studentData)
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load the class')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [classId])

  const teacherNames = useMemo(() => new Map(teachers.map((user) => [user.id, user.fullName])), [teachers])
  const studentNames = useMemo(() => new Map(students.map((user) => [user.id, user.fullName])), [students])

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await action()
      setMessage(success)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Action failed')
    } finally {
      setBusy(false)
    }
  }

  async function createCourse(event: FormEvent) {
    event.preventDefault()
    await run(
      () => api.classes.createCourse(classId, { name: courseName, code: courseCode || undefined }),
      'Course created.'
    )
    setCourseName('')
    setCourseCode('')
  }

  async function assignTeacherToCourse(event: FormEvent) {
    event.preventDefault()
    await run(
      () => api.classes.assignTeacher(classId, { courseId: assignCourse, teacherId: assignTeacher }),
      'Teacher assigned.'
    )
  }

  async function enroll(event: FormEvent) {
    event.preventDefault()
    await run(() => api.classes.enroll(classId, { studentId: enrollStudent }), 'Student enrolled.')
  }

  if (loading) {
    return <Loading />
  }
  if (!detail) {
    return (
      <div className="space-y-4">
        <Link className="btn-ghost" to="/dashboard/classes">
          ← Back to classes
        </Link>
        <Alert kind="error">{error}</Alert>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink">{detail.name}</h1>
          <p className="text-sm text-muted">
            Capacity {detail.capacity} · Enrolled {detail.enrolled} · Remaining {detail.remainingCapacity}
          </p>
        </div>
        <Link className="btn-ghost" to="/dashboard/classes">
          ← Back to classes
        </Link>
      </div>

      <Alert kind="error">{error}</Alert>
      <Alert kind="success">{message}</Alert>

      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Capacity" value={detail.capacity} />
        <StatCard label="Enrolled" value={detail.enrolled} />
        <StatCard
          label="Status"
          value={detail.remainingCapacity === 0 ? 'Full' : 'Available'}
          hint={`${detail.courses.length} course(s)`}
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title={`Courses (${detail.courses.length})`}>
          {detail.courses.length === 0 ? (
            <Empty>No courses yet.</Empty>
          ) : (
            <Table head={['Course', 'Code', 'Teachers']}>
              {detail.courses.map((course) => (
                <tr key={course.id}>
                  <td className="px-3 py-2 font-medium text-ink">{course.name}</td>
                  <td className="px-3 py-2">{course.code ?? '—'}</td>
                  <td className="px-3 py-2">
                    {(course.teachers ?? [])
                      .map((assignment) => teacherNames.get(assignment.teacherId) ?? assignment.teacherId)
                      .join(', ') || '—'}
                  </td>
                </tr>
              ))}
            </Table>
          )}
          <form className="mt-4 space-y-3" onSubmit={createCourse}>
            <Field label="New course name">
              <input className="input" value={courseName} onChange={(event) => setCourseName(event.target.value)} required />
            </Field>
            <Field label="Code (optional)">
              <input className="input" value={courseCode} onChange={(event) => setCourseCode(event.target.value)} />
            </Field>
            <button type="submit" className="btn-primary" disabled={busy}>
              Add course
            </button>
          </form>
        </Card>

        <div className="space-y-6">
          <Card title="Assign teacher to a course">
            <form className="space-y-3" onSubmit={assignTeacherToCourse}>
              <Field label="Course">
                <select className="input" value={assignCourse} onChange={(event) => setAssignCourse(event.target.value)} required>
                  <option value="">Select…</option>
                  {detail.courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Teacher">
                <select className="input" value={assignTeacher} onChange={(event) => setAssignTeacher(event.target.value)} required>
                  <option value="">Select…</option>
                  {teachers.map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>
                      {teacher.fullName}
                    </option>
                  ))}
                </select>
              </Field>
              <button type="submit" className="btn-primary" disabled={busy || detail.courses.length === 0}>
                Assign
              </button>
            </form>
          </Card>

          <Card
            title={`Enroll a student (${detail.enrolled}/${detail.capacity})`}
            subtitle={detail.remainingCapacity === 0 ? 'The class is full (409).' : undefined}
          >
            <form className="space-y-3" onSubmit={enroll}>
              <Field label="Student">
                <select className="input" value={enrollStudent} onChange={(event) => setEnrollStudent(event.target.value)} required>
                  <option value="">Select…</option>
                  {students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.fullName}
                    </option>
                  ))}
                </select>
              </Field>
              <button type="submit" className="btn-primary" disabled={busy || detail.remainingCapacity === 0}>
                Enroll
              </button>
            </form>
          </Card>
        </div>
      </div>

      <Card title={`Enrolled students (${detail.enrollments.length})`}>
        {detail.enrollments.length === 0 ? (
          <Empty>No students enrolled yet.</Empty>
        ) : (
          <Table head={['Student', 'Enrolled at']}>
            {detail.enrollments.map((enrollment) => (
              <tr key={enrollment.id}>
                <td className="px-3 py-2">{studentNames.get(enrollment.studentId) ?? enrollment.studentId}</td>
                <td className="px-3 py-2">{new Date(enrollment.enrolledAt).toLocaleString()}</td>
              </tr>
            ))}
          </Table>
        )}
        <p className="mt-3 text-xs text-muted">
          <Badge tone="slate">Note</Badge> Capacity is enforced by an atomic transaction in the API.
        </p>
      </Card>
    </div>
  )
}
