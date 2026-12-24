import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

// Browser origins that may call the API. CORS_ORIGINS (comma separated) replaces the defaults.
// Localhost is only a default outside production.
export function resolveCorsOrigins(value: string | undefined, nodeEnv: string): (string | RegExp)[] {
  const configured = (value ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (configured.length > 0) {
    return configured;
  }
  const liveSite = "https://team23ems.vercel.app";
  return nodeEnv === "production" ? [liveSite] : [liveSite, /^http:\/\/localhost:\d+$/];
}

const nodeEnv = process.env.NODE_ENV ?? "development";

export const env = {
  nodeEnv,
  corsOrigins: resolveCorsOrigins(process.env.CORS_ORIGINS, nodeEnv),
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: required("DATABASE_URL"),
  jwtSecret: required("JWT_SECRET"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "1h",
  bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS ?? 10)
} as const;
