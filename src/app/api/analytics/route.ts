import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { verifyAuditChain } from "@/lib/audit";

export async function GET() {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const db = getDb();
  const nowIso = new Date().toISOString();

  const totalDocs = (
    db.prepare("SELECT COUNT(*) as c FROM documents WHERE org_id = ?").get(user.orgId) as { c: number }
  ).c;
  const failedDocs = (
    db.prepare("SELECT COUNT(*) as c FROM documents WHERE org_id = ? AND status = 'failed'").get(user.orgId) as { c: number }
  ).c;
  const reviewDocs = (
    db.prepare("SELECT COUNT(*) as c FROM documents WHERE org_id = ? AND status IN ('needs_review','quarantined')").get(user.orgId) as { c: number }
  ).c;
  const quarantinedDocs = (
    db.prepare("SELECT COUNT(*) as c FROM documents WHERE org_id = ? AND status = 'quarantined'").get(user.orgId) as { c: number }
  ).c;
  const duplicateDocs = (
    db.prepare("SELECT COUNT(*) as c FROM documents WHERE org_id = ? AND duplicate_of_id IS NOT NULL").get(user.orgId) as { c: number }
  ).c;
  const openCases = (
    db.prepare("SELECT COUNT(*) as c FROM cases WHERE org_id = ? AND status NOT IN ('resolved','closed')").get(user.orgId) as { c: number }
  ).c;
  const closedCases = (
    db.prepare("SELECT COUNT(*) as c FROM cases WHERE org_id = ? AND status IN ('resolved','closed')").get(user.orgId) as { c: number }
  ).c;
  const overdueCases = (
    db.prepare("SELECT COUNT(*) as c FROM cases WHERE org_id = ? AND deadline_at IS NOT NULL AND deadline_at < ? AND status NOT IN ('resolved','closed')").get(user.orgId, nowIso) as { c: number }
  ).c;
  const pendingApprovals = (
    db.prepare("SELECT COUNT(*) as c FROM approvals WHERE org_id = ? AND status = 'pending'").get(user.orgId) as { c: number }
  ).c;
  const activeTaskLinks = (
    db.prepare("SELECT COUNT(*) as c FROM task_links WHERE org_id = ? AND status = 'active'").get(user.orgId) as { c: number }
  ).c;

  const fieldStats = db
    .prepare("SELECT COUNT(*) as total, SUM(human_corrected) as corrected FROM extracted_fields WHERE org_id = ? AND field_value IS NOT NULL")
    .get(user.orgId) as { total: number; corrected: number | null };
  const totalFields = fieldStats.total ?? 0;
  const correctedFields = fieldStats.corrected ?? 0;

  const latencyRow = db
    .prepare("SELECT AVG(processing_ms) as avg_ms, AVG(overall_confidence) as avg_conf, SUM(estimated_cost_usd) as total_cost FROM documents WHERE org_id = ? AND processing_ms > 0")
    .get(user.orgId) as { avg_ms: number | null; avg_conf: number | null; total_cost: number | null };

  const closedRows = db
    .prepare("SELECT created_at, closed_at FROM cases WHERE org_id = ? AND closed_at IS NOT NULL")
    .all(user.orgId) as Array<{ created_at: string; closed_at: string }>;
  const avgCompletionHours =
    closedRows.length > 0
      ? closedRows.reduce(
          (acc, r) =>
            acc + (new Date(r.closed_at).getTime() - new Date(r.created_at).getTime()) / 3600000,
          0
        ) / closedRows.length
      : null;

  const byIntent = db
    .prepare("SELECT COALESCE(intent, 'unknown') as label, COUNT(*) as count FROM documents WHERE org_id = ? GROUP BY intent ORDER BY count DESC")
    .all(user.orgId);

  const byLanguage = db
    .prepare("SELECT COALESCE(language, 'unknown') as label, COUNT(*) as count FROM documents WHERE org_id = ? GROUP BY language ORDER BY count DESC")
    .all(user.orgId);

  const byChannel = db
    .prepare("SELECT channel as label, COUNT(*) as count FROM documents WHERE org_id = ? GROUP BY channel ORDER BY count DESC")
    .all(user.orgId);

  const byCaseStatus = db
    .prepare("SELECT status as label, COUNT(*) as count FROM cases WHERE org_id = ? GROUP BY status ORDER BY count DESC")
    .all(user.orgId);

  const recentAudit = db
    .prepare("SELECT seq, action, actor_label, entity_type, entity_id, entry_hash, created_at FROM audit_events WHERE org_id = ? ORDER BY seq DESC LIMIT 8")
    .all(user.orgId);

  const chain = verifyAuditChain(user.orgId);

  return NextResponse.json({
    kpis: {
      totalDocs,
      processingSuccessRate: totalDocs > 0 ? Number((((totalDocs - failedDocs) / totalDocs) * 100).toFixed(1)) : 100,
      reviewRate: totalDocs > 0 ? Number(((reviewDocs / totalDocs) * 100).toFixed(1)) : 0,
      automationRate: totalDocs > 0 ? Number((((totalDocs - reviewDocs - failedDocs) / totalDocs) * 100).toFixed(1)) : 0,
      extractionErrorRate: totalFields > 0 ? Number(((correctedFields / totalFields) * 100).toFixed(1)) : 0,
      avgConfidence: Number(((latencyRow.avg_conf ?? 0) * 100).toFixed(1)),
      avgLatencyMs: Math.round(latencyRow.avg_ms ?? 0),
      estimatedCostUsd: Number((latencyRow.total_cost ?? 0).toFixed(4)),
      openCases,
      closedCases,
      overdueCases,
      pendingApprovals,
      activeTaskLinks,
      quarantinedDocs,
      duplicateDocs,
      avgCompletionHours: avgCompletionHours !== null ? Number(avgCompletionHours.toFixed(1)) : null,
    },
    breakdowns: { byIntent, byLanguage, byChannel, byCaseStatus },
    recentAudit,
    chain,
  });
}
