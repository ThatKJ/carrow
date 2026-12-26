import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";
import { ingestAndProcessDocument } from "@/lib/workflow";
import { enforceDistributedRateLimit } from "@/lib/distributed-rate-limit";
import {
  checkRequestByteLimit,
  MAX_BATCH_UPLOAD_BYTES,
  MAX_UPLOAD_BYTES,
} from "@/lib/storage";

export async function GET(req: NextRequest) {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const intent = url.searchParams.get("intent");
  const language = url.searchParams.get("language");
  const security = url.searchParams.get("security");
  const q = url.searchParams.get("q")?.trim();

  const rows = await withOrgDb(user.orgId, async (db) => {
    const clauses = ["d.org_id = ?"];
    const args: (string | number)[] = [user.orgId];

    if (status && status !== "all") {
      clauses.push("d.status = ?");
      args.push(status);
    }
    if (intent && intent !== "all") {
      clauses.push("d.intent = ?");
      args.push(intent);
    }
    if (language && language !== "all") {
      clauses.push("d.language = ?");
      args.push(language);
    }
    if (security === "flagged") {
      clauses.push(
        db.dialect === "postgres"
          ? "d.security_flags_json::text != '[]'"
          : "d.security_flags_json != '[]'"
      );
    }
    if (q) {
      clauses.push("(d.filename LIKE ? OR d.ocr_text LIKE ? OR c.case_number LIKE ?)");
      const like = `%${q}%`;
      args.push(like, like, like);
    }

    return db.all(
      `SELECT d.*, c.case_number, c.title as case_title, c.department
       FROM documents d
       LEFT JOIN cases c ON c.id = d.case_id AND c.org_id = d.org_id
       WHERE ${clauses.join(" AND ")}
       ORDER BY d.created_at DESC
       LIMIT 200`,
      args
    );
  });

  return NextResponse.json({ documents: rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireSession(["owner", "admin", "reviewer", "operator"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const limited = await enforceDistributedRateLimit(req, "documents:upload", 30, 60_000, user.orgId);
  if (limited) return limited;

  const sizeCheck = checkRequestByteLimit(
    req.headers.get("content-length"),
    MAX_BATCH_UPLOAD_BYTES
  );
  if (!sizeCheck.ok) {
    return NextResponse.json({ error: sizeCheck.error }, { status: 413 });
  }

  try {
    const form = await req.formData();
    const files = form.getAll("files").filter((f): f is File => f instanceof File);
    const single = form.get("file");
    if (single instanceof File && files.length === 0) files.push(single);

    if (files.length === 0) {
      return NextResponse.json({ error: "No files uploaded." }, { status: 400 });
    }
    if (files.length > 20) {
      return NextResponse.json(
        { error: "Maximum 20 files per batch upload." },
        { status: 400 }
      );
    }

    let aggregateBytes = 0;
    for (const file of files) {
      if (file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: `File '${file.name}' exceeds 20 MB limit.` },
          { status: 413 }
        );
      }
      aggregateBytes += file.size;
      if (aggregateBytes > MAX_BATCH_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "Batch upload exceeds 25 MB aggregate limit." },
          { status: 413 }
        );
      }
    }

    const modeRaw = form.get("mode");
    const mode =
      modeRaw === "tesseract_basic" ? "tesseract_basic" : "carrow_hybrid";
    const existingCaseIdRaw = form.get("caseId");
    let existingCaseId: string | null = null;
    if (typeof existingCaseIdRaw === "string" && existingCaseIdRaw.length > 0) {
      const owns = await withOrgDb(user.orgId, (db) =>
        db.get("SELECT id FROM cases WHERE id = ? AND org_id = ?", [
          existingCaseIdRaw,
          user.orgId,
        ])
      );
      if (owns) existingCaseId = existingCaseIdRaw;
    }

    const channel = files.length > 1 ? "batch" : "upload";
    const results = [];
    for (const file of files) {
      const buf = Buffer.from(await file.arrayBuffer());
      const out = await ingestAndProcessDocument({
        orgId: user.orgId,
        filename: file.name,
        buffer: buf,
        declaredMime: file.type,
        channel,
        actorUserId: user.id,
        actorLabel: `${user.name} (${user.email})`,
        existingCaseId,
        mode,
      });
      results.push({ filename: file.name, ...out });
    }

    return NextResponse.json({ results }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed." },
      { status: 500 }
    );
  }
}
