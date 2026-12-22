import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { PRESET_UPDATED_EVENT, api } from '../lib/api'
import { menuFor, type MenuItem } from '../lib/menu'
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
  const [organization, setOrganization] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()

  // Close the mobile drawer after navigating to another page.
  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  // Close it with Escape and stop the page behind it from scrolling.
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [menuOpen])

  useEffect(() => {
    const load = () =>
      api.setup
        .preset()
        .then((preset) => {
          setTerm(preset.academicTerm)
          setOrganization(preset.organizationName ?? '')
        })
        .catch(() => {
          setTerm('')
          setOrganization('')
        })
    void load()
    // The organization page announces saves so the header shows the new name and term.
    window.addEventListener(PRESET_UPDATED_EVENT, load)
    return () => window.removeEventListener(PRESET_UPDATED_EVENT, load)
  }, [])

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 bg-sidebar text-slate-300 md:flex">
        <SidebarContent user={user} menu={menu} />
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/50"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="relative flex h-full w-72 max-w-[85%] flex-col bg-sidebar text-slate-300 shadow-xl">
            <SidebarContent user={user} menu={menu} onClose={() => setMenuOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-white px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-slate-100 md:hidden"
              aria-label="Open menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <p className="truncate text-xs text-muted">
              {organization && <span className="font-semibold text-ink">{organization} · </span>}
              {term || '2026–2027 · Fall term'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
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
        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  )
}

function SidebarContent({
  user,
  menu,
  onClose
}: {
  user: User
  menu: MenuItem[]
  onClose?: () => void
}) {
  return (
    <div className="flex w-full flex-col overflow-y-auto">
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-base font-extrabold text-sidebar">
          E
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white">EMS</p>
          <p className="text-xs text-slate-400">{ROLE_LABEL[user.role]} panel</p>
        </div>
        {onClose && (
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Close menu"
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        )}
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
    </div>
  )
}
