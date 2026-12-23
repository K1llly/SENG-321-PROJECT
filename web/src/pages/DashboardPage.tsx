import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, StatCard } from '../components/ui'
import { api } from '../lib/api'
import type { ClassRoom, InstitutionPreset, User } from '../types'

export default function DashboardPage() {
  const [classes, setClasses] = useState<ClassRoom[]>([])
  const [teachers, setTeachers] = useState<User[]>([])
  const [students, setStudents] = useState<User[]>([])
  const [preset, setPreset] = useState<InstitutionPreset | null>(null)

  useEffect(() => {
    Promise.all([
      api.classes.list(),
      api.users.list('TEACHER'),
      api.users.list('STUDENT'),
      api.setup.preset().catch(() => null)
    ])
      .then(([classList, teacherList, studentList, activePreset]) => {
        setClasses(classList)
        setTeachers(teacherList)
        setStudents(studentList)
        setPreset(activePreset)
      })
      .catch(() => undefined)
  }, [])

  const fullClasses = classes.filter((item) => item.remainingCapacity === 0).length

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-ink">Dashboard</h1>
          <p className="text-sm text-muted">School overview for the active term.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="btn-ghost" to="/dashboard/users">
            + New user
          </Link>
          <Link className="btn-primary" to="/dashboard/classes">
            + Create class
          </Link>
        </div>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Students" value={students.length} hint="active accounts" />
        <StatCard label="Teachers" value={teachers.length} hint="active accounts" />
        <StatCard label="Classes / sections" value={classes.length} hint={`${fullClasses} at full capacity`} />
        <StatCard
          label="Institution"
          value={preset?.institutionType ?? '—'}
          hint={preset?.academicTerm ?? 'not configured yet'}
        />
      </section>

      <Card title="Quick actions" subtitle="Most common manager tasks">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          <Link className="btn-ghost justify-between" to="/dashboard/classes">
            Manage classes &amp; capacity →
          </Link>
          <Link className="btn-ghost justify-between" to="/dashboard/users">
            Users &amp; assignments →
          </Link>
          <Link className="btn-ghost justify-between" to="/dashboard/setup">
            Institution setup →
          </Link>
        </div>
      </Card>

      <Card
        title="Term status"
        subtitle="Modules whose backend endpoint is not part of the Sprint 3 API are greyed out in the sidebar."
      >
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted">Institution preset</dt>
            <dd className="font-semibold text-ink">{preset ? 'Configured' : 'Not configured'}</dd>
          </div>
          <div>
            <dt className="text-muted">Classes at capacity</dt>
            <dd className="font-semibold text-ink">{fullClasses}</dd>
          </div>
          <div>
            <dt className="text-muted">Academic term</dt>
            <dd className="font-semibold text-ink">{preset?.academicTerm ?? '—'}</dd>
          </div>
        </dl>
      </Card>
    </div>
  )
}
