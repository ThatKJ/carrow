import { NextRequest, NextResponse } from "next/server";
import { authenticateApiKey } from "@/lib/auth";
import { ingestAndProcessDocument } from "@/lib/workflow";
import { enforceDistributedRateLimit } from "@/lib/distributed-rate-limit";
import { checkRequestByteLimit, MAX_UPLOAD_BYTES } from "@/lib/storage";

export async function POST(req: NextRequest) {
  const preLimit = await enforceDistributedRateLimit(req, "ingest:ip", 60, 60_000);
  if (preLimit) return preLimit;

  const key = await authenticateApiKey(req.headers.get("authorization"));
  if (!key) {
    return NextResponse.json(
      { error: "Invalid or missing Bearer API key (prefix: crw_)." },
      { status: 401 }
    );
  }

  const keyLimit = await enforceDistributedRateLimit(req, "ingest:key", 60, 60_000, key.keyId);
  if (keyLimit) return keyLimit;

  const sizeCheck = checkRequestByteLimit(
    req.headers.get("content-length"),
    MAX_UPLOAD_BYTES + 1024 * 1024
  );
  if (!sizeCheck.ok) {
    return NextResponse.json({ error: sizeCheck.error }, { status: 413 });
  }

  try {
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "Missing multipart field `file`." }, { status: 400 });
      }
      const buf = Buffer.from(await file.arrayBuffer());
      const out = await ingestAndProcessDocument({
        orgId: key.orgId,
        filename: file.name,
        buffer: buf,
        declaredMime: file.type,
        channel: "api",
        actorUserId: null,
        actorLabel: `API Key: ${key.name}`,
      });
      return NextResponse.json(out, { status: out.ok ? 201 : 400 });
    }

    const json = (await req.json()) as {
      filename?: string;
      content?: string;
      channel?: "api" | "email";
    };
    if (!json.content || typeof json.content !== "string") {
      return NextResponse.json(
        { error: "Provide multipart `file` or JSON `{ filename, content }`." },
        { status: 400 }
      );
    }
    const out = await ingestAndProcessDocument({
      orgId: key.orgId,
      filename: json.filename || "api-correspondence.txt",
      buffer: Buffer.from(json.content, "utf8"),
      declaredMime: json.channel === "email" ? "message/rfc822" : "text/plain",
      channel: json.channel === "email" ? "email" : "api",
      actorUserId: null,
      actorLabel: `API Key: ${key.name}`,
    });
    return NextResponse.json(out, { status: out.ok ? 201 : 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Ingest failed." },
      { status: 500 }
    );
  }
}
