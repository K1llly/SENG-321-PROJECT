import { useEffect, useState, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { api } from '../lib/api'
import { menuFor } from '../lib/menu'
import type { Role, User } from '../types'
import { initials } from './ui'

const ROLE_LABEL: Record<Role, string> = {
  MANAGER: 'Manager',
  TEACHER: 'Teacher',
  STUDENT: 'Student'
}

export function Shell({
  user,
  onLogout,
  children
}: {
  user: User
  onLogout: () => void
  children: ReactNode
}) {
  const menu = menuFor(user.role)
  const [term, setTerm] = useState('')

  useEffect(() => {
    api.setup
      .preset()
      .then((preset) => setTerm(preset.academicTerm))
      .catch(() => setTerm(''))
  }, [])

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 shrink-0 flex-col bg-sidebar text-slate-300 md:flex">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-base font-extrabold text-sidebar">
            E
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white">EMS</p>
            <p className="text-xs text-slate-400">{ROLE_LABEL[user.role]} panel</p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {menu.map((item) =>
            item.disabled ? (
              <span key={item.key} className="nav-item nav-item-disabled" aria-disabled>
                {item.label}
              </span>
            ) : (
              <NavLink
                key={item.key}
                to={item.path}
                end={item.path === '/dashboard'}
                className={({ isActive }) => `nav-item ${isActive ? 'nav-item-active' : ''}`}
              >
                {item.label}
              </NavLink>
            )
          )}
        </nav>
        <p className="px-4 py-4 text-xs leading-relaxed text-slate-500">
          Grey items are placeholders outside the Sprint 3 API.
        </p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-line bg-white px-6 py-3">
          <p className="truncate text-xs text-muted">{term || '2026–2027 · Fall term'}</p>
          <div className="flex items-center gap-3">
            <span className="hidden h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 sm:flex">
              🔔
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-100 text-sm font-semibold text-primary-700">
              {initials(user.fullName)}
            </div>
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-ink">{user.fullName}</p>
              <p className="text-xs text-muted">{ROLE_LABEL[user.role]}</p>
            </div>
            <button type="button" className="btn-ghost" onClick={onLogout}>
              Log out
            </button>
          </div>
        </header>
        <main className="flex-1 p-6">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  )
}
