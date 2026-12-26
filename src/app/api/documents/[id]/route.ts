import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";
import { recordAuditEventAsync } from "@/lib/audit";
import { generateId } from "@/lib/crypto-core";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await ctx.params;

  const data = await withOrgDb(user.orgId, async (db) => {
    const doc = await db.get<Record<string, unknown>>(
      "SELECT * FROM documents WHERE id = ? AND org_id = ?",
      [id, user.orgId]
    );
    if (!doc) return null;

    const pages = await db.all(
      "SELECT id, page_number, width_px, height_px, ocr_text, avg_confidence, CASE WHEN image_storage_key IS NOT NULL THEN 1 ELSE 0 END as has_image FROM document_pages WHERE document_id = ? AND org_id = ? ORDER BY page_number ASC",
      [id, user.orgId]
    );

    const fields = await db.all(
      "SELECT * FROM extracted_fields WHERE document_id = ? AND org_id = ? ORDER BY created_at ASC, id ASC",
      [id, user.orgId]
    );

    const linkedCase = doc.case_id
      ? await db.get(
          "SELECT id, case_number, title, status, department, priority, deadline_at FROM cases WHERE id = ? AND org_id = ?",
          [String(doc.case_id), user.orgId]
        )
      : null;

    const duplicateDoc = doc.duplicate_of_id
      ? await db.get(
          "SELECT id, filename, created_at FROM documents WHERE id = ? AND org_id = ?",
          [String(doc.duplicate_of_id), user.orgId]
        )
      : null;

    const availableCases = await db.all(
      "SELECT id, case_number, title FROM cases WHERE org_id = ? ORDER BY created_at DESC LIMIT 50",
      [user.orgId]
    );

    return { document: doc, pages, fields, linkedCase, duplicateDoc, availableCases };
  });

  if (!data) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }
  return NextResponse.json(data);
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

  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const body = parsed.data;
  const now = new Date().toISOString();

  const outcome = await withOrgDb(user.orgId, async (db): Promise<{ status: number; body: Record<string, unknown> }> => {
    const doc = await db.get<{
      id: string;
      status: string;
      case_id: string | null;
      filename: string;
    }>("SELECT id, status, case_id, filename FROM documents WHERE id = ? AND org_id = ?", [
      id,
      user.orgId,
    ]);
    if (!doc) return { status: 404, body: { error: "Document not found." } };

    if (body.action === "update_field" && body.fieldId) {
      const field = await db.get<{
        id: string;
        field_key: string;
        field_value: string | null;
        original_value: string | null;
      }>(
        "SELECT id, field_key, field_value, original_value FROM extracted_fields WHERE id = ? AND document_id = ? AND org_id = ?",
        [body.fieldId, id, user.orgId]
      );
      if (!field) return { status: 404, body: { error: "Field not found." } };

      const nextVal = body.value ?? null;
      const orig = field.original_value ?? field.field_value;
      const corrVal = db.dialect === "postgres" ? true : 1;
      await db.run(
        `UPDATE extracted_fields
         SET field_value = ?, normalized_value = ?, human_corrected = ?, original_value = ?, corrected_by = ?, corrected_at = ?
         WHERE id = ? AND org_id = ?`,
        [nextVal, nextVal, corrVal, orig, user.name, now, field.id, user.orgId]
      );

      if (doc.case_id && field.field_key === "reference_number" && nextVal) {
        await db.run(
          "UPDATE cases SET reference_number = ?, updated_at = ? WHERE id = ? AND org_id = ?",
          [nextVal, now, doc.case_id, user.orgId]
        );
      }
      if (doc.case_id && field.field_key === "deadline_date" && nextVal) {
        const dt = new Date(nextVal.length === 10 ? `${nextVal}T17:00:00.000Z` : nextVal);
        if (!Number.isNaN(dt.getTime())) {
          await db.run(
            "UPDATE cases SET deadline_at = ?, updated_at = ? WHERE id = ? AND org_id = ?",
            [dt.toISOString(), now, doc.case_id, user.orgId]
          );
        }
      }

      await recordAuditEventAsync(db, {
        orgId: user.orgId,
        actorUserId: user.id,
        actorLabel: `${user.name} (${user.email})`,
        action: "field.corrected",
        entityType: "document",
        entityId: id,
        payload: { fieldKey: field.field_key, from: field.field_value, to: nextVal },
      });
      return { status: 200, body: { ok: true } };
    }

    if (body.action === "verify") {
      if (doc.status === "quarantined" && !["owner", "admin"].includes(user.role)) {
        return {
          status: 403,
          body: { error: "Only admins or owners can clear a security-quarantined document." },
        };
      }
      const confExpr =
        db.dialect === "postgres"
          ? "GREATEST(overall_confidence, 0.95)"
          : "MAX(overall_confidence, 0.95)";
      await db.run(
        `UPDATE documents SET status = 'verified', overall_confidence = ${confExpr}, updated_at = ? WHERE id = ? AND org_id = ?`,
        [now, id, user.orgId]
      );
      if (doc.case_id) {
        await db.run(
          `INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
           VALUES (?, ?, ?, 'document_verified', ?, ?, ?, ?, ?)`,
          [
            generateId("evt"),
            user.orgId,
            doc.case_id,
            `Extraction verified for ${doc.filename}`,
            `Verified by ${user.name} (${user.role}).`,
            user.id,
            `${user.name} (${user.email})`,
            now,
          ]
        );
      }
      await recordAuditEventAsync(db, {
        orgId: user.orgId,
        actorUserId: user.id,
        actorLabel: `${user.name} (${user.email})`,
        action: "document.verified",
        entityType: "document",
        entityId: id,
        payload: { previousStatus: doc.status },
      });
      return { status: 200, body: { ok: true, status: "verified" } };
    }

    if (body.action === "link_case" && body.caseId) {
      const targetCase = await db.get<{ id: string; case_number: string }>(
        "SELECT id, case_number FROM cases WHERE id = ? AND org_id = ?",
        [body.caseId, user.orgId]
      );
      if (!targetCase) return { status: 404, body: { error: "Target case not found." } };

      await db.run("UPDATE documents SET case_id = ?, updated_at = ? WHERE id = ? AND org_id = ?", [
        targetCase.id,
        now,
        id,
        user.orgId,
      ]);
      await db.run(
        `INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
         VALUES (?, ?, ?, 'document_linked', ?, ?, ?, ?, ?)`,
        [
          generateId("evt"),
          user.orgId,
          targetCase.id,
          `Document linked: ${doc.filename}`,
          `Manually linked by ${user.name}.`,
          user.id,
          `${user.name} (${user.email})`,
          now,
        ]
      );
      await recordAuditEventAsync(db, {
        orgId: user.orgId,
        actorUserId: user.id,
        actorLabel: `${user.name} (${user.email})`,
        action: "document.linked_case",
        entityType: "document",
        entityId: id,
        payload: { caseId: targetCase.id, caseNumber: targetCase.case_number },
      });
      return { status: 200, body: { ok: true, caseId: targetCase.id } };
    }

    return { status: 400, body: { error: "Unsupported patch action." } };
  });

  return NextResponse.json(outcome.body, { status: outcome.status });
}
