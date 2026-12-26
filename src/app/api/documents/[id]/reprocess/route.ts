import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { reprocessDocument } from "@/lib/workflow";

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(["owner", "admin", "reviewer", "operator"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await ctx.params;

  let mode: "tesseract_basic" | "carrow_hybrid" = "carrow_hybrid";
  try {
    const body = (await req.json()) as { mode?: string };
    if (body.mode === "tesseract_basic") mode = "tesseract_basic";
  } catch {
    // default hybrid
  }

  const out = await reprocessDocument({
    orgId: user.orgId,
    documentId: id,
    mode,
    actorUserId: user.id,
    actorLabel: `${user.name} (${user.email})`,
  });

  if (!out.ok) {
    return NextResponse.json({ error: out.error }, { status: 404 });
  }
  return NextResponse.json(out);
}
