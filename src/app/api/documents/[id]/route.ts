import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { getDb, withTransaction } from "@/lib/db";
import { recordAuditEvent } from "@/lib/audit";
import { generateId } from "@/lib/crypto-core";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await ctx.params;
  const db = getDb();

  const doc = db
    .prepare("SELECT * FROM documents WHERE id = ? AND org_id = ?")
    .get(id, user.orgId) as Record<string, unknown> | undefined;
  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const pages = db
    .prepare(
      "SELECT id, page_number, width_px, height_px, ocr_text, avg_confidence, CASE WHEN image_storage_key IS NOT NULL THEN 1 ELSE 0 END as has_image FROM document_pages WHERE document_id = ? AND org_id = ? ORDER BY page_number ASC"
    )
    .all(id, user.orgId);

  const fields = db
    .prepare(
      "SELECT * FROM extracted_fields WHERE document_id = ? AND org_id = ? ORDER BY rowid ASC"
    )
    .all(id, user.orgId);

  const linkedCase = doc.case_id
    ? db
        .prepare("SELECT id, case_number, title, status, department, priority, deadline_at FROM cases WHERE id = ? AND org_id = ?")
        .get(String(doc.case_id), user.orgId)
    : null;

  const duplicateDoc = doc.duplicate_of_id
    ? db
        .prepare("SELECT id, filename, created_at FROM documents WHERE id = ? AND org_id = ?")
        .get(String(doc.duplicate_of_id), user.orgId)
    : null;

  const availableCases = db
    .prepare("SELECT id, case_number, title FROM cases WHERE org_id = ? ORDER BY created_at DESC LIMIT 50")
    .all(user.orgId);

  return NextResponse.json({
    document: doc,
    pages,
    fields,
    linkedCase,
    duplicateDoc,
    availableCases,
  });
}

const patchSchema = z.object({
  action: z.enum(["update_field", "verify", "link_case"]).optional(),
  fieldId: z.string().optional(),
  value: z.string().max(1000).nullable().optional(),
  caseId: z.string().optional(),
});

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(["owner", "admin", "reviewer", "operator"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await ctx.params;
  const db = getDb();

  const doc = db
    .prepare("SELECT id, status, case_id, filename, security_flags_json FROM documents WHERE id = ? AND org_id = ?")
    .get(id, user.orgId) as
    | { id: string; status: string; case_id: string | null; filename: string; security_flags_json: string }
    | undefined;
  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const body = parsed.data;
  const now = new Date().toISOString();

  if (body.action === "update_field" && body.fieldId) {
    const field = db
      .prepare("SELECT id, field_key, field_label, field_value, original_value FROM extracted_fields WHERE id = ? AND document_id = ? AND org_id = ?")
      .get(body.fieldId, id, user.orgId) as
      | { id: string; field_key: string; field_label: string; field_value: string | null; original_value: string | null }
      | undefined;
    if (!field) {
      return NextResponse.json({ error: "Field not found." }, { status: 404 });
    }
    const nextVal = body.value ?? null;
    const orig = field.original_value ?? field.field_value;
    withTransaction(() => {
      db.prepare(`
        UPDATE extracted_fields
        SET field_value = ?, normalized_value = ?, human_corrected = 1, original_value = ?, corrected_by = ?, corrected_at = ?
        WHERE id = ? AND org_id = ?
      `).run(nextVal, nextVal, orig, user.name, now, field.id, user.orgId);

      // Sync key fields back to parent case when edited
      if (doc.case_id && field.field_key === "reference_number" && nextVal) {
        db.prepare("UPDATE cases SET reference_number = ?, updated_at = ? WHERE id = ? AND org_id = ?").run(
          nextVal,
          now,
          doc.case_id,
          user.orgId
        );
      }
      if (doc.case_id && field.field_key === "deadline_date" && nextVal) {
        const dt = new Date(nextVal.length === 10 ? `${nextVal}T17:00:00.000Z` : nextVal);
        if (!Number.isNaN(dt.getTime())) {
          db.prepare("UPDATE cases SET deadline_at = ?, updated_at = ? WHERE id = ? AND org_id = ?").run(
            dt.toISOString(),
            now,
            doc.case_id,
            user.orgId
          );
        }
      }

      recordAuditEvent({
        orgId: user.orgId,
        actorUserId: user.id,
        actorLabel: `${user.name} (${user.email})`,
        action: "field.corrected",
        entityType: "document",
        entityId: id,
        payload: { fieldKey: field.field_key, from: field.field_value, to: nextVal },
      });
    });

    return NextResponse.json({ ok: true });
  }

  if (body.action === "verify") {
    if (doc.status === "quarantined" && !["owner", "admin"].includes(user.role)) {
      return NextResponse.json(
        { error: "Only admins or owners can clear a security-quarantined document." },
        { status: 403 }
      );
    }
    withTransaction(() => {
      db.prepare("UPDATE documents SET status = 'verified', overall_confidence = MAX(overall_confidence, 0.95), updated_at = ? WHERE id = ? AND org_id = ?").run(
        now,
        id,
        user.orgId
      );
      if (doc.case_id) {
        db.prepare(`
          INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
          VALUES (?, ?, ?, 'document_verified', ?, ?, ?, ?, ?)
        `).run(
          generateId("evt"),
          user.orgId,
          doc.case_id,
          `Extraction verified for ${doc.filename}`,
          `Verified by ${user.name} (${user.role}).`,
          user.id,
          `${user.name} (${user.email})`,
          now
        );
      }
      recordAuditEvent({
        orgId: user.orgId,
        actorUserId: user.id,
        actorLabel: `${user.name} (${user.email})`,
        action: "document.verified",
        entityType: "document",
        entityId: id,
        payload: { previousStatus: doc.status },
      });
    });
    return NextResponse.json({ ok: true, status: "verified" });
  }

  if (body.action === "link_case" && body.caseId) {
    const targetCase = db
      .prepare("SELECT id, case_number FROM cases WHERE id = ? AND org_id = ?")
      .get(body.caseId, user.orgId) as { id: string; case_number: string } | undefined;
    if (!targetCase) {
      return NextResponse.json({ error: "Target case not found." }, { status: 404 });
    }
    db.prepare("UPDATE documents SET case_id = ?, updated_at = ? WHERE id = ? AND org_id = ?").run(
      targetCase.id,
      now,
      id,
      user.orgId
    );
    db.prepare(`
      INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
      VALUES (?, ?, ?, 'document_linked', ?, ?, ?, ?, ?)
    `).run(
      generateId("evt"),
      user.orgId,
      targetCase.id,
      `Document linked: ${doc.filename}`,
      `Manually linked by ${user.name}.`,
      user.id,
      `${user.name} (${user.email})`,
      now
    );
    recordAuditEvent({
      orgId: user.orgId,
      actorUserId: user.id,
      actorLabel: `${user.name} (${user.email})`,
      action: "document.linked_case",
      entityType: "document",
      entityId: id,
      payload: { caseId: targetCase.id, caseNumber: targetCase.case_number },
    });
    return NextResponse.json({ ok: true, caseId: targetCase.id });
  }

  return NextResponse.json({ error: "Unsupported patch action." }, { status: 400 });
}
