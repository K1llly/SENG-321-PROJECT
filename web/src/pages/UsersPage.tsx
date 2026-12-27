import { useEffect, useState, type FormEvent } from 'react'
import { Alert, Badge, Card, Empty, Field, Loading, Table } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { Role, User } from '../types'

const ROLE_OPTIONS: Array<Role | 'ALL'> = ['ALL', 'MANAGER', 'TEACHER', 'STUDENT']

function roleTone(role: Role): 'blue' | 'amber' | 'slate' {
  if (role === 'MANAGER') return 'blue'
  if (role === 'TEACHER') return 'amber'
  return 'slate'
}

function matchesSearch(user: User, search: string): boolean {
  const query = search.trim().toLocaleLowerCase()
  if (!query) return true
  return (
    user.username.toLocaleLowerCase().includes(query) ||
    user.fullName.toLocaleLowerCase().includes(query)
  )
}

export default function UsersPage() {
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState<User[]>([])
  const [filter, setFilter] = useState<Role | 'ALL'>('ALL')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ username: '', password: '', fullName: '', role: 'STUDENT' as Role })
  const [resetTarget, setResetTarget] = useState<User | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [resetBusy, setResetBusy] = useState(false)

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

  function validate(): string | null {
    if (form.username.trim().length < 3) return 'Username must be at least 3 characters.'
    if (form.fullName.trim().length < 1) return 'Full name is required.'
    if (form.password.length < 8) return 'Password must be at least 8 characters.'
    return null
  }

  async function create(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setMessage(null)
    const validationError = validate()
    if (validationError) {
      setError(validationError)
      return
    }
    setBusy(true)
    try {
      await api.users.create({
        username: form.username.trim(),
        fullName: form.fullName.trim(),
        password: form.password,
        role: form.role
      })
      setMessage('User created.')
      setForm({ username: '', password: '', fullName: '', role: 'STUDENT' })
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to create user')
    } finally {
      setBusy(false)
    }
  }

  async function toggleStatus(user: User) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await api.users.setStatus(user.id, !user.isActive)
      setMessage(`${user.username} is now ${user.isActive ? 'inactive' : 'active'}.`)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update the account status')
    } finally {
      setBusy(false)
    }
  }

  async function removeUser(user: User) {
    if (
      !window.confirm(
        `Delete ${user.username}? This permanently removes the account, including grades, attendance and enrollment records. Deactivate the user instead to keep their history.`
      )
    )
      return
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await api.users.delete(user.id)
      if (resetTarget?.id === user.id) setResetTarget(null)
      setMessage('User deleted.')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete the user')
    } finally {
      setBusy(false)
    }
  }

  async function submitReset(event: FormEvent) {
    event.preventDefault()
    if (!resetTarget) return
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    setResetBusy(true)
    setError(null)
    setMessage(null)
    try {
      await api.users.resetPassword(resetTarget.id, newPassword)
      setMessage(`Password reset for ${resetTarget.username}.`)
      setResetTarget(null)
      setNewPassword('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not reset the password')
    } finally {
      setResetBusy(false)
    }
  }

  const shown = users.filter(
    (user) => (filter === 'ALL' || user.role === filter) && matchesSearch(user, search)
  )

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
            <div className="flex flex-wrap gap-2">
              <input
                className="input max-w-[220px]"
                placeholder="Search name or username"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search users"
              />
              <select className="input max-w-[150px]" value={filter} onChange={(event) => setFilter(event.target.value as Role | 'ALL')} aria-label="Filter by role">
                {ROLE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option === 'ALL' ? 'All roles' : option}
                  </option>
                ))}
              </select>
            </div>
          }
        >
          {loading ? (
            <Loading />
          ) : shown.length === 0 ? (
            <Empty>No users match the current filter.</Empty>
          ) : (
            <Table head={['Username', 'Full name', 'Role', 'Status', '']}>
              {shown.map((user) => {
                const isSelf = user.id === currentUser?.id
                const deleteBlocked = isSelf || user.role === 'MANAGER'
                return (
                  <tr key={user.id}>
                    <td className="px-3 py-2 font-medium text-ink">{user.username}</td>
                    <td className="px-3 py-2">{user.fullName}</td>
                    <td className="px-3 py-2">
                      <Badge tone={roleTone(user.role)}>{user.role}</Badge>
                    </td>
                    <td className="px-3 py-2">
                      <Badge tone={user.isActive ? 'green' : 'slate'}>{user.isActive ? 'Active' : 'Inactive'}</Badge>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex flex-wrap justify-end gap-1">
                        <button
                          type="button"
                          className="btn-ghost px-2 py-1 text-xs"
                          onClick={() => {
                            setResetTarget(user)
                            setNewPassword('')
                          }}
                          disabled={busy}
                        >
                          Reset password
                        </button>
                        <button
                          type="button"
                          className="btn-ghost px-2 py-1 text-xs"
                          onClick={() => void toggleStatus(user)}
                          disabled={busy || isSelf}
                          title={isSelf ? 'You cannot deactivate your own account' : undefined}
                        >
                          {user.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          className="btn-ghost px-2 py-1 text-xs text-red-600"
                          onClick={() => void removeUser(user)}
                          disabled={busy || deleteBlocked}
                          title={deleteBlocked ? 'Managers and your own account cannot be deleted' : undefined}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </Table>
          )}
        </Card>

        <div className="space-y-6">
          <Card title="Create user" subtitle="There is no self sign-up; the manager creates accounts.">
            <form className="space-y-4" onSubmit={create}>
              <Field label="Username" hint="At least 3 characters.">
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
              <button type="submit" className="btn-primary w-full" disabled={busy}>
                {busy ? 'Creating...' : 'Create account'}
              </button>
            </form>
          </Card>

          {resetTarget && (
            <Card title="Reset password" subtitle={`Set a new password for ${resetTarget.fullName} (${resetTarget.username}).`}>
              <form className="space-y-4" onSubmit={submitReset}>
                <Field label="New password" hint="At least 8 characters.">
                  <input
                    className="input"
                    type="password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    required
                  />
                </Field>
                <div className="flex gap-2">
                  <button type="submit" className="btn-primary" disabled={resetBusy}>
                    {resetBusy ? 'Saving...' : 'Reset password'}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setResetTarget(null)}
                    disabled={resetBusy}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
