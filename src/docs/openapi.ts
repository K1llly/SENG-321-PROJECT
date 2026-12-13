import { readFileSync } from "node:fs";
import path from "node:path";
import { load } from "js-yaml";

// The OpenAPI document lives in the repository root; the API is started from
// there (npm run dev / npm start), so resolving against the working directory
// keeps the docs identical to the contract used by the tests and the CI lint.
const CONTRACT_PATH = path.resolve(process.cwd(), "api", "seng321-project.yaml");

let cached: Record<string, unknown> | undefined;

export function getOpenApiDocument(): Record<string, unknown> {
  if (!cached) {
    const raw = readFileSync(CONTRACT_PATH, "utf8");
    cached = load(raw) as Record<string, unknown>;
  }
  return cached;
}
