// Scans the project on a throwaway SonarQube server and checks the team's Quality Gate (S4-09, #73).
// Used by the `sonarqube` job in .github/workflows/ci.yml; docs/Sprint-4/SonarQube_Report.md explains
// how to run it locally. It signs in with SonarQube's default admin account, so it only accepts a
// server on this machine. Needs the packages and the coverage report listed in REQUIRED_FILES.
/* global Buffer, URL, URLSearchParams, console, fetch */
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import process from "node:process";
import { setTimeout as sleep } from "node:timers/promises";

const HOST = (process.env.SONAR_HOST_URL ?? "http://localhost:9000").replace(/\/$/, "");
const SCANNER = "@sonar/scan@5.1.0";
const PROFILE = "Sonar way comprehensive";
const GATE = "Team 23";
const REPORT_DIR = "sonar-report";

// Without the installed packages the TypeScript rules cannot resolve types, and the scan still finishes
// but with wrong results.
const REQUIRED_FILES = {
  "coverage/lcov.info": "npm run test:coverage",
  "node_modules/.prisma/client/index.d.ts": "npm install",
  "web/node_modules/react/package.json": "npm ci --prefix web"
};

// A condition fails when the metric is GT (above) or LT (below) the limit. All of them look at the whole
// code base: a new server has no earlier scan, so conditions on "new code" would have nothing to check.
// Ratings are numbers: 1 is A, 5 is E.
const CONDITIONS = [
  { id: "QM-01", label: "Line coverage (API)", metric: "line_coverage", op: "LT", limit: 50 },
  { id: "QM-05", label: "Blocker findings", metric: "software_quality_blocker_issues", op: "GT", limit: 0 },
  { id: "QM-05", label: "High findings", metric: "software_quality_high_issues", op: "GT", limit: 0 },
  { id: "QM-06", label: "Security rating", metric: "software_quality_security_rating", op: "GT", limit: 1 },
  { id: "QM-06", label: "Reliability rating", metric: "software_quality_reliability_rating", op: "GT", limit: 1 },
  { id: "QM-06", label: "Maintainability rating", metric: "software_quality_maintainability_rating", op: "GT", limit: 1 },
  { id: "QM-07", label: "Technical debt ratio (%)", metric: "software_quality_maintainability_debt_ratio", op: "GT", limit: 5 },
  { id: "QM-08", label: "Duplicated lines (%)", metric: "duplicated_lines_density", op: "GT", limit: 3 },
  { id: "QM-09", label: "Security hotspots reviewed (%)", metric: "security_hotspots_reviewed", op: "LT", limit: 100 }
];

const EXTRA_METRICS = [
  "ncloc",
  "coverage",
  "branch_coverage",
  "violations",
  "software_quality_security_issues",
  "software_quality_reliability_issues",
  "software_quality_maintainability_issues",
  "software_quality_medium_issues",
  "software_quality_low_issues",
  "software_quality_maintainability_remediation_effort",
  "security_hotspots",
  "cognitive_complexity",
  "complexity"
];

const ADMIN = `Basic ${Buffer.from("admin:admin").toString("base64")}`;

