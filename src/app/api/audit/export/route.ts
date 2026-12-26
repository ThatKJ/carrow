import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";
import { verifyAuditChainAsync } from "@/lib/audit";

function csvCell(v: unknown): string {
  const s = String(v ?? "");
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function GET(req: NextRequest) {
  const auth = await requireSession(["owner", "admin", "reviewer"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const format = new URL(req.url).searchParams.get("format") === "csv" ? "csv" : "json";

  const { rows, chain } = await withOrgDb(user.orgId, async (db) => {
    const events = await db.all<Record<string, unknown>>(
      "SELECT seq, id, actor_label, action, entity_type, entity_id, payload_json, prev_hash, entry_hash, created_at FROM audit_events WHERE org_id = ? ORDER BY seq ASC",
      [user.orgId]
    );
    const verified = await verifyAuditChainAsync(db, user.orgId);
    return { rows: events, chain: verified };
  });

  if (format === "csv") {
    const headers = [
      "seq",
      "id",
      "created_at",
      "actor_label",
      "action",
      "entity_type",
      "entity_id",
      "payload_json",
      "prev_hash",
      "entry_hash",
    ];
    const lines = [
      headers.join(","),
      ...rows.map((r) => headers.map((h) => csvCell(r[h])).join(",")),
    ];
    return new NextResponse(lines.join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="carrow-audit-${user.orgSlug}.csv"`,
      },
    });
  }

  return new NextResponse(
    JSON.stringify(
      { exportedAt: new Date().toISOString(), organisation: user.orgName, chain, events: rows },
      null,
      2
    ),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="carrow-audit-${user.orgSlug}.json"`,
      },
    }
  );
}
