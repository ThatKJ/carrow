import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await ctx.params;

  const dossier = await withOrgDb(user.orgId, async (db) => {
    const c = await db.get<Record<string, unknown>>(
      "SELECT * FROM cases WHERE id = ? AND org_id = ?",
      [id, user.orgId]
    );
    if (!c) return null;

    const documents = await db.all(
      "SELECT id, filename, mime_type, sha256_hash, status, document_type, intent, language, overall_confidence, security_flags_json, created_at FROM documents WHERE case_id = ? AND org_id = ?",
      [id, user.orgId]
    );
    const events = await db.all(
      "SELECT event_type, title, detail, actor_label, created_at FROM case_events WHERE case_id = ? AND org_id = ? ORDER BY created_at ASC",
      [id, user.orgId]
    );
    const approvals = await db.all(
      "SELECT approval_type, title, status, requested_by, decided_by, decision_note, created_at, decided_at FROM approvals WHERE case_id = ? AND org_id = ? ORDER BY created_at ASC",
      [id, user.orgId]
    );

    return {
      caseNumber: String(c.case_number),
      payload: {
        exportedAt: new Date().toISOString(),
        organisation: user.orgName,
        case: c,
        documents,
        timeline: events,
        approvals,
      },
    };
  });

  if (!dossier) return NextResponse.json({ error: "Case not found." }, { status: 404 });

  return new NextResponse(JSON.stringify(dossier.payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="${dossier.caseNumber}-dossier.json"`,
    },
  });
}
