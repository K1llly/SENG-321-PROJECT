import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Field } from '../components/ui'
import { ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'

const DEMO_ACCOUNTS = [
  { label: 'Manager', username: 'manager_gokay' },
  { label: 'Teacher', username: 'teacher_ahmet' },
  { label: 'Student', username: 'student_ali' }
]

export default function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  if (user) {
    return <Navigate to="/dashboard" replace />
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setError(null)
    try {
      await login(username, password)
      navigate('/dashboard', { replace: true })
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Sign-in failed')
      setLoading(false)
    }
  }

  function fillDemo(name: string) {
    setUsername(name)
    setPassword('Password123!')
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <form onSubmit={onSubmit} className="card w-full max-w-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-base font-extrabold text-white">
            E
          </div>
          <p className="text-sm font-semibold text-ink">Education Management System</p>
        </div>

        <h1 className="mt-5 text-2xl font-bold text-ink">Sign in</h1>
        <p className="mt-1 text-sm text-muted">Use the account your school manager created for you.</p>

        <div className="mt-6 space-y-4">
          <Field label="Username">
            <input
              className="input"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
            />
          </Field>
          <Field label="Password">
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>
        </div>

        {error && (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn-primary mt-6 w-full" disabled={loading}>
          {loading ? 'Signing in…' : 'Sign in'}
        </button>

        <p className="mt-5 text-xs font-medium text-muted">Demo accounts (password Password123!)</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {DEMO_ACCOUNTS.map((account) => (
            <button
              key={account.username}
              type="button"
              className="btn-ghost text-xs"
              onClick={() => fillDemo(account.username)}
            >
              {account.label}
            </button>
          ))}
        </div>
      </form>
    </div>
  )
}
