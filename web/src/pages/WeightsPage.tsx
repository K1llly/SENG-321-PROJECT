import { useEffect, useState } from 'react'
import { Alert, Badge, Card, Empty, Loading, Table } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { ClassRoom, ExamConfig } from '../types'

interface WeightRow {
  classId: string
  className: string
  courseId: string
  courseName: string
  weights: ExamConfig[]
}

function formatWeights(weights: ExamConfig[]): string {
  if (weights.length === 0) return 'Not configured'
  return weights.map((weight) => `${weight.examType} ${weight.weightPercentage}%`).join(' / ')
}

export default function WeightsPage() {
  const { user } = useAuth()
  const isStudent = user?.role === 'STUDENT'
  const [rows, setRows] = useState<WeightRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    if (!isStudent) {
      setRows([])
      setLoading(false)
      return () => {
        active = false
      }
    }

    async function load() {
      try {
        // Students only receive the classes they are enrolled in.
        const classes: ClassRoom[] = await api.classes.list()
        const groups = await Promise.all(
          classes.map(async (classroom) => {
            const courses = await api.classes.courses(classroom.id)
            return Promise.all(
              courses.map(async (course): Promise<WeightRow> => ({
                classId: classroom.id,
                className: classroom.name,
                courseId: course.id,
                courseName: course.name,
                weights: await api.courses.examConfig(course.id)
              }))
            )
          })
        )
        if (active) {
          setRows(groups.flat())
          setError(null)
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Failed to load weights')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [isStudent])

  if (!isStudent) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-ink">Grade Weights</h1>
          <p className="text-sm text-muted">Exam weight overview for enrolled courses.</p>
        </div>
        <Alert kind="error">Access denied</Alert>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Grade Weights</h1>
        <p className="text-sm text-muted">
          Read-only overview of the exam weight configuration for the courses you are enrolled in.
        </p>
      </div>

      <Alert kind="error">{error}</Alert>

      <Card title={`Course weight policies (${rows.length})`}>
        {loading ? (
          <Loading />
        ) : rows.length === 0 ? (
          <Empty>No enrolled courses yet.</Empty>
        ) : (
          <Table head={['Class', 'Course', 'Weights', 'Total']}>
            {rows.map((row) => {
              const total = row.weights.reduce((sum, weight) => sum + weight.weightPercentage, 0)
              return (
                <tr key={`${row.classId}-${row.courseId}`}>
                  <td className="px-3 py-2">{row.className}</td>
                  <td className="px-3 py-2 font-medium text-ink">{row.courseName}</td>
                  <td className="px-3 py-2">{formatWeights(row.weights)}</td>
                  <td className="px-3 py-2">
                    {row.weights.length === 0 ? (
                      <Badge tone="slate">-</Badge>
                    ) : (
                      <Badge tone={Math.abs(total - 100) < 0.001 ? 'green' : 'amber'}>{total}%</Badge>
                    )}
                  </td>
                </tr>
              )
            })}
          </Table>
        )}
      </Card>
    </div>
  )
}
