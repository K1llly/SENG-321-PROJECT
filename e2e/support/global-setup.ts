import { execSync } from "node:child_process";
import { clearDatabase } from "./db";
import { assertSafeDatabase, DATABASE_URL } from "./env";

// Every run starts from the same state: all migrations applied, only the demo users present.
export default async function globalSetup(): Promise<void> {
  assertSafeDatabase();
  const options = { stdio: "inherit", env: { ...process.env, DATABASE_URL } } as const;
  execSync("npx prisma migrate deploy", options);
  await clearDatabase();
  execSync("npx prisma db seed", options);
}
