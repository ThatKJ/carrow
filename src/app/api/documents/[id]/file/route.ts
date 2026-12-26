import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";
import { readBlobAuto } from "@/lib/s3-storage";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await ctx.params;

  const doc = await withOrgDb(user.orgId, (db) =>
    db.get<{ storage_key: string; mime_type: string; filename: string }>(
      "SELECT storage_key, mime_type, filename FROM documents WHERE id = ? AND org_id = ?",
      [id, user.orgId]
    )
  );
  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  try {
    const buf = await readBlobAuto(user.orgId, doc.storage_key);
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": doc.mime_type,
        "Content-Disposition": `inline; filename="${doc.filename.replace(/"/g, "")}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch {
    return NextResponse.json({ error: "Stored file missing." }, { status: 404 });
  }
}
