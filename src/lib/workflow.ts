import { getDb, nextCaseNumber, ensureDefaultRoutingRules, withTransaction } from "./db";
import { recordAuditEvent } from "./audit";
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
  detectCaseContradictions,
  findNearDuplicateDocument,
} from "./case-intelligence";
import type { DocumentStatus, Priority } from "./types";

function getRoutingRule(orgId: string, intent: string): {
  department: string;
  default_sla_hours: number;
  requires_approval: number;
  priority: Priority;
} {
  ensureDefaultRoutingRules(orgId);
  const db = getDb();
  const row = db
    .prepare(
      "SELECT department, default_sla_hours, requires_approval, priority FROM routing_rules WHERE org_id = ? AND intent = ?"
    )
    .get(orgId, intent) as
    | {
        department: string;
        default_sla_hours: number;
        requires_approval: number;
        priority: Priority;
      }
    | undefined;
  return (
    row ?? {
      department: "Operations",
      default_sla_hours: 72,
      requires_approval: 1,
      priority: "normal",
    }
  );
}

function getOrgThreshold(orgId: string): number {
  const db = getDb();
  const row = db
    .prepare("SELECT confidence_threshold FROM organisations WHERE id = ?")
    .get(orgId) as { confidence_threshold: number } | undefined;
  return row?.confidence_threshold ?? 0.72;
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
  | { ok: true; documentId: string; caseId: string | null; duplicateOfId: string | null; status: DocumentStatus; securityFlagged: boolean }
  | { ok: false; error: string }
> {
  const validation = validateUploadFile(
    params.buffer,
    params.filename,
    params.declaredMime
  );
  if (!validation.ok) return validation;

  const db = getDb();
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

  // Check exact SHA-256 duplicate inside this org
  const dup = db
    .prepare(
      "SELECT id, case_id FROM documents WHERE org_id = ? AND sha256_hash = ? ORDER BY created_at ASC LIMIT 1"
    )
    .get(params.orgId, validation.sha256) as
    | { id: string; case_id: string | null }
    | undefined;

  const storageKey = savePrivateBlob(params.orgId, params.buffer, ext);
  const docId = generateId("doc");
  const now = new Date().toISOString();
  const mode = params.mode ?? "carrow_hybrid";

  db.prepare(`
    INSERT INTO documents (
      id, org_id, case_id, filename, mime_type, byte_size, sha256_hash, storage_key,
      channel, status, duplicate_of_id, uploaded_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'processing', ?, ?, ?, ?)
  `).run(
    docId,
    params.orgId,
    params.existingCaseId ?? null,
    safeName,
    validation.mimeType,
    params.buffer.length,
    validation.sha256,
    storageKey,
    params.channel,
    dup?.id ?? null,
    params.actorUserId ?? null,
    now,
    now
  );

  // Record idempotent processing job
  const jobId = generateId("job");
  const idemKey = `extract:${docId}:${mode}`;
  db.prepare(`
    INSERT OR IGNORE INTO jobs (id, org_id, job_type, entity_id, idempotency_key, status, attempts, max_attempts, created_at, updated_at)
    VALUES (?, ?, 'extract_document', ?, ?, 'running', 1, 3, ?, ?)
  `).run(jobId, params.orgId, docId, idemKey, now, now);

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

    const threshold = getOrgThreshold(params.orgId);
    const hasCritical = hasCriticalSecurityFlag(result.securityFlags);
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

    // Near-duplicate check (handles rescans of same letter with different SHA-256)
    const nearDup = !dup
      ? findNearDuplicateDocument(params.orgId, docId, result.ocrText)
      : null;

    let finalCaseId: string | null = params.existingCaseId ?? null;

    withTransaction(() => {
      // Store pages
      const pageStmt = db.prepare(`
        INSERT INTO document_pages (id, org_id, document_id, page_number, image_storage_key, width_px, height_px, ocr_text, avg_confidence)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const p of result.pages) {
        pageStmt.run(
          generateId("pg"),
          params.orgId,
          docId,
          p.pageNumber,
          p.imageStorageKey,
          p.widthPx,
          p.heightPx,
          p.ocrText,
          p.avgConfidence
        );
      }

      // Store extracted fields
      const fieldStmt = db.prepare(`
        INSERT INTO extracted_fields (
          id, org_id, document_id, field_key, field_label, field_value, normalized_value,
          confidence, page_number, bbox_json, source_span, extraction_method, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const f of result.fields) {
        fieldStmt.run(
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
          now
        );
      }

      // Link to existing case, match related case, or create a new case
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
        const matched = db
          .prepare(
            "SELECT id FROM cases WHERE org_id = ? AND UPPER(reference_number) = UPPER(?) LIMIT 1"
          )
          .get(params.orgId, refNumber) as { id: string } | undefined;
        if (matched) {
          possibleDuplicateCaseId = matched.id;
        }
      }
      if (!caseId && !possibleDuplicateCaseId && nearDup?.caseId) {
        possibleDuplicateCaseId = nearDup.caseId;
      }

      const rule = getRoutingRule(params.orgId, result.intent);
      const slaDeadline = extractedDeadline
        ? `${extractedDeadline}T17:00:00.000Z`
        : new Date(Date.now() + rule.default_sla_hours * 3600 * 1000).toISOString();

      if (!caseId) {
        caseId = generateId("cas");
        const caseNum = nextCaseNumber(params.orgId);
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

        db.prepare(`
          INSERT INTO cases (
            id, org_id, case_number, title, summary, status, priority, department,
            sender_name, sender_email, reference_number, deadline_at,
            missing_items_json, suggested_steps_json, draft_response,
            possible_duplicate_of_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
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
          now
        );

        db.prepare(`
          INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
          VALUES (?, ?, ?, 'case_created', ?, ?, ?, ?, ?)
        `).run(
          generateId("evt"),
          params.orgId,
          caseId,
          `Case ${caseNum} opened from correspondence`,
          `Source: ${safeName} · Intent: ${result.intent} · Confidence: ${Math.round(
            result.overallConfidence * 100
          )}%`,
          params.actorUserId ?? null,
          params.actorLabel,
          now
        );

        if (hasCritical) {
          db.prepare(`
            INSERT INTO approvals (
              id, org_id, case_id, document_id, approval_type, title, proposed_payload,
              rationale, evidence_summary, status, requested_by, created_at
            ) VALUES (?, ?, ?, ?, 'security_quarantine', ?, ?, ?, ?, 'pending', ?, ?)
          `).run(
            generateId("apr"),
            params.orgId,
            caseId,
            docId,
            `Security Quarantine: ${safeName}`,
            "Release document from quarantine and permit standard processing.",
            result.securityFlags.map((f) => f.message).join(" "),
            result.securityFlags.map((f) => `[${f.code}] ${f.evidence}`).join("\n"),
            params.actorLabel,
            now
          );
        } else if (rule.requires_approval && !dup) {
          db.prepare(`
            INSERT INTO approvals (
              id, org_id, case_id, document_id, approval_type, title, proposed_payload,
              rationale, evidence_summary, status, requested_by, created_at
            ) VALUES (?, ?, ?, ?, 'outbound_response', ?, ?, ?, ?, 'pending', ?, ?)
          `).run(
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
            now
          );
        }
      } else {
        db.prepare(`
          INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          generateId("evt"),
          params.orgId,
          caseId,
          dup ? "duplicate_detected" : "document_linked",
          dup ? `Exact duplicate upload detected: ${safeName}` : `Document attached: ${safeName}`,
          `Channel: ${params.channel} · SHA-256: ${validation.sha256.slice(0, 12)}…`,
          params.actorUserId ?? null,
          params.actorLabel,
          now
        );
        db.prepare("UPDATE cases SET updated_at = ? WHERE id = ? AND org_id = ?").run(
          now,
          caseId,
          params.orgId
        );
      }

      db.prepare(`
        UPDATE documents SET
          case_id = ?, page_count = ?, status = ?, document_type = ?, intent = ?, language = ?,
          urgency = ?, overall_confidence = ?, ocr_text = ?, pipeline_version = ?,
          processing_ms = ?, estimated_cost_usd = ?, security_flags_json = ?,
          quality_warnings_json = ?, updated_at = ?
        WHERE id = ? AND org_id = ?
      `).run(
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
        params.orgId
      );

      // Recompute cross-document contradictions for this case
      if (caseId) {
        const contradictions = detectCaseContradictions(params.orgId, caseId);
        db.prepare(
          "UPDATE cases SET contradictions_json = ?, updated_at = ? WHERE id = ? AND org_id = ?"
        ).run(JSON.stringify(contradictions), new Date().toISOString(), caseId, params.orgId);

        if (contradictions.length > 0 && params.existingCaseId) {
          db.prepare(`
            INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
            VALUES (?, ?, ?, 'contradiction_detected', ?, ?, NULL, 'Carrow Intelligence', ?)
          `).run(
            generateId("evt"),
            params.orgId,
            caseId,
            `Cross-document contradiction detected (${contradictions.length})`,
            contradictions.map((c) => c.summary).join(" | "),
            now
          );
        }
      }

      db.prepare(
        "UPDATE jobs SET status = 'completed', next_retry_at = NULL, updated_at = ? WHERE id = ?"
      ).run(new Date().toISOString(), jobId);

      recordAuditEvent({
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

      finalCaseId = caseId;
    });

    return {
      ok: true,
      documentId: docId,
      caseId: finalCaseId,
      duplicateOfId: dup?.id ?? null,
      status: docStatus,
      securityFlagged: hasCritical,
    };
  } catch (err) {
    // Clean up any rendered page blobs created before failure so storage never leaks orphans
    for (const k of savedPageKeys) {
      deletePrivateBlob(k);
    }
    const msg = err instanceof Error ? err.message : "Unknown extraction error";
    withTransaction(() => {
      db.prepare(
        "UPDATE documents SET status = 'failed', error_message = ?, updated_at = ? WHERE id = ?"
      ).run(msg, new Date().toISOString(), docId);
      db.prepare(
        "UPDATE jobs SET status = 'dead_letter', attempts = 3, last_error = ?, next_retry_at = ?, updated_at = ? WHERE id = ?"
      ).run(
        msg,
        new Date(Date.now() + 60_000).toISOString(),
        new Date().toISOString(),
        jobId
      );
      recordAuditEvent({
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
}): Promise<{ ok: true; overallConfidence: number; status: DocumentStatus } | { ok: false; error: string }> {
  const db = getDb();
  const doc = db
    .prepare(
      "SELECT id, storage_key, mime_type, filename FROM documents WHERE id = ? AND org_id = ?"
    )
    .get(params.documentId, params.orgId) as
    | { id: string; storage_key: string; mime_type: string; filename: string }
    | undefined;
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
  const threshold = getOrgThreshold(params.orgId);
  const hasCritical = hasCriticalSecurityFlag(result.securityFlags);
  const status: DocumentStatus = hasCritical
    ? "quarantined"
    : result.overallConfidence < threshold || result.qualityWarnings.length > 0
      ? "needs_review"
      : "extracted";

  withTransaction(() => {
    db.prepare("DELETE FROM document_pages WHERE document_id = ? AND org_id = ?").run(
      doc.id,
      params.orgId
    );
    db.prepare("DELETE FROM extracted_fields WHERE document_id = ? AND org_id = ?").run(
      doc.id,
      params.orgId
    );

    for (const p of result.pages) {
      db.prepare(`
        INSERT INTO document_pages (id, org_id, document_id, page_number, image_storage_key, width_px, height_px, ocr_text, avg_confidence)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        generateId("pg"),
        params.orgId,
        doc.id,
        p.pageNumber,
        p.imageStorageKey,
        p.widthPx,
        p.heightPx,
        p.ocrText,
        p.avgConfidence
      );
    }
    for (const f of result.fields) {
      db.prepare(`
        INSERT INTO extracted_fields (
          id, org_id, document_id, field_key, field_label, field_value, normalized_value,
          confidence, page_number, bbox_json, source_span, extraction_method, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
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
        now
      );
    }

    db.prepare(`
      UPDATE documents SET
        status = ?, page_count = ?, document_type = ?, intent = ?, language = ?,
        urgency = ?, overall_confidence = ?, ocr_text = ?, pipeline_version = ?,
        processing_ms = ?, estimated_cost_usd = ?, security_flags_json = ?,
        quality_warnings_json = ?, error_message = NULL, updated_at = ?
      WHERE id = ? AND org_id = ?
    `).run(
      status,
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
      params.orgId
    );

    recordAuditEvent({
      orgId: params.orgId,
      actorUserId: params.actorUserId,
      actorLabel: params.actorLabel,
      action: "document.reprocessed",
      entityType: "document",
      entityId: doc.id,
      payload: { mode: params.mode, status, overallConfidence: result.overallConfidence },
    });
  });

  return { ok: true, overallConfidence: result.overallConfidence, status };
}
