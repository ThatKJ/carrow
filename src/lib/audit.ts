import { getDb } from "./db";
import { computeAuditHash, generateId } from "./crypto-core";
import type { RuntimeDbClient } from "./runtime-db";

export async function recordAuditEventAsync(
  db: RuntimeDbClient,
  params: {
    orgId: string;
    actorUserId?: string | null;
    actorLabel: string;
    action: string;
    entityType: string;
    entityId: string;
    payload?: Record<string, unknown>;
  }
): Promise<{ id: string; entryHash: string }> {
  const id = generateId("aud");
  const createdAt = new Date().toISOString();
  const payloadJson = JSON.stringify(params.payload ?? {});

  const last = await db.get<{ entry_hash: string }>(
    "SELECT entry_hash FROM audit_events WHERE org_id = ? ORDER BY seq DESC LIMIT 1",
    [params.orgId]
  );

  const prevHash = last?.entry_hash ?? "GENESIS";
  const entryHash = computeAuditHash(prevHash, {
    id,
    orgId: params.orgId,
    actorLabel: params.actorLabel,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    payloadJson,
    createdAt,
  });

  await db.run(
    `INSERT INTO audit_events (id, org_id, actor_user_id, actor_label, action, entity_type, entity_id, payload_json, prev_hash, entry_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      params.orgId,
      params.actorUserId ?? null,
      params.actorLabel,
      params.action,
      params.entityType,
      params.entityId,
      payloadJson,
      prevHash,
      entryHash,
      createdAt,
    ]
  );

  return { id, entryHash };
}

export async function verifyAuditChainAsync(
  db: RuntimeDbClient,
  orgId: string
): Promise<{
  valid: boolean;
  checkedCount: number;
  brokenAtSeq: number | null;
  latestHash: string | null;
}> {
  const rows = await db.all<{
    seq: number | string;
    id: string;
    org_id: string;
    actor_label: string;
    action: string;
    entity_type: string;
    entity_id: string;
    payload_json: string;
    prev_hash: string;
    entry_hash: string;
    created_at: string;
  }>(
    "SELECT seq, id, org_id, actor_label, action, entity_type, entity_id, payload_json, prev_hash, entry_hash, created_at FROM audit_events WHERE org_id = ? ORDER BY seq ASC",
    [orgId]
  );

  let expectedPrev = "GENESIS";
  for (const row of rows) {
    if (row.prev_hash !== expectedPrev) {
      return {
        valid: false,
        checkedCount: rows.length,
        brokenAtSeq: Number(row.seq),
        latestHash: row.entry_hash,
      };
    }
    const recomputed = computeAuditHash(expectedPrev, {
      id: row.id,
      orgId: row.org_id,
      actorLabel: row.actor_label,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      payloadJson: row.payload_json,
      createdAt: row.created_at,
    });
    if (recomputed !== row.entry_hash) {
      return {
        valid: false,
        checkedCount: rows.length,
        brokenAtSeq: Number(row.seq),
        latestHash: row.entry_hash,
      };
    }
    expectedPrev = row.entry_hash;
  }

  return {
    valid: true,
    checkedCount: rows.length,
    brokenAtSeq: null,
    latestHash: rows.length ? rows[rows.length - 1].entry_hash : null,
  };
}

export function recordAuditEvent(params: {
  orgId: string;
  actorUserId?: string | null;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId: string;
  payload?: Record<string, unknown>;
}): { id: string; entryHash: string } {
  const db = getDb();
  const id = generateId("aud");
  const createdAt = new Date().toISOString();
  const payloadJson = JSON.stringify(params.payload ?? {});

  const last = db
    .prepare(
      "SELECT entry_hash FROM audit_events WHERE org_id = ? ORDER BY seq DESC LIMIT 1"
    )
    .get(params.orgId) as { entry_hash: string } | undefined;

  const prevHash = last?.entry_hash ?? "GENESIS";
  const entryHash = computeAuditHash(prevHash, {
    id,
    orgId: params.orgId,
    actorLabel: params.actorLabel,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    payloadJson,
    createdAt,
  });

  db.prepare(`
    INSERT INTO audit_events (id, org_id, actor_user_id, actor_label, action, entity_type, entity_id, payload_json, prev_hash, entry_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.orgId,
    params.actorUserId ?? null,
    params.actorLabel,
    params.action,
    params.entityType,
    params.entityId,
    payloadJson,
    prevHash,
    entryHash,
    createdAt
  );

  return { id, entryHash };
}

export function verifyAuditChain(orgId: string): {
  valid: boolean;
  checkedCount: number;
  brokenAtSeq: number | null;
  latestHash: string | null;
} {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT seq, id, org_id, actor_label, action, entity_type, entity_id, payload_json, prev_hash, entry_hash, created_at FROM audit_events WHERE org_id = ? ORDER BY seq ASC"
    )
    .all(orgId) as Array<{
    seq: number;
    id: string;
    org_id: string;
    actor_label: string;
    action: string;
    entity_type: string;
    entity_id: string;
    payload_json: string;
    prev_hash: string;
    entry_hash: string;
    created_at: string;
  }>;

  let expectedPrev = "GENESIS";
  for (const row of rows) {
    if (row.prev_hash !== expectedPrev) {
      return {
        valid: false,
        checkedCount: rows.length,
        brokenAtSeq: row.seq,
        latestHash: row.entry_hash,
      };
    }
    const recomputed = computeAuditHash(expectedPrev, {
      id: row.id,
      orgId: row.org_id,
      actorLabel: row.actor_label,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      payloadJson: row.payload_json,
      createdAt: row.created_at,
    });
    if (recomputed !== row.entry_hash) {
      return {
        valid: false,
        checkedCount: rows.length,
        brokenAtSeq: row.seq,
        latestHash: row.entry_hash,
      };
    }
    expectedPrev = row.entry_hash;
  }

  return {
    valid: true,
    checkedCount: rows.length,
    brokenAtSeq: null,
    latestHash: rows.length ? rows[rows.length - 1].entry_hash : null,
  };
}
