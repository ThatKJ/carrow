import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { Client } from "pg";

const { S3ObjectStorageAdapter } = await import("../src/lib/s3-storage.ts");
const { checkPostgresRateLimit, REDIS_SLIDING_WINDOW_LUA } = await import(
  "../src/lib/distributed-rate-limit.ts"
);
const { closeAllPgPools } = await import("../src/lib/pg-adapter.ts");

// 1. Minimal real HTTP S3-compatible server (path-style: /:bucket/:key)
const objects = new Map();
let s3Server;
let s3Port;

// 2. Ephemeral Postgres 17 for real multi-instance distributed rate-limit verification
const pgDir = fs.mkdtempSync(path.join(os.tmpdir(), "carrow-rl-pg-"));
const pgData = path.join(pgDir, "data");
const pgLog = path.join(pgDir, "postgres.log");
const pgPort = 55433;
const pgUser = os.userInfo().username;
const adminUrl = `postgres://${pgUser}@127.0.0.1:${pgPort}/carrow_rl`;
const appUrl = `postgres://carrow_app:carrow_rl_pw@127.0.0.1:${pgPort}/carrow_rl`;

before(async () => {
  s3Server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    const key = decodeURIComponent(url.pathname.replace(/^\//, ""));
    if (req.method === "PUT") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      objects.set(key, {
        body: Buffer.concat(chunks),
        contentType: req.headers["content-type"] || "application/octet-stream",
      });
      res.writeHead(200, { ETag: '"mock-etag"' });
      res.end();
      return;
    }
    if (req.method === "HEAD") {
      if (!objects.has(key)) {
        res.writeHead(404);
        res.end();
        return;
      }
      const obj = objects.get(key);
      res.writeHead(200, {
        "Content-Length": String(obj.body.length),
        "Content-Type": obj.contentType,
      });
      res.end();
      return;
    }
    if (req.method === "GET") {
      if (!objects.has(key)) {
        res.writeHead(404);
        res.end("NoSuchKey");
        return;
      }
      const obj = objects.get(key);
      res.writeHead(200, {
        "Content-Type": obj.contentType,
        "Content-Length": String(obj.body.length),
      });
      res.end(obj.body);
      return;
    }
    if (req.method === "DELETE") {
      objects.delete(key);
      res.writeHead(204);
      res.end();
      return;
    }
    res.writeHead(405);
    res.end();
  });

  await new Promise((resolve) => {
    s3Server.listen(0, "127.0.0.1", () => {
      s3Port = s3Server.address().port;
      resolve();
    });
  });

  // Start ephemeral Postgres 17 for distributed rate-limit test
  execFileSync("initdb", ["-D", pgData, "-U", pgUser, "--auth=trust", "--no-locale", "-E", "UTF8"], {
    stdio: "pipe",
  });
  execFileSync(
    "pg_ctl",
    ["-D", pgData, "-l", pgLog, "-o", `-p ${pgPort} -k ${pgDir} -h 127.0.0.1`, "start"],
    { stdio: "pipe" }
  );
  const boot = new Client({
    connectionString: `postgres://${pgUser}@127.0.0.1:${pgPort}/postgres`,
  });
  await boot.connect();
  await boot.query("CREATE DATABASE carrow_rl");
  await boot.end();

  execFileSync("node", ["scripts/migrate_postgres.mjs"], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: adminUrl },
    stdio: "pipe",
  });
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query("ALTER ROLE carrow_app WITH LOGIN PASSWORD 'carrow_rl_pw'");
  await admin.end();
});

after(async () => {
  if (s3Server) await new Promise((r) => s3Server.close(r));
  await closeAllPgPools();
  try {
    execFileSync("pg_ctl", ["-D", pgData, "-m", "immediate", "stop"], { stdio: "pipe" });
  } catch {
    // ignore
  }
  fs.rmSync(pgDir, { recursive: true, force: true });
});

test("S3ObjectStorageAdapter uploads, validates tenant scoping, signs short-lived URLs, and deletes", async () => {
  const adapter = new S3ObjectStorageAdapter({
    bucket: "carrow-private",
    region: "us-east-1",
    endpoint: `http://127.0.0.1:${s3Port}`,
    accessKeyId: "test-access-key",
    secretAccessKey: "test-secret-key",
    forcePathStyle: true,
  });

  try {
    const content = Buffer.from("%PDF-1.4\nSynthetic COI Document\n", "utf8");
    const put = await adapter.putObjectForOrg({
      orgId: "org_northshore",
      buffer: content,
      filename: "coi-renewal.pdf",
      declaredMime: "application/pdf",
    });

    assert.ok(put.storageKey.startsWith("org_northshore/"));
    assert.equal(put.mimeType, "application/pdf");

    // Own org can read
    const downloaded = await adapter.getObjectForOrg("org_northshore", put.storageKey);
    assert.equal(downloaded.toString("utf8"), content.toString("utf8"));

    // Cross-tenant read & delete are blocked before network call
    await assert.rejects(
      () => adapter.getObjectForOrg("org_attacker", put.storageKey),
      /Cross-tenant/
    );
    await assert.rejects(
      () => adapter.deleteObjectForOrg("org_attacker", put.storageKey),
      /Cross-tenant/
    );

    // Short-lived signed URL (clamped max 900s) actually downloads from S3 server
    const signed = await adapter.getSignedDownloadUrlForOrg("org_northshore", put.storageKey, 9999);
    assert.equal(signed.expiresInSec, 900);
    assert.ok(signed.url.includes("X-Amz-Signature="));
    const httpRes = await fetch(signed.url);
    assert.equal(httpRes.status, 200);
    assert.equal(await httpRes.text(), content.toString("utf8"));

    // Reject disallowed file type (fake EXE)
    await assert.rejects(
      () =>
        adapter.putObjectForOrg({
          orgId: "org_northshore",
          buffer: Buffer.from([0x4d, 0x5a, 0x90, 0x00]),
          filename: "malware.pdf",
          declaredMime: "application/pdf",
        }),
      /Unsupported or mismatched file type/
    );

    // Secure delete + confirm missing
    await adapter.deleteObjectForOrg("org_northshore", put.storageKey);
    assert.equal(await adapter.headObjectForOrg("org_northshore", put.storageKey), false);
  } finally {
    adapter.destroy();
  }
});

test("distributed PostgreSQL rate limiter enforces consistent limits across concurrent instances", async () => {
  // Simulate 8 concurrent requests hitting the same bucket across separate app instances
  const results = await Promise.all(
    Array.from({ length: 8 }, () =>
      checkPostgresRateLimit({
        bucketKey: "auth:login:203.0.113.42",
        limit: 5,
        windowMs: 60_000,
        connectionString: appUrl,
      })
    )
  );
  const allowed = results.filter((r) => r.allowed).length;
  const blocked = results.filter((r) => !r.allowed).length;
  assert.equal(allowed, 5);
  assert.equal(blocked, 3);
  assert.ok(results.every((r) => r.backend === "postgres"));
  assert.ok(REDIS_SLIDING_WINDOW_LUA.includes("ZREMRANGEBYSCORE"));
});
