import { defineConfig, devices } from "@playwright/test";
import { API_PORT, API_URL, DATABASE_URL, WEB_PORT, WEB_URL } from "./e2e/support/env";

const isCI = Boolean(process.env.CI);
const WEB_BUILD = "node_modules/.e2e-dist";

// E2E tests (S4-08): the real web app and API against a separate Postgres database.
// Guide: docs/Sprint-4/E2E_Test_Report.md
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/support/global-setup.ts",
  // The institution preset is one shared record, so the tests run one after another.
  workers: 1,
  fullyParallel: false,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: [
    ["list"],
    ["html", { open: "never" }],
    ["junit", { outputFile: "test-results/junit.xml" }]
  ],
  use: {
    baseURL: WEB_URL,
    screenshot: "only-on-failure",
    trace: "retain-on-failure"
  },
  projects: [
    {
      name: "chromium",
      // E2E_BROWSER_CHANNEL=chrome uses the installed Chrome instead of Playwright's Chromium.
      use: { ...devices["Desktop Chrome"], channel: process.env.E2E_BROWSER_CHANNEL || undefined }
    }
  ],
  webServer: [
    {
      command: "npx tsx src/server.ts",
      url: `${API_URL}/health`,
      reuseExistingServer: false,
      env: {
        NODE_ENV: "test",
        PORT: String(API_PORT),
        DATABASE_URL,
        JWT_SECRET: "e2e-only-secret",
        BCRYPT_SALT_ROUNDS: "4"
      }
    },
    {
      // The production build, as it is deployed; kept apart from a normal web/dist build.
      command: `npx vite build --outDir ${WEB_BUILD} && npx vite preview --outDir ${WEB_BUILD} --port ${WEB_PORT} --strictPort`,
      cwd: "./web",
      url: WEB_URL,
      reuseExistingServer: false,
      env: { VITE_API_URL: API_URL }
    }
  ]
});
