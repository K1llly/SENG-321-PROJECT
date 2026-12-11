process.env.NODE_ENV = "test";

const databaseUrl =
  process.env.DATABASE_URL ?? "postgresql://ems:ems@localhost:5432/ems_test?schema=public";

if (process.env.RUN_INTEGRATION === "1") {
  const databaseName = new URL(databaseUrl).pathname.replace(/^\//, "");
  if (!databaseName.toLowerCase().includes("test")) {
    throw new Error(
      "RUN_INTEGRATION=1 requires a dedicated test database; the DATABASE_URL database name must contain 'test'."
    );
  }
}

process.env.DATABASE_URL = databaseUrl;
process.env.JWT_SECRET = process.env.JWT_SECRET ?? "test-secret";
