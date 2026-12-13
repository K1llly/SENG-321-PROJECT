import type { ReactNode } from "react";
import type { Role, User } from "./types";

export interface NavItem {
  key: string;
  label: string;
}

export function Shell({
  user,
  nav,
  active,
  onNavigate,
  onLogout,
  children
}: {
  user: User;
  nav: NavItem[];
  active: string;
  onNavigate: (key: string) => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">EMS</span>
          <span className="brand-sub">Team 23</span>
        </div>
        <nav>
          {nav.map((item) => (
            <button
              key={item.key}
              className={item.key === active ? "nav-item active" : "nav-item"}
              onClick={() => onNavigate(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span className={`role role-${user.role.toLowerCase()}`}>{roleLabel(user.role)}</span>
          <span className="muted small">v0.1.0-mvp</span>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div>
            <strong>{user.fullName || user.username}</strong>
            <span className="muted small"> @{user.username}</span>
          </div>
          <button className="btn ghost" onClick={onLogout}>
            Log out
          </button>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}

export function Card({
  title,
  actions,
  children
}: {
  title?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="card">
      {(title || actions) && (
        <header className="card-head">
          {title && <h2>{title}</h2>}
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

export function Button({
  children,
  onClick,
  type = "button",
  variant = "primary",
  disabled
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  variant?: "primary" | "ghost" | "danger";
  disabled?: boolean;
}) {
  return (
    <button className={`btn ${variant}`} type={type} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

export function Field({
  label,
  children,
  hint
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Badge({ status }: { status: string }) {
  const tone =
    status === "PASSED" || status === "PRESENT" || status === "ACTIVE"
      ? "ok"
      : status === "FAILED" || status === "ABSENT"
        ? "bad"
        : status === "LATE" || status === "PROVISIONAL"
          ? "warn"
          : "neutral";
  return <span className={`badge ${tone}`}>{status}</span>;
}

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return <div className="alert">{message}</div>;
}

export function Notice({ children }: { children: ReactNode }) {
  return <div className="notice">{children}</div>;
}

export function roleLabel(role: Role): string {
  switch (role) {
    case "MANAGER":
      return "Manager";
    case "TEACHER":
      return "Teacher";
    case "STUDENT":
      return "Student";
    case "PARENT":
      return "Parent";
  }
}

export function formatNumber(value?: number | null): string {
  return value === null || value === undefined ? "—" : value.toFixed(1).replace(/\.0$/, "");
}
