process.env.NODE_ENV = "test";
process.env.DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://ems:ems@localhost:5432/ems?schema=public";
process.env.JWT_SECRET = process.env.JWT_SECRET ?? "test-secret";
