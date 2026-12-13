import { useState, type FormEvent } from "react";
import { useAuth } from "../auth";
import { errorMessage } from "../api";
import { Button, ErrorBanner, Field } from "../ui";

export function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState("manager_gokay");
  const [password, setPassword] = useState("Password123!");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(username.trim(), password);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div>
          <h1 className="login-title">Education Management System</h1>
          <p className="login-sub">SENG 321 — Team 23 · Sprint 3 MVP</p>
        </div>

        <ErrorBanner message={error} />

        <Field label="Username">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
          />
        </Field>
        <Field label="Password">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </Field>

        <Button type="submit" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>

        <div className="login-demo">
          Demo accounts (password <code>Password123!</code>)
          <br />
          <button type="button" className="link-btn" onClick={() => setUsername("manager_gokay")}>
            manager_gokay
          </button>{" "}
          ·{" "}
          <button type="button" className="link-btn" onClick={() => setUsername("teacher_ahmet")}>
            teacher_ahmet
          </button>{" "}
          ·{" "}
          <button type="button" className="link-btn" onClick={() => setUsername("student_ali")}>
            student_ali
          </button>
        </div>
      </form>
    </div>
  );
}
