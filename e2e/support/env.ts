// Own ports, so a running development server (3000 / 5173) is never used by mistake.
export const API_PORT = 3100;
export const WEB_PORT = 5174;
export const API_URL = `http://localhost:${API_PORT}`;
export const WEB_URL = `http://localhost:${WEB_PORT}`;

export const DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgresql://ems:ems@localhost:5432/ems_e2e?schema=public";

// The suite deletes all rows, so it only accepts a local database made for E2E tests.
export function assertSafeDatabase(): void {
  const { hostname, pathname } = new URL(DATABASE_URL);
  const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  if (!isLocal || !pathname.includes("e2e")) {
    throw new Error("E2E_DATABASE_URL must be a local database with 'e2e' in its name.");
  }
}
