import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Card, Empty, Loading, Table } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { ClassRoom, Course } from '../types'

interface ClassWithCourses {
  classroom: ClassRoom
  courses: Course[]
}

function isAssignedToTeacher(course: Course, teacherId: string | undefined): boolean {
  return (course.teachers ?? []).some((assignment) => assignment.teacherId === teacherId)
}

async function loadClassWithAssignedCourses(
  classroom: ClassRoom,
  teacherId: string | undefined
): Promise<ClassWithCourses> {
  const courses = await api.classes.courses(classroom.id)
  return {
    classroom,
    courses: courses.filter((course) => isAssignedToTeacher(course, teacherId))
  }
}

async function loadAssignedClasses(teacherId: string | undefined): Promise<ClassWithCourses[]> {
  const classes = await api.classes.list()
  const withCourses = await Promise.all(
    classes.map((classroom) => loadClassWithAssignedCourses(classroom, teacherId))
  )
  return withCourses.filter((entry) => entry.courses.length > 0)
}

export default function TeacherClassesPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [rows, setRows] = useState<ClassWithCourses[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const withCourses = await loadAssignedClasses(user?.id)
        if (active) {
          setRows(withCourses)
          setError(null)
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Failed to load your classes')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [user?.id])

  if (loading) {
    return <Loading />
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">My Classes</h1>
        <p className="text-sm text-muted">Sections and courses assigned to you.</p>
      </div>

      <Alert kind="error">{error}</Alert>

      {rows.length === 0 ? (
        <Card title="My classes">
          <Empty>You are not assigned to any class yet.</Empty>
        </Card>
      ) : (
        rows.map(({ classroom, courses }) => (
          <Card
            key={classroom.id}
            title={classroom.name}
            subtitle={`Capacity ${classroom.capacity} · Enrolled ${classroom.enrolled}`}
          >
            {courses.length === 0 ? (
              <Empty>No courses in this class.</Empty>
            ) : (
              <Table head={['Course', 'Code', '']}>
                {courses.map((course) => (
                  <tr key={course.id}>
                    <td className="px-3 py-2 font-medium text-ink">{course.name}</td>
                    <td className="px-3 py-2">{course.code ?? '—'}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        className="btn-ghost px-3 py-1"
                        onClick={() =>
                          navigate(`/dashboard/my-classes/${classroom.id}/courses/${course.id}`, {
                            state: { courseName: course.name }
                          })
                        }
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        ))
      )}
    </div>
  )
}
