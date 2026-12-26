import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { sha256Hex, generateId } from "@/lib/crypto-core";
import { ingestAndProcessDocument } from "@/lib/workflow";
import { recordAuditEvent } from "@/lib/audit";

function lookupToken(rawToken: string) {
  const db = getDb();
  const hash = sha256Hex(rawToken);
  return db
    .prepare(`
      SELECT t.*, o.name as org_name, c.case_number
      FROM task_links t
      JOIN organisations o ON o.id = t.org_id
      JOIN cases c ON c.id = t.case_id
      WHERE t.token_hash = ?
    `)
    .get(hash) as
    | {
        id: string;
        org_id: string;
        case_id: string;
        title: string;
        instructions: string | null;
        recipient_name: string | null;
        requested_items_json: string;
        status: string;
        expires_at: string;
        org_name: string;
        case_number: string;
        view_count: number;
      }
    | undefined;
}

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ token: string }> }
) {
  const { token } = await ctx.params;
  if (!token || token.length < 16) {
    return NextResponse.json({ error: "Invalid TaskLink." }, { status: 404 });
  }
  const row = lookupToken(token);
  if (!row) {
    return NextResponse.json({ error: "TaskLink not found." }, { status: 404 });
  }
  if (row.status === "revoked") {
    return NextResponse.json({ error: "This TaskLink has been revoked." }, { status: 410 });
  }
  if (new Date(row.expires_at).getTime() < Date.now() && row.status === "active") {
    const db = getDb();
    db.prepare("UPDATE task_links SET status = 'expired' WHERE id = ?").run(row.id);
    return NextResponse.json({ error: "This TaskLink has expired." }, { status: 410 });
  }

  const db = getDb();
  db.prepare("UPDATE task_links SET view_count = view_count + 1 WHERE id = ?").run(row.id);

  // Return strictly minimal external-safe scope — ZERO internal notes/fields!
  return NextResponse.json({
    organisationName: row.org_name,
    caseNumber: row.case_number,
    title: row.title,
    instructions: row.instructions,
    recipientName: row.recipient_name,
    requestedItems: JSON.parse(row.requested_items_json || "[]"),
    status: row.status,
    expiresAt: row.expires_at,
  });
}

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ token: string }> }
) {
  const { token } = await ctx.params;
  const row = lookupToken(token);
  if (!row) return NextResponse.json({ error: "TaskLink not found." }, { status: 404 });
  if (row.status === "revoked") {
    return NextResponse.json({ error: "This TaskLink has been revoked." }, { status: 410 });
  }
  if (row.status === "submitted") {
    return NextResponse.json(
      { error: "This TaskLink has already been submitted." },
      { status: 409 }
    );
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return NextResponse.json({ error: "This TaskLink has expired." }, { status: 410 });
  }

  const form = await req.formData();
  const note = String(form.get("note") ?? "").slice(0, 2000).trim();
  const file = form.get("file");

  let uploadedDocId: string | null = null;
  if (file instanceof File && file.size > 0) {
    const buf = Buffer.from(await file.arrayBuffer());
    const out = await ingestAndProcessDocument({
      orgId: row.org_id,
      filename: file.name,
      buffer: buf,
      declaredMime: file.type,
      channel: "tasklink",
      actorUserId: null,
      actorLabel: `External TaskLink (${row.recipient_name || "Counterparty"})`,
      existingCaseId: row.case_id,
    });
    if (!out.ok) {
      return NextResponse.json({ error: out.error }, { status: 400 });
    }
    uploadedDocId = out.documentId;
  } else if (!note) {
    return NextResponse.json(
      { error: "Please attach a document or include a brief response note." },
      { status: 400 }
    );
  }

  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE task_links
    SET status = 'submitted', submission_note = ?, submitted_document_id = ?, submitted_at = ?
    WHERE id = ?
  `).run(note || null, uploadedDocId, now, row.id);

  db.prepare("UPDATE cases SET status = 'in_review', updated_at = ? WHERE id = ? AND org_id = ?").run(
    now,
    row.case_id,
    row.org_id
  );

  db.prepare(`
    INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
    VALUES (?, ?, ?, 'tasklink_submitted', ?, ?, NULL, ?, ?)
  `).run(
    generateId("evt"),
    row.org_id,
    row.case_id,
    `External TaskLink completed: ${row.title}`,
    note || "Supporting document uploaded via zero-login link.",
    row.recipient_name || "External Counterparty",
    now
  );

  recordAuditEvent({
    orgId: row.org_id,
    actorUserId: null,
    actorLabel: `External TaskLink (${row.recipient_name || "Counterparty"})`,
    action: "tasklink.submitted",
    entityType: "task_link",
    entityId: row.id,
    payload: { caseId: row.case_id, documentId: uploadedDocId, hasNote: Boolean(note) },
  });

  return NextResponse.json({ ok: true, submittedAt: now, documentId: uploadedDocId });
}
