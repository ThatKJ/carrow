import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { runRetentionPurgeForOrg } from "@/lib/retention";

export async function POST() {
  const auth = await requireSession(["owner", "admin"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const result = await runRetentionPurgeForOrg({
    orgId: user.orgId,
    actorUserId: user.id,
    actorLabel: `${user.name} (${user.email})`,
  });

  return NextResponse.json({ ok: true, ...result });
}
