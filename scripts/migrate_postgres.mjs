#!/usr/bin/env node
/**
 * Idempotent PostgreSQL migration runner for Carrow.
 * Usage:
 *   DATABASE_URL="postgres://..." node scripts/migrate_postgres.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { Client } from "pg";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("ERROR: DATABASE_URL is required.");
    process.exit(1);
  }

  const client = new Client({ connectionString: url });
  await client.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const migDir = path.resolve(process.cwd(), "migrations");
    const files = fs
      .readdirSync(migDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of files) {
      const exists = await client.query(
        "SELECT 1 FROM schema_migrations WHERE filename = $1",
        [file]
      );
      if (exists.rowCount && exists.rowCount > 0) {
        console.log(`[skip] ${file} already applied`);
        continue;
      }

      const sql = fs.readFileSync(path.join(migDir, file), "utf8");
      console.log(`[apply] ${file} ...`);
      await client.query(sql);
      await client.query(
        "INSERT INTO schema_migrations (filename) VALUES ($1)",
        [file]
      );
      console.log(`[ok] ${file}`);
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
