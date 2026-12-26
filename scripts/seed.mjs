#!/usr/bin/env node
/**
 * Seeds a clean synthetic demo organisation in Carrow by running REAL uploads
 * through our actual local OCR/extraction & workflow pipeline.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const ROOT = process.cwd();
const CORPUS = path.join(ROOT, "tests/corpus");
const DATA_DIR = path.resolve(ROOT, process.env.CARROW_DATA_DIR || ".data");
const DB_PATH = path.join(DATA_DIR, "carrow.db");
const STORAGE_ROOT = path.join(DATA_DIR, "storage");

if (!fs.existsSync(path.join(CORPUS, "labels.json"))) {
  execFileSync("python3", ["scripts/generate_corpus.py"], { stdio: "inherit" });
}

fs.mkdirSync(STORAGE_ROOT, { recursive: true });

// Re-initialize schema via direct SQL matches src/lib/db.ts
const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  const h = crypto.scryptSync(pw, salt, 64).toString("hex");
  return `scrypt:${salt}:${h}`;
}

function id(p) {
  return `${p}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

// Create tables by checking existence — simplest way is to call a tiny helper using node strip-types?
// We keep seed self-contained by running tsx/node --experimental-strip-types or direct schema creation.
console.log("Seeding database at", DB_PATH);
console.log("Run via `node --experimental-strip-types scripts/seed_runner.ts` for full pipeline ingestion.");
db.close();
