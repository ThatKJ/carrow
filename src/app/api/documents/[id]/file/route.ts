import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { readPrivateBlobForOrg } from "@/lib/storage";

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
    .prepare("SELECT storage_key, mime_type, filename FROM documents WHERE id = ? AND org_id = ?")
    .get(id, user.orgId) as
    | { storage_key: string; mime_type: string; filename: string }
    | undefined;
  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  try {
    const buf = readPrivateBlobForOrg(user.orgId, doc.storage_key);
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
