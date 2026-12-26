import { isWeakSessionSecret } from "./crypto-core";
import { isPostgresConfigured } from "./pg-adapter";
import { getS3ConfigFromEnv } from "./s3-storage";

export interface ConfigValidationReport {
  environment: string;
  validForProduction: boolean;
  errors: string[];
  warnings: string[];
  backends: {
    database: "postgres" | "sqlite";
    storage: "s3" | "local";
    rateLimit: "redis" | "postgres" | "memory";
  };
}

/**
 * Validates runtime configuration for production readiness.
 * Never returns raw secrets.
 */
export function validateRuntimeConfig(): ConfigValidationReport {
  const env = process.env.NODE_ENV || "development";
  const errors: string[] = [];
  const warnings: string[] = [];

  const pg = isPostgresConfigured();
  const s3 = Boolean(getS3ConfigFromEnv());
  const redis = Boolean(process.env.CARROW_REDIS_URL);

  if (env === "production") {
    if (isWeakSessionSecret(process.env.CARROW_SESSION_SECRET)) {
      errors.push("CARROW_SESSION_SECRET is missing or weak (<32 high-entropy chars).");
    }
    if (!pg && process.env.CARROW_ALLOW_SQLITE_IN_PROD !== "1") {
      errors.push("DATABASE_URL (PostgreSQL) is required in production; SQLite fallback is blocked.");
    }
    if (!s3) {
      warnings.push("CARROW_S3_BUCKET not set; falling back to local filesystem storage.");
    }
    if (!redis && !pg) {
      warnings.push("Neither CARROW_REDIS_URL nor DATABASE_URL set; rate limiter is single-instance in-memory.");
    }
    if (!(process.env.CARROW_APP_URL || "").startsWith("https://")) {
      warnings.push("CARROW_APP_URL is not https:// — Secure cookie flag will be disabled.");
    }
  }

  return {
    environment: env,
    validForProduction: errors.length === 0,
    errors,
    warnings,
    backends: {
      database: pg ? "postgres" : "sqlite",
      storage: s3 ? "s3" : "local",
      rateLimit: redis ? "redis" : pg ? "postgres" : "memory",
    },
  };
}
