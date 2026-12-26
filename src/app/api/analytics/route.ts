import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";
import { verifyAuditChainAsync } from "@/lib/audit";

export async function GET() {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const nowIso = new Date().toISOString();

  const payload = await withOrgDb(user.orgId, async (db) => {
    const countOf = async (sql: string, args: unknown[]) => {
      const r = await db.get<{ c: string | number }>(sql, args);
      return Number(r?.c ?? 0);
    };

    const totalDocs = await countOf("SELECT COUNT(*) as c FROM documents WHERE org_id = ?", [user.orgId]);
    const failedDocs = await countOf("SELECT COUNT(*) as c FROM documents WHERE org_id = ? AND status = 'failed'", [user.orgId]);
    const reviewDocs = await countOf("SELECT COUNT(*) as c FROM documents WHERE org_id = ? AND status IN ('needs_review','quarantined')", [user.orgId]);
    const quarantinedDocs = await countOf("SELECT COUNT(*) as c FROM documents WHERE org_id = ? AND status = 'quarantined'", [user.orgId]);
    const duplicateDocs = await countOf("SELECT COUNT(*) as c FROM documents WHERE org_id = ? AND duplicate_of_id IS NOT NULL", [user.orgId]);
    const openCases = await countOf("SELECT COUNT(*) as c FROM cases WHERE org_id = ? AND status NOT IN ('resolved','closed')", [user.orgId]);
    const closedCases = await countOf("SELECT COUNT(*) as c FROM cases WHERE org_id = ? AND status IN ('resolved','closed')", [user.orgId]);
    const overdueCases = await countOf(
      "SELECT COUNT(*) as c FROM cases WHERE org_id = ? AND deadline_at IS NOT NULL AND deadline_at < ? AND status NOT IN ('resolved','closed')",
      [user.orgId, nowIso]
    );
    const pendingApprovals = await countOf("SELECT COUNT(*) as c FROM approvals WHERE org_id = ? AND status = 'pending'", [user.orgId]);
    const activeTaskLinks = await countOf("SELECT COUNT(*) as c FROM task_links WHERE org_id = ? AND status = 'active'", [user.orgId]);
    const completedTaskLinks = await countOf("SELECT COUNT(*) as c FROM task_links WHERE org_id = ? AND status = 'submitted'", [user.orgId]);
    const totalCases = openCases + closedCases;
    const slaComplianceRate =
      totalCases > 0 ? Number((((totalCases - overdueCases) / totalCases) * 100).toFixed(1)) : 100;
    const contradictionsDetected = await countOf(
      db.dialect === "postgres"
        ? "SELECT COUNT(*) as c FROM cases WHERE org_id = ? AND contradictions_json::text != '[]'"
        : "SELECT COUNT(*) as c FROM cases WHERE org_id = ? AND contradictions_json != '[]'",
      [user.orgId]
    );
    const byDepartmentBottlenecks = await db.all(
      "SELECT department as label, COUNT(*) as count FROM cases WHERE org_id = ? AND status NOT IN ('resolved','closed') GROUP BY department ORDER BY count DESC",
      [user.orgId]
    );

    const sumExpr =
      db.dialect === "postgres"
        ? "SUM(CASE WHEN human_corrected THEN 1 ELSE 0 END)"
        : "SUM(human_corrected)";
    const fieldStats = await db.get<{ total: string | number; corrected: string | number | null }>(
      `SELECT COUNT(*) as total, ${sumExpr} as corrected FROM extracted_fields WHERE org_id = ? AND field_value IS NOT NULL`,
      [user.orgId]
    );
    const totalFields = Number(fieldStats?.total ?? 0);
    const correctedFields = Number(fieldStats?.corrected ?? 0);

    const latencyRow = await db.get<{
      avg_ms: string | number | null;
      avg_conf: string | number | null;
      total_cost: string | number | null;
    }>(
      "SELECT AVG(processing_ms) as avg_ms, AVG(overall_confidence) as avg_conf, SUM(estimated_cost_usd) as total_cost FROM documents WHERE org_id = ? AND processing_ms > 0",
      [user.orgId]
    );

    const closedRows = await db.all<{ created_at: string; closed_at: string }>(
      "SELECT created_at, closed_at FROM cases WHERE org_id = ? AND closed_at IS NOT NULL",
      [user.orgId]
    );
    const avgCompletionHours =
      closedRows.length > 0
        ? closedRows.reduce(
            (acc, r) =>
              acc + (new Date(r.closed_at).getTime() - new Date(r.created_at).getTime()) / 3600000,
            0
          ) / closedRows.length
        : null;

    const byIntent = await db.all(
      "SELECT COALESCE(intent, 'unknown') as label, COUNT(*) as count FROM documents WHERE org_id = ? GROUP BY intent ORDER BY count DESC",
      [user.orgId]
    );
    const byLanguage = await db.all(
      "SELECT COALESCE(language, 'unknown') as label, COUNT(*) as count FROM documents WHERE org_id = ? GROUP BY language ORDER BY count DESC",
      [user.orgId]
    );
    const byChannel = await db.all(
      "SELECT channel as label, COUNT(*) as count FROM documents WHERE org_id = ? GROUP BY channel ORDER BY count DESC",
      [user.orgId]
    );
    const byCaseStatus = await db.all(
      "SELECT status as label, COUNT(*) as count FROM cases WHERE org_id = ? GROUP BY status ORDER BY count DESC",
      [user.orgId]
    );
    const recentAudit = await db.all(
      "SELECT seq, action, actor_label, entity_type, entity_id, entry_hash, created_at FROM audit_events WHERE org_id = ? ORDER BY seq DESC LIMIT 8",
      [user.orgId]
    );
    const chain = await verifyAuditChainAsync(db, user.orgId);

    return {
      kpis: {
        totalDocs,
        processingSuccessRate: totalDocs > 0 ? Number((((totalDocs - failedDocs) / totalDocs) * 100).toFixed(1)) : 100,
        reviewRate: totalDocs > 0 ? Number(((reviewDocs / totalDocs) * 100).toFixed(1)) : 0,
        automationRate: totalDocs > 0 ? Number((((totalDocs - reviewDocs - failedDocs) / totalDocs) * 100).toFixed(1)) : 0,
        extractionErrorRate: totalFields > 0 ? Number(((correctedFields / totalFields) * 100).toFixed(1)) : 0,
        avgConfidence: Number((Number(latencyRow?.avg_conf ?? 0) * 100).toFixed(1)),
        avgLatencyMs: Math.round(Number(latencyRow?.avg_ms ?? 0)),
        estimatedCostUsd: Number(Number(latencyRow?.total_cost ?? 0).toFixed(4)),
        openCases,
        closedCases,
        overdueCases,
        pendingApprovals,
        activeTaskLinks,
        completedTaskLinks,
        slaComplianceRate,
        contradictionsDetected,
        estimatedFollowUpsAvoided: Math.round(completedTaskLinks * 2.5 + closedCases * 1.5),
        estimatedHoursSaved: Number(((totalDocs * 12 + completedTaskLinks * 20) / 60).toFixed(1)),
        quarantinedDocs,
        duplicateDocs,
        avgCompletionHours: avgCompletionHours !== null ? Number(avgCompletionHours.toFixed(1)) : null,
      },
      breakdowns: { byIntent, byLanguage, byChannel, byCaseStatus, byDepartmentBottlenecks },
      recentAudit,
      chain,
    };
  });

  return NextResponse.json(payload);
}
