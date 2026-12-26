import {
  withOrgDb,
  ensureDefaultRoutingRulesAsync,
  nextCaseNumberAsync,
  type RuntimeDbClient,
} from "./runtime-db";
import { recordAuditEventAsync } from "./audit";
import { generateId } from "./crypto-core";
import { selectExtractionProvider } from "./providers/index";
import { hasCriticalSecurityFlag } from "./security-scanner";
import {
  deletePrivateBlob,
  savePrivateBlob,
  sanitizeFilename,
  validateUploadFile,
} from "./storage";
import {
  detectCaseContradictionsAsync,
  findNearDuplicateDocumentAsync,
} from "./case-intelligence";
import type { DocumentStatus, Priority } from "./types";

async function getRoutingRule(
  db: RuntimeDbClient,
  orgId: string,
  intent: string
): Promise<{
  department: string;
  default_sla_hours: number;
  requires_approval: number;
  priority: Priority;
}> {
  await ensureDefaultRoutingRulesAsync(db, orgId);
  const row = await db.get<{
    department: string;
    default_sla_hours: number;
    requires_approval: number;
    priority: Priority;
  }>(
    "SELECT department, default_sla_hours, requires_approval, priority FROM routing_rules WHERE org_id = ? AND intent = ?",
    [orgId, intent]
  );
  return (
    row ?? {
      department: "Operations",
      default_sla_hours: 72,
      requires_approval: 1,
      priority: "normal",
    }
  );
}

async function getOrgThreshold(db: RuntimeDbClient, orgId: string): Promise<number> {
  const row = await db.get<{ confidence_threshold: number | string }>(
    "SELECT confidence_threshold FROM organisations WHERE id = ?",
    [orgId]
  );
  return Number(row?.confidence_threshold ?? 0.72);
}

export async function ingestAndProcessDocument(params: {
  orgId: string;
  filename: string;
  buffer: Buffer;
  declaredMime?: string;
  channel: "upload" | "batch" | "api" | "email" | "tasklink";
  actorUserId?: string | null;
  actorLabel: string;
  existingCaseId?: string | null;
  mode?: "tesseract_basic" | "carrow_hybrid";
}): Promise<
  | {
      ok: true;
      documentId: string;
      caseId: string | null;
      duplicateOfId: string | null;
      status: DocumentStatus;
      securityFlagged: boolean;
    }
  | { ok: false; error: string }
