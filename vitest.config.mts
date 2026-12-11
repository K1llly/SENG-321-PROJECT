import { configDefaults, defineConfig } from "vitest/config";

// Integration tests need a real Postgres, so they only run when RUN_INTEGRATION=1.
// Leaving them out otherwise keeps the suite free of skipped tests (QM-03).
// They share one database, so test files do not run in parallel (fileParallelism: false).
const runIntegration = process.env.RUN_INTEGRATION === "1";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    exclude: [...configDefaults.exclude, ...(runIntegration ? [] : ["tests/integration/**"])],
    setupFiles: ["tests/setup.ts"],
    fileParallelism: false,
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov", "json-summary"],
      include: ["src/**/*.ts"],
      exclude: ["src/server.ts", "src/types/**"],
      thresholds: {
        // QM-01: at least 50% overall coverage.
        lines: 50,
        statements: 50,
        functions: 50,
        branches: 50,
        // QM-02: at least 80% line and branch coverage for grade entry and report cards.
        "src/modules/*{grade,grading,report}*/**/*.ts": {
          lines: 80,
          branches: 80
        }
      }
    }
  }
});