async function api(path, params = {}, method = "GET") {
  const query = new URLSearchParams(params);
  const url = method === "GET" ? `${HOST}/api/${path}?${query}` : `${HOST}/api/${path}`;
  const response = await fetch(url, {
    method,
    headers: { Authorization: ADMIN },
    body: method === "GET" ? undefined : query
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${method} ${path} returned ${response.status}: ${text.slice(0, 300)}`);
  }
  return text ? JSON.parse(text) : {};
}

const post = (path, params) => api(path, params, "POST");

async function waitForServer() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const status = await fetch(`${HOST}/api/system/status`)
      .then((response) => response.json())
      .catch(() => ({}));
    if (status.status === "UP") {
      return status.version;
    }
    await sleep(3000);
  }
  throw new Error(`SonarQube at ${HOST} did not start within 5 minutes`);
}

async function prepareProject(projectKey) {
  await post("projects/create", { project: projectKey, name: projectKey, mainBranch: "main" });
  for (const language of ["ts", "js", "css"]) {
    await post("qualityprofiles/add_project", { language, project: projectKey, qualityProfile: PROFILE });
  }

  await post("qualitygates/create", { name: GATE });
  const { conditions = [] } = await api("qualitygates/show", { name: GATE });
  for (const { id } of conditions) {
    await post("qualitygates/delete_condition", { id });
  }
  for (const { metric, op, limit } of CONDITIONS) {
    await post("qualitygates/create_condition", { gateName: GATE, metric, op, error: String(limit) });
  }
  await post("qualitygates/select", { gateName: GATE, projectKey });

  const { token } = await post("user_tokens/generate", {
    name: "scan",
    type: "PROJECT_ANALYSIS_TOKEN",
    projectKey
  });
  return token;
}

function runScanner(token) {
  const { status } = spawnSync("npx", ["--yes", SCANNER], {
    stdio: "inherit",
    env: { ...process.env, SONAR_HOST_URL: HOST, SONAR_TOKEN: token }
  });
  if (status !== 0) {
    throw new Error(`The scanner stopped with exit code ${status}`);
  }
}

async function waitForAnalysis() {
  const taskId = /^ceTaskId=(.+)$/m.exec(readFileSync(".scannerwork/report-task.txt", "utf8"))?.[1];
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const { task } = await api("ce/task", { id: taskId });
    if (task.status === "SUCCESS") {
      return;
    }
    if (task.status === "FAILED" || task.status === "CANCELED") {
      throw new Error(`The analysis ended as ${task.status}: ${task.errorMessage ?? "no message"}`);
    }
    await sleep(3000);
  }
  throw new Error("The analysis did not finish within 5 minutes");
}

async function readResults(projectKey) {
  const metricKeys = [...CONDITIONS.map(({ metric }) => metric), ...EXTRA_METRICS].join(",");
  const [{ projectStatus }, { component }, issues] = await Promise.all([
    api("qualitygates/project_status", { projectKey }),
    api("measures/component", { component: projectKey, metricKeys }),
    api("issues/search", { components: projectKey, issueStatuses: "OPEN,CONFIRMED", ps: "500" })
  ]);
  const measures = Object.fromEntries(component.measures.map(({ metric, value }) => [metric, value]));
  return { gate: projectStatus, measures, issues };
}

const formatRating = (value) => "ABCDE"[Number(value) - 1] ?? "-";

function formatValue(metric, value) {
  if (value === undefined) {
    return "none";
  }
  return metric.endsWith("_rating") ? formatRating(value) : String(Number(value));
}

function formatTarget({ metric, op, limit }) {
  if (metric.endsWith("_rating")) {
    return formatRating(limit);
  }
  return limit === 0 ? "0" : `${op === "LT" ? "at least" : "at most"} ${limit}`;
}

function formatIssue(issue) {
  const severity = issue.impacts?.map((impact) => impact.severity).join(", ");
  const file = issue.component.split(":")[1];
  return `| ${severity} | \`${issue.rule}\` | \`${file}\` line ${issue.line ?? "-"} | ${issue.message.replaceAll("|", "\\|")} |`;
}

function buildSummary(version, { gate, measures, issues }) {
  const failed = new Set(
    gate.conditions.filter(({ status }) => status === "ERROR").map(({ metricKey }) => metricKey)
  );
  const debt = Number(measures.software_quality_maintainability_remediation_effort ?? 0);
  const important = issues.issues.filter((issue) =>
    issue.impacts?.some(({ softwareQuality, severity }) =>
      softwareQuality !== "MAINTAINABILITY" || severity === "HIGH" || severity === "BLOCKER"
    )
  );
  const lines = [
    `## SonarQube: Quality Gate ${gate.status === "OK" ? "passed" : "FAILED"}`,
    "",
    `SonarQube Community Build ${version}, profile "${PROFILE}", gate "${GATE}", commit \`${process.env.GITHUB_SHA ?? "local"}\``,
    "",
    "| Plan | Check | Target | Result | Status |",
    "|---|---|---|---|---|",
    ...CONDITIONS.map(
      (condition) =>
        `| ${condition.id} | ${condition.label} | ${formatTarget(condition)} | ${formatValue(condition.metric, measures[condition.metric])} | ${failed.has(condition.metric) ? "FAILED" : "ok"} |`
    ),
    "",
    `${measures.ncloc} lines of code, ${issues.total} open findings, technical debt ${Math.floor(debt / 60)} h ${debt % 60} min, coverage ${measures.coverage}%.`
  ];
  if (important.length > 0) {
    lines.push(
      "",
      "Blocker, high, security and reliability findings:",
      "",
      "| Severity | Rule | Where | Message |",
      "|---|---|---|---|",
      ...important.map(formatIssue)
    );
  }
  return `${lines.join("\n")}\n`;
}

function saveResults(summary, results) {
  mkdirSync(REPORT_DIR, { recursive: true });
  writeFileSync(`${REPORT_DIR}/summary.md`, summary);
  for (const [name, content] of Object.entries(results)) {
    writeFileSync(`${REPORT_DIR}/${name}.json`, `${JSON.stringify(content, null, 2)}\n`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

async function main() {
  if (!["localhost", "127.0.0.1"].includes(new URL(HOST).hostname)) {
    throw new Error(`SONAR_HOST_URL must point to this machine, not ${HOST}`);
  }
  for (const [file, command] of Object.entries(REQUIRED_FILES)) {
    if (!existsSync(file)) {
      throw new Error(`${file} is missing, run \`${command}\` first`);
    }
  }
  const projectKey = /^sonar\.projectKey=(.+)$/m.exec(readFileSync("sonar-project.properties", "utf8"))[1].trim();

  const version = await waitForServer();
  const token = await prepareProject(projectKey);
  runScanner(token);
  await waitForAnalysis();

  const results = await readResults(projectKey);
  const summary = buildSummary(version, results);
  saveResults(summary, results);
  console.log(`\n${summary}`);
  if (results.gate.status !== "OK") {
    process.exitCode = 1;
  }
}

await main();
