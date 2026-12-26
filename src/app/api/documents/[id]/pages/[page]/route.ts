import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";
import { readBlobAuto } from "@/lib/s3-storage";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string; page: string }> }
) {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id, page } = await ctx.params;
  const pageNum = Number(page);
  if (!Number.isInteger(pageNum) || pageNum < 1) {
    return NextResponse.json({ error: "Invalid page number." }, { status: 400 });
  }

  const row = await withOrgDb(user.orgId, (db) =>
    db.get<{ image_storage_key: string | null }>(
      "SELECT image_storage_key FROM document_pages WHERE document_id = ? AND page_number = ? AND org_id = ?",
      [id, pageNum, user.orgId]
    )
  );

  if (!row || !row.image_storage_key) {
    return NextResponse.json({ error: "Rendered page image not available." }, { status: 404 });
  }

  try {
    const buf = await readBlobAuto(user.orgId, row.image_storage_key);
    const mime = row.image_storage_key.endsWith(".jpg")
      ? "image/jpeg"
      : row.image_storage_key.endsWith(".webp")
        ? "image/webp"
        : "image/png";
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": mime,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch {
    return NextResponse.json({ error: "Page image missing." }, { status: 404 });
  }
}
