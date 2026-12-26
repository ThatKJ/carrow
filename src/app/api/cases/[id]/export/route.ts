import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await ctx.params;
  const db = getDb();

  const c = db
    .prepare("SELECT * FROM cases WHERE id = ? AND org_id = ?")
    .get(id, user.orgId) as Record<string, unknown> | undefined;
  if (!c) return NextResponse.json({ error: "Case not found." }, { status: 404 });

  const documents = db
    .prepare("SELECT id, filename, mime_type, sha256_hash, status, document_type, intent, language, overall_confidence, security_flags_json, created_at FROM documents WHERE case_id = ? AND org_id = ?")
    .all(id, user.orgId);

  const events = db
    .prepare("SELECT event_type, title, detail, actor_label, created_at FROM case_events WHERE case_id = ? AND org_id = ? ORDER BY created_at ASC")
    .all(id, user.orgId);

  const approvals = db
    .prepare("SELECT approval_type, title, status, requested_by, decided_by, decision_note, created_at, decided_at FROM approvals WHERE case_id = ? AND org_id = ? ORDER BY created_at ASC")
    .all(id, user.orgId);

  const dossier = {
    exportedAt: new Date().toISOString(),
    organisation: user.orgName,
    case: c,
    documents,
    timeline: events,
    approvals,
  };

  return new NextResponse(JSON.stringify(dossier, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="${String(c.case_number)}-dossier.json"`,
    },
  });
}