> {
  const validation = validateUploadFile(
    params.buffer,
    params.filename,
    params.declaredMime
  );
  if (!validation.ok) return validation;

  const safeName = sanitizeFilename(params.filename);
  const ext =
    validation.mimeType === "application/pdf"
      ? ".pdf"
      : validation.mimeType === "image/png"
        ? ".png"
        : validation.mimeType === "image/webp"
          ? ".webp"
          : validation.mimeType === "message/rfc822"
            ? ".eml"
            : validation.mimeType === "text/plain"
              ? ".txt"
              : ".jpg";

  const storageKey = savePrivateBlob(params.orgId, params.buffer, ext);
  const docId = generateId("doc");
  const jobId = generateId("job");
  const now = new Date().toISOString();
  const mode = params.mode ?? "carrow_hybrid";

  const dup = await withOrgDb(params.orgId, async (db) => {
    const existingDup = await db.get<{ id: string; case_id: string | null }>(
      "SELECT id, case_id FROM documents WHERE org_id = ? AND sha256_hash = ? ORDER BY created_at ASC LIMIT 1",
      [params.orgId, validation.sha256]
    );

    await db.run(
      `INSERT INTO documents (
        id, org_id, case_id, filename, mime_type, byte_size, sha256_hash, storage_key,
        channel, status, duplicate_of_id, uploaded_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'processing', ?, ?, ?, ?)`,
      [
        docId,
        params.orgId,
        params.existingCaseId ?? null,
        safeName,
        validation.mimeType,
        params.buffer.length,
        validation.sha256,
        storageKey,
        params.channel,
        existingDup?.id ?? null,
        params.actorUserId ?? null,
        now,
        now,
      ]
    );

    const idemKey = `extract:${docId}:${mode}`;
    const jobSql =
      db.dialect === "postgres"
        ? `INSERT INTO jobs (id, org_id, job_type, entity_id, idempotency_key, status, attempts, max_attempts, created_at, updated_at)
           VALUES (?, ?, 'extract_document', ?, ?, 'running', 1, 3, ?, ?) ON CONFLICT (idempotency_key) DO NOTHING`
        : `INSERT OR IGNORE INTO jobs (id, org_id, job_type, entity_id, idempotency_key, status, attempts, max_attempts, created_at, updated_at)
           VALUES (?, ?, 'extract_document', ?, ?, 'running', 1, 3, ?, ?)`;
    await db.run(jobSql, [jobId, params.orgId, docId, idemKey, now, now]);

    return existingDup;
  });

  const savedPageKeys: string[] = [];
  try {
    const provider = await selectExtractionProvider(params.orgId);
    const result = await provider.process({
      orgId: params.orgId,
      storageKey,
      mimeType: validation.mimeType,
      mode,
      savePageImages: true,
    });
    for (const p of result.pages) {
      if (p.imageStorageKey && p.imageStorageKey !== storageKey) {
        savedPageKeys.push(p.imageStorageKey);
      }
    }

    const hasCritical = hasCriticalSecurityFlag(result.securityFlags);

    const out = await withOrgDb(params.orgId, async (db) => {
      const threshold = await getOrgThreshold(db, params.orgId);
      let docStatus: DocumentStatus = "extracted";
      if (hasCritical) {
        docStatus = "quarantined";
      } else if (
        result.overallConfidence < threshold ||
        result.qualityWarnings.length > 0 ||
        Boolean(dup)
      ) {
        docStatus = "needs_review";
      }

      const nearDup = !dup
        ? await findNearDuplicateDocumentAsync(db, params.orgId, docId, result.ocrText)
        : null;

      for (const p of result.pages) {
        await db.run(
          `INSERT INTO document_pages (id, org_id, document_id, page_number, image_storage_key, width_px, height_px, ocr_text, avg_confidence)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            generateId("pg"),
            params.orgId,
            docId,
            p.pageNumber,
            p.imageStorageKey,
            p.widthPx,
            p.heightPx,
            p.ocrText,
            p.avgConfidence,
          ]
        );
      }

      for (const f of result.fields) {
        await db.run(
          `INSERT INTO extracted_fields (
            id, org_id, document_id, field_key, field_label, field_value, normalized_value,
            confidence, page_number, bbox_json, source_span, extraction_method, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            generateId("fld"),
            params.orgId,
            docId,
            f.fieldKey,
            f.fieldLabel,
            f.fieldValue,
            f.normalizedValue,
            f.confidence,
            f.pageNumber,
            f.bbox ? JSON.stringify(f.bbox) : null,
            f.sourceSpan,
            f.extractionMethod,
            now,
          ]
        );
      }

      const getVal = (k: string) =>
        result.fields.find((f) => f.fieldKey === k)?.normalizedValue ??
        result.fields.find((f) => f.fieldKey === k)?.fieldValue ??
        null;

      const senderName = getVal("sender_name");
      const senderEmail = getVal("sender_email");
      const refNumber = getVal("reference_number");
      const extractedDeadline = getVal("deadline_date");

      let caseId = params.existingCaseId ?? null;
      let possibleDuplicateCaseId: string | null = null;

      if (!caseId && dup?.case_id) {
        caseId = dup.case_id;
      } else if (!caseId && refNumber) {
        const matched = await db.get<{ id: string }>(
          "SELECT id FROM cases WHERE org_id = ? AND UPPER(reference_number) = UPPER(?) LIMIT 1",
          [params.orgId, refNumber]
        );
        if (matched) possibleDuplicateCaseId = matched.id;
      }
      if (!caseId && !possibleDuplicateCaseId && nearDup?.caseId) {
        possibleDuplicateCaseId = nearDup.caseId;
      }

      const rule = await getRoutingRule(db, params.orgId, result.intent);
      const slaDeadline = extractedDeadline
        ? `${extractedDeadline}T17:00:00.000Z`
        : new Date(Date.now() + Number(rule.default_sla_hours) * 3600 * 1000).toISOString();

      if (!caseId) {
        caseId = generateId("cas");
        const caseNum = await nextCaseNumberAsync(db, params.orgId);
        const niceIntent = result.intent
          .replace(/_/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase());
        const title = `${niceIntent}${senderName ? ` — ${senderName}` : ""}${
          refNumber ? ` (${refNumber})` : ""
        }`.slice(0, 140);

        const caseStatus = hasCritical
          ? "awaiting_approval"
          : docStatus === "needs_review"
            ? "in_review"
            : "open";
        const priority: Priority = hasCritical
          ? "critical"
          : result.urgency === "critical"
            ? "critical"
            : rule.priority === "high" || result.urgency === "high"
              ? "high"
              : "normal";

        await db.run(
          `INSERT INTO cases (
            id, org_id, case_number, title, summary, status, priority, department,
            sender_name, sender_email, reference_number, deadline_at,
            missing_items_json, suggested_steps_json, draft_response,
            possible_duplicate_of_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            caseId,
            params.orgId,
            caseNum,
            title,
            `Auto-created from ${safeName} (${params.channel}, ${result.language.toUpperCase()}). ${
              hasCritical
                ? "SECURITY QUARANTINE: critical prompt-injection or bypass pattern detected."
                : result.missingItems.length > 0
                  ? `${result.missingItems.length} missing item(s) detected.`
                  : "All core required fields detected."
            }`,
            caseStatus,
            priority,
            rule.department,
            senderName,
            senderEmail,
            refNumber,
            slaDeadline,
            JSON.stringify(result.missingItems),
            JSON.stringify(result.suggestedSteps),
            result.draftResponse,
            possibleDuplicateCaseId,
            now,
            now,
          ]
        );

        await db.run(
          `INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
           VALUES (?, ?, ?, 'case_created', ?, ?, ?, ?, ?)`,
          [
            generateId("evt"),
            params.orgId,
            caseId,
            `Case ${caseNum} opened from correspondence`,
            `Source: ${safeName} · Intent: ${result.intent} · Confidence: ${Math.round(
              result.overallConfidence * 100
            )}%`,
            params.actorUserId ?? null,
            params.actorLabel,
            now,
          ]
        );

        if (hasCritical) {
          await db.run(
            `INSERT INTO approvals (
              id, org_id, case_id, document_id, approval_type, title, proposed_payload,
              rationale, evidence_summary, status, requested_by, created_at
            ) VALUES (?, ?, ?, ?, 'security_quarantine', ?, ?, ?, ?, 'pending', ?, ?)`,
            [
              generateId("apr"),
              params.orgId,
              caseId,
              docId,
              `Security Quarantine: ${safeName}`,
              "Release document from quarantine and permit standard processing.",
              result.securityFlags.map((f) => f.message).join(" "),
              result.securityFlags.map((f) => `[${f.code}] ${f.evidence}`).join("\n"),
              params.actorLabel,
              now,
            ]
          );
        } else if (Number(rule.requires_approval) !== 0 && !dup) {
          await db.run(
            `INSERT INTO approvals (
              id, org_id, case_id, document_id, approval_type, title, proposed_payload,
              rationale, evidence_summary, status, requested_by, created_at
            ) VALUES (?, ?, ?, ?, 'outbound_response', ?, ?, ?, ?, 'pending', ?, ?)`,
            [
              generateId("apr"),
              params.orgId,
              caseId,
              docId,
              `Review acknowledgment draft — ${caseNum}`,
              result.draftResponse,
              `Policy requires human approval before sending outbound correspondence for ${result.intent.replace(
                /_/g,
                " "
              )}.`,
              `Doc: ${safeName} · Confidence: ${Math.round(result.overallConfidence * 100)}%`,
              params.actorLabel,
              now,
            ]
          );
        }
      } else {
        await db.run(
          `INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            generateId("evt"),
            params.orgId,
            caseId,
            dup ? "duplicate_detected" : "document_linked",
            dup ? `Exact duplicate upload detected: ${safeName}` : `Document attached: ${safeName}`,
            `Channel: ${params.channel} · SHA-256: ${validation.sha256.slice(0, 12)}…`,
            params.actorUserId ?? null,
            params.actorLabel,
            now,
          ]
        );
        await db.run("UPDATE cases SET updated_at = ? WHERE id = ? AND org_id = ?", [
          now,
          caseId,
          params.orgId,
        ]);
      }

      await db.run(
        `UPDATE documents SET
          case_id = ?, page_count = ?, status = ?, document_type = ?, intent = ?, language = ?,
          urgency = ?, overall_confidence = ?, ocr_text = ?, pipeline_version = ?,
          processing_ms = ?, estimated_cost_usd = ?, security_flags_json = ?,
          quality_warnings_json = ?, updated_at = ?
         WHERE id = ? AND org_id = ?`,
        [
          caseId,
          result.pages.length,
          docStatus,
          result.documentType,
          result.intent,
          result.language,
          result.urgency,
          result.overallConfidence,
          result.ocrText,
          result.pipelineVersion,
          result.processingMs,
          result.estimatedCostUsd,
          JSON.stringify(result.securityFlags),
          JSON.stringify(result.qualityWarnings),
          new Date().toISOString(),
          docId,
          params.orgId,
        ]
      );

      if (caseId) {
        const contradictions = await detectCaseContradictionsAsync(db, params.orgId, caseId);
        await db.run(
          "UPDATE cases SET contradictions_json = ?, updated_at = ? WHERE id = ? AND org_id = ?",
          [JSON.stringify(contradictions), new Date().toISOString(), caseId, params.orgId]
        );

        if (contradictions.length > 0 && params.existingCaseId) {
          await db.run(
            `INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
             VALUES (?, ?, ?, 'contradiction_detected', ?, ?, NULL, 'Carrow Intelligence', ?)`,
            [
              generateId("evt"),
              params.orgId,
              caseId,
              `Cross-document contradiction detected (${contradictions.length})`,
              contradictions.map((c) => c.summary).join(" | "),
              now,
            ]
          );
        }
      }

      await db.run(
        "UPDATE jobs SET status = 'completed', next_retry_at = NULL, updated_at = ? WHERE id = ? AND org_id = ?",
        [new Date().toISOString(), jobId, params.orgId]
      );

      await recordAuditEventAsync(db, {
        orgId: params.orgId,
        actorUserId: params.actorUserId,
        actorLabel: params.actorLabel,
        action: hasCritical ? "document.quarantined" : "document.processed",
        entityType: "document",
        entityId: docId,
        payload: {
          filename: safeName,
          channel: params.channel,
          caseId,
          sha256Prefix: validation.sha256.slice(0, 12),
          intent: result.intent,
          confidence: result.overallConfidence,
          duplicateOfId: dup?.id ?? null,
          nearDuplicateOfId: nearDup?.documentId ?? null,
          securityFlagCodes: result.securityFlags.map((f) => f.code),
        },
      });

      return { caseId, docStatus };
    });

    return {
      ok: true,
      documentId: docId,
      caseId: out.caseId,
      duplicateOfId: dup?.id ?? null,
      status: out.docStatus,
      securityFlagged: hasCritical,
    };
  } catch (err) {
    for (const k of savedPageKeys) {
      deletePrivateBlob(k);
    }
    const msg = err instanceof Error ? err.message : "Unknown extraction error";
    await withOrgDb(params.orgId, async (db) => {
      await db.run(
        "UPDATE documents SET status = 'failed', error_message = ?, updated_at = ? WHERE id = ? AND org_id = ?",
        [msg, new Date().toISOString(), docId, params.orgId]
      );
      await db.run(
        "UPDATE jobs SET status = 'dead_letter', attempts = 3, last_error = ?, next_retry_at = ?, updated_at = ? WHERE id = ? AND org_id = ?",
        [msg, new Date(Date.now() + 60_000).toISOString(), new Date().toISOString(), jobId, params.orgId]
      );
      await recordAuditEventAsync(db, {
        orgId: params.orgId,
        actorUserId: params.actorUserId,
        actorLabel: params.actorLabel,
        action: "document.failed",
        entityType: "document",
        entityId: docId,
        payload: { error: msg },
      });
    });
    return { ok: false, error: msg };
  }
}

