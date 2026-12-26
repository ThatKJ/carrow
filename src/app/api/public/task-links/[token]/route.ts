import { NextRequest, NextResponse } from "next/server";
import { withOrgDb, withSystemDb } from "@/lib/runtime-db";
import { sha256Hex, generateId } from "@/lib/crypto-core";
import { ingestAndProcessDocument } from "@/lib/workflow";
import { recordAuditEventAsync } from "@/lib/audit";
import { enforceDistributedRateLimit } from "@/lib/distributed-rate-limit";
import { checkRequestByteLimit, MAX_UPLOAD_BYTES } from "@/lib/storage";

interface TaskLinkLookupRow {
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

async function lookupToken(rawToken: string): Promise<TaskLinkLookupRow | undefined> {
  const hash = sha256Hex(rawToken);
  return withSystemDb(async (db) => {
    if (db.dialect === "postgres") {
      return db.get<TaskLinkLookupRow>(
        "SELECT * FROM public_lookup_task_link_by_hash(?)",
        [hash]
      );
    }
    return db.get<TaskLinkLookupRow>(
      `SELECT t.*, o.name as org_name, c.case_number
       FROM task_links t
       JOIN organisations o ON o.id = t.org_id
       JOIN cases c ON c.id = t.case_id
       WHERE t.token_hash = ?`,
      [hash]
    );
  });
}

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ token: string }> }
) {
  const limited = await enforceDistributedRateLimit(req, "tasklink:get", 60, 60_000);
  if (limited) return limited;

  const { token } = await ctx.params;
  if (!token || token.length < 16) {
    return NextResponse.json({ error: "Invalid TaskLink." }, { status: 404 });
  }
  const row = await lookupToken(token);
  if (!row) {
    return NextResponse.json({ error: "TaskLink not found." }, { status: 404 });
  }
  if (row.status === "revoked") {
    return NextResponse.json({ error: "This TaskLink has been revoked." }, { status: 410 });
  }
  if (
    row.status === "expired" ||
    (new Date(row.expires_at).getTime() <= Date.now() && row.status === "active")
  ) {
    await withOrgDb(row.org_id, (db) =>
      db.run("UPDATE task_links SET status = 'expired' WHERE id = ? AND org_id = ? AND status = 'active'", [
        row.id,
        row.org_id,
      ])
    );
    return NextResponse.json({ error: "This TaskLink has expired." }, { status: 410 });
  }

  await withOrgDb(row.org_id, (db) =>
    db.run("UPDATE task_links SET view_count = view_count + 1 WHERE id = ? AND org_id = ?", [
      row.id,
      row.org_id,
    ])
  );

  return NextResponse.json(
    {
      organisationName: row.org_name,
      caseNumber: row.case_number,
      title: row.title,
      instructions: row.instructions,
      recipientName: row.recipient_name,
      requestedItems: JSON.parse(row.requested_items_json || "[]"),
      status: row.status === "submitting" ? "active" : row.status,
      expiresAt: row.expires_at,
    },
    { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } }
  );
}

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ token: string }> }
) {
  const limited = await enforceDistributedRateLimit(req, "tasklink:post", 15, 60_000);
  if (limited) return limited;

  const sizeCheck = checkRequestByteLimit(
    req.headers.get("content-length"),
    MAX_UPLOAD_BYTES + 1024 * 1024
  );
  if (!sizeCheck.ok) {
    return NextResponse.json({ error: sizeCheck.error }, { status: 413 });
  }

  const { token } = await ctx.params;
  if (!token || token.length < 16) {
    return NextResponse.json({ error: "Invalid TaskLink." }, { status: 404 });
  }

  const row = await lookupToken(token);
  if (!row) return NextResponse.json({ error: "TaskLink not found." }, { status: 404 });
  if (row.status === "revoked") {
    return NextResponse.json({ error: "This TaskLink has been revoked." }, { status: 410 });
  }
  if (row.status === "submitted" || row.status === "submitting") {
    return NextResponse.json(
      { error: "This TaskLink has already been submitted." },
      { status: 409 }
    );
  }
  if (row.status === "expired" || new Date(row.expires_at).getTime() <= Date.now()) {
    await withOrgDb(row.org_id, (db) =>
      db.run("UPDATE task_links SET status = 'expired' WHERE id = ? AND org_id = ? AND status = 'active'", [
        row.id,
        row.org_id,
      ])
    );
    return NextResponse.json({ error: "This TaskLink has expired." }, { status: 410 });
  }

  const form = await req.formData();
  const note = String(form.get("note") ?? "").slice(0, 2000).trim();
  const file = form.get("file");

  if (!(file instanceof File && file.size > 0) && !note) {
    return NextResponse.json(
      { error: "Please attach a document or include a brief response note." },
      { status: 400 }
    );
  }
  if (file instanceof File && file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "Uploaded file exceeds 20 MB limit." },
      { status: 413 }
    );
  }

  const claimed = await withOrgDb(row.org_id, async (db) => {
    const res = await db.run(
      "UPDATE task_links SET status = 'submitting' WHERE id = ? AND org_id = ? AND status = 'active' AND expires_at > ?",
      [row.id, row.org_id, new Date().toISOString()]
    );
    return res.changes === 1;
  });

  if (!claimed) {
    return NextResponse.json(
      { error: "This TaskLink has already been submitted or expired." },
      { status: 409 }
    );
  }

  let uploadedDocId: string | null = null;
  try {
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
        await withOrgDb(row.org_id, (db) =>
          db.run("UPDATE task_links SET status = 'active' WHERE id = ? AND org_id = ? AND status = 'submitting'", [
            row.id,
            row.org_id,
          ])
        );
        return NextResponse.json({ error: out.error }, { status: 400 });
      }
      uploadedDocId = out.documentId;
    }

    const now = new Date().toISOString();
    await withOrgDb(row.org_id, async (db) => {
      const fin = await db.run(
        `UPDATE task_links
         SET status = 'submitted', submission_note = ?, submitted_document_id = ?, submitted_at = ?
         WHERE id = ? AND org_id = ? AND status = 'submitting'`,
        [note || null, uploadedDocId, now, row.id, row.org_id]
      );
      if (fin.changes !== 1) {
        throw new Error("TaskLink finalization conflict");
      }

      await db.run(
        "UPDATE cases SET status = 'in_review', updated_at = ? WHERE id = ? AND org_id = ?",
        [now, row.case_id, row.org_id]
      );

      await db.run(
        `INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
         VALUES (?, ?, ?, 'tasklink_submitted', ?, ?, NULL, ?, ?)`,
        [
          generateId("evt"),
          row.org_id,
          row.case_id,
          `External TaskLink completed: ${row.title}`,
          note || "Supporting document uploaded via zero-login link.",
          row.recipient_name || "External Counterparty",
          now,
        ]
      );

      await recordAuditEventAsync(db, {
        orgId: row.org_id,
        actorUserId: null,
        actorLabel: `External TaskLink (${row.recipient_name || "Counterparty"})`,
        action: "tasklink.submitted",
        entityType: "task_link",
        entityId: row.id,
        payload: { caseId: row.case_id, documentId: uploadedDocId, hasNote: Boolean(note) },
      });
    });

    return NextResponse.json(
      { ok: true, submittedAt: now, documentId: uploadedDocId },
      { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } }
    );
  } catch (err) {
    await withOrgDb(row.org_id, (db) =>
      db.run("UPDATE task_links SET status = 'active' WHERE id = ? AND org_id = ? AND status = 'submitting'", [
        row.id,
        row.org_id,
      ])
    );
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "TaskLink submission failed." },
      { status: 500 }
    );
  }
}
