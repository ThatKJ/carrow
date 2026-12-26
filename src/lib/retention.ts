import { withOrgDb } from "./runtime-db";
import { deleteBlobAuto } from "./s3-storage";
import { recordAuditEventAsync } from "./audit";
import { generateId } from "./crypto-core";

/**
 * Auditable, multi-tenant async retention purge for closed cases/documents older
 * than the organisation's `default_retention_days` window (works on PostgreSQL
 * with FORCE RLS and SQLite local dev).
 */
export async function runRetentionPurgeForOrg(params: {
  orgId: string;
  actorUserId?: string | null;
  actorLabel: string;
  overrideDays?: number;
}): Promise<{ purgedDocuments: number; purgedBlobs: number; cutoffIso: string }> {
  const toDelete = await withOrgDb(params.orgId, async (db) => {
    const org = await db.get<{ default_retention_days: number }>(
      "SELECT default_retention_days FROM organisations WHERE id = ?",
      [params.orgId]
    );
    const days = params.overrideDays ?? Number(org?.default_retention_days ?? 365);
    const cutoffIso = new Date(Date.now() - days * 86400_000).toISOString();

    const expiredDocs = await db.all<{ id: string; storage_key: string }>(
      `SELECT d.id, d.storage_key
       FROM documents d
       LEFT JOIN cases c ON c.id = d.case_id AND c.org_id = d.org_id
       WHERE d.org_id = ?
         AND d.created_at < ?
         AND (d.case_id IS NULL OR c.status = 'closed')`,
      [params.orgId, cutoffIso]
    );

    const blobKeys: string[] = [];
    for (const doc of expiredDocs) {
      const pages = await db.all<{ image_storage_key: string | null }>(
        "SELECT image_storage_key FROM document_pages WHERE document_id = ? AND org_id = ?",
        [doc.id, params.orgId]
      );
      for (const p of pages) {
        if (p.image_storage_key && p.image_storage_key !== doc.storage_key) {
          blobKeys.push(p.image_storage_key);
        }
      }
      blobKeys.push(doc.storage_key);
      await db.run("DELETE FROM documents WHERE id = ? AND org_id = ?", [doc.id, params.orgId]);
    }

    if (db.dialect === "postgres") {
      await db.run(
        `INSERT INTO retention_purge_runs (id, org_id, retention_days, purged_documents, purged_blobs, executed_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          generateId("ret"),
          params.orgId,
          days,
          expiredDocs.length,
          blobKeys.length,
          params.actorLabel,
        ]
      );
    }

    await recordAuditEventAsync(db, {
      orgId: params.orgId,
      actorUserId: params.actorUserId ?? null,
      actorLabel: params.actorLabel,
      action: "retention.purge_executed",
      entityType: "organisation",
      entityId: params.orgId,
      payload: {
        retentionDays: days,
        cutoffIso,
        purgedDocuments: expiredDocs.length,
        purgedBlobs: blobKeys.length,
      },
    });

    return {
      purgedDocuments: expiredDocs.length,
      blobKeys,
      cutoffIso,
    };
  });

  // Delete object blobs outside DB transaction so network/disk I/O doesn't hold DB locks
  let purgedBlobs = 0;
  for (const key of toDelete.blobKeys) {
    try {
      await deleteBlobAuto(params.orgId, key);
      purgedBlobs += 1;
    } catch {
      // ignore missing/already deleted blobs
    }
  }

  return {
    purgedDocuments: toDelete.purgedDocuments,
    purgedBlobs,
    cutoffIso: toDelete.cutoffIso,
  };
}
