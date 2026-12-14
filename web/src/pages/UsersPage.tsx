import { useEffect, useState, type FormEvent } from 'react'
import { Alert, Badge, Card, Empty, Field, Loading, Table } from '../components/ui'
import { api } from '../lib/api'
import type { Role, User } from '../types'

const ROLE_OPTIONS: Array<Role | 'ALL'> = ['ALL', 'MANAGER', 'TEACHER', 'STUDENT']

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([])
  const [filter, setFilter] = useState<Role | 'ALL'>('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [form, setForm] = useState({ username: '', password: '', fullName: '', role: 'STUDENT' as Role })

  async function load() {
    setLoading(true)
    try {
      setUsers(await api.users.list())
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load users')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function create(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setMessage(null)
    try {
      await api.users.create(form)
      setMessage('User created.')
      setForm({ username: '', password: '', fullName: '', role: 'STUDENT' })
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to create user')
    }
  }

  const shown = filter === 'ALL' ? users : users.filter((user) => user.role === filter)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Users &amp; Assignments</h1>
        <p className="text-sm text-muted">Accounts created by the manager. Passwords are never shown.</p>
      </div>

      <Alert kind="error">{error}</Alert>
      <Alert kind="success">{message}</Alert>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <Card
          title={`All accounts (${shown.length})`}
          actions={
            <select className="input max-w-[160px]" value={filter} onChange={(event) => setFilter(event.target.value as Role | 'ALL')}>
              {ROLE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option === 'ALL' ? 'All roles' : option}
                </option>
              ))}
            </select>
          }
        >
          {loading ? (
            <Loading />
          ) : shown.length === 0 ? (
            <Empty>No users yet.</Empty>
          ) : (
            <Table head={['Username', 'Full name', 'Role', 'Status']}>
              {shown.map((user) => (
                <tr key={user.id}>
                  <td className="px-3 py-2 font-medium text-ink">{user.username}</td>
                  <td className="px-3 py-2">{user.fullName}</td>
                  <td className="px-3 py-2">
                    <Badge tone={user.role === 'MANAGER' ? 'blue' : user.role === 'TEACHER' ? 'amber' : 'slate'}>
                      {user.role}
                    </Badge>
                  </td>
                  <td className="px-3 py-2">
                    <Badge tone={user.isActive ? 'green' : 'slate'}>{user.isActive ? 'Active' : 'Inactive'}</Badge>
                  </td>
                </tr>
              ))}
            </Table>
          )}
          <p className="mt-3 text-xs text-muted">
            Password reset and account status changes are not part of the Sprint 3 API.
          </p>
        </Card>

        <Card title="Create user" subtitle="There is no self sign-up; the manager creates accounts.">
          <form className="space-y-4" onSubmit={create}>
            <Field label="Username">
              <input
                className="input"
                value={form.username}
                onChange={(event) => setForm({ ...form, username: event.target.value })}
                required
              />
            </Field>
            <Field label="Full name">
              <input
                className="input"
                value={form.fullName}
                onChange={(event) => setForm({ ...form, fullName: event.target.value })}
                required
              />
            </Field>
            <Field label="Password" hint="At least 8 characters.">
              <input
                className="input"
                type="password"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                required
              />
            </Field>
            <Field label="Role">
              <select
                className="input"
                value={form.role}
                onChange={(event) => setForm({ ...form, role: event.target.value as Role })}
              >
                <option value="STUDENT">STUDENT</option>
                <option value="TEACHER">TEACHER</option>
                <option value="MANAGER">MANAGER</option>
              </select>
            </Field>
            <button type="submit" className="btn-primary w-full">
              Create account
            </button>
          </form>
        </Card>
      </div>
    </div>
  )
}