export async function reprocessDocument(params: {
  orgId: string;
  documentId: string;
  mode: "tesseract_basic" | "carrow_hybrid";
  actorUserId: string;
  actorLabel: string;
}): Promise<
  | { ok: true; overallConfidence: number; status: DocumentStatus }
  | { ok: false; error: string }
> {
  const doc = await withOrgDb(params.orgId, (db) =>
    db.get<{ id: string; storage_key: string; mime_type: string; filename: string }>(
      "SELECT id, storage_key, mime_type, filename FROM documents WHERE id = ? AND org_id = ?",
      [params.documentId, params.orgId]
    )
  );
  if (!doc) return { ok: false, error: "Document not found." };

  const provider = await selectExtractionProvider(params.orgId);
  const result = await provider.process({
    orgId: params.orgId,
    storageKey: doc.storage_key,
    mimeType: doc.mime_type,
    mode: params.mode,
    savePageImages: true,
  });

  const now = new Date().toISOString();
  const hasCritical = hasCriticalSecurityFlag(result.securityFlags);

  const status = await withOrgDb(params.orgId, async (db) => {
    const threshold = await getOrgThreshold(db, params.orgId);
    const nextStatus: DocumentStatus = hasCritical
      ? "quarantined"
      : result.overallConfidence < threshold || result.qualityWarnings.length > 0
        ? "needs_review"
        : "extracted";

    await db.run("DELETE FROM document_pages WHERE document_id = ? AND org_id = ?", [
      doc.id,
      params.orgId,
    ]);
    await db.run("DELETE FROM extracted_fields WHERE document_id = ? AND org_id = ?", [
      doc.id,
      params.orgId,
    ]);

    for (const p of result.pages) {
      await db.run(
        `INSERT INTO document_pages (id, org_id, document_id, page_number, image_storage_key, width_px, height_px, ocr_text, avg_confidence)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          generateId("pg"),
          params.orgId,
          doc.id,
          p.pageNumber,
          p.imageStorageKey,
          p.widthPx,
          p.heightPx,
          p.ocrText,
          p.avgConfidence,
        ]
      );
    }
    for (const f of result.fields) {
      await db.run(
        `INSERT INTO extracted_fields (
          id, org_id, document_id, field_key, field_label, field_value, normalized_value,
          confidence, page_number, bbox_json, source_span, extraction_method, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          generateId("fld"),
          params.orgId,
          doc.id,
          f.fieldKey,
          f.fieldLabel,
          f.fieldValue,
          f.normalizedValue,
          f.confidence,
          f.pageNumber,
          f.bbox ? JSON.stringify(f.bbox) : null,
          f.sourceSpan,
          f.extractionMethod,
          now,
        ]
      );
    }

    await db.run(
      `UPDATE documents SET
        status = ?, page_count = ?, document_type = ?, intent = ?, language = ?,
        urgency = ?, overall_confidence = ?, ocr_text = ?, pipeline_version = ?,
        processing_ms = ?, estimated_cost_usd = ?, security_flags_json = ?,
        quality_warnings_json = ?, error_message = NULL, updated_at = ?
       WHERE id = ? AND org_id = ?`,
      [
        nextStatus,
        result.pages.length,
        result.documentType,
        result.intent,
        result.language,
        result.urgency,
        result.overallConfidence,
        result.ocrText,
        result.pipelineVersion,
        result.processingMs,
        result.estimatedCostUsd,
        JSON.stringify(result.securityFlags),
        JSON.stringify(result.qualityWarnings),
        now,
        doc.id,
        params.orgId,
      ]
    );

    await recordAuditEventAsync(db, {
      orgId: params.orgId,
      actorUserId: params.actorUserId,
      actorLabel: params.actorLabel,
      action: "document.reprocessed",
      entityType: "document",
      entityId: doc.id,
      payload: { mode: params.mode, status: nextStatus, overallConfidence: result.overallConfidence },
    });

    return nextStatus;
  });

  return { ok: true, overallConfidence: result.overallConfidence, status };
}
