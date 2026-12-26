import { getDb, withTransaction } from "./db";
import { deletePrivateBlob } from "./storage";
import { recordAuditEvent } from "./audit";

/**
 * Auditable retention purge for closed cases/documents older than the
 * organisation's `default_retention_days` window (DPDP / GDPR purpose limitation).
 */
export function runRetentionPurgeForOrg(params: {
  orgId: string;
  actorUserId?: string | null;
  actorLabel: string;
  overrideDays?: number;
}): { purgedDocuments: number; purgedBlobs: number; cutoffIso: string } {
  const db = getDb();
  const org = db
    .prepare("SELECT default_retention_days FROM organisations WHERE id = ?")
    .get(params.orgId) as { default_retention_days: number } | undefined;
  const days = params.overrideDays ?? org?.default_retention_days ?? 365;
  const cutoffIso = new Date(Date.now() - days * 86400_000).toISOString();

  const expiredDocs = db
    .prepare(`
      SELECT d.id, d.storage_key
      FROM documents d
      LEFT JOIN cases c ON c.id = d.case_id AND c.org_id = d.org_id
      WHERE d.org_id = ?
        AND d.created_at < ?
        AND (d.case_id IS NULL OR c.status = 'closed')
    `)
    .all(params.orgId, cutoffIso) as Array<{ id: string; storage_key: string }>;

  let purgedBlobs = 0;
  withTransaction(() => {
    for (const doc of expiredDocs) {
      const pages = db
        .prepare("SELECT image_storage_key FROM document_pages WHERE document_id = ? AND org_id = ?")
        .all(doc.id, params.orgId) as Array<{ image_storage_key: string | null }>;
      for (const p of pages) {
        if (p.image_storage_key && p.image_storage_key !== doc.storage_key) {
          deletePrivateBlob(p.image_storage_key);
          purgedBlobs += 1;
        }
      }
      deletePrivateBlob(doc.storage_key);
      purgedBlobs += 1;
      db.prepare("DELETE FROM documents WHERE id = ? AND org_id = ?").run(doc.id, params.orgId);
    }

    recordAuditEvent({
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
        purgedBlobs,
      },
    });
  });

  return {
    purgedDocuments: expiredDocs.length,
    purgedBlobs,
    cutoffIso,
  };
}
