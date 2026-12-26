import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";
import { INDUSTRY_WORKFLOW_PACKS, getWorkflowPackById } from "@/lib/workflow-packs";
import { recordAuditEventAsync } from "@/lib/audit";

export async function GET() {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  return NextResponse.json({ packs: INDUSTRY_WORKFLOW_PACKS });
}

const applySchema = z.object({
  packId: z.string().min(2).max(60),
});

export async function POST(req: NextRequest) {
  const auth = await requireSession(["owner", "admin"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const parsed = applySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid workflow pack id." }, { status: 400 });
  }
  const pack = getWorkflowPackById(parsed.data.packId);
  if (!pack) {
    return NextResponse.json({ error: "Workflow pack not found." }, { status: 404 });
  }

  const now = new Date().toISOString();
  await withOrgDb(user.orgId, async (db) => {
    for (const r of pack.rules) {
      const reqVal = db.dialect === "postgres" ? r.requiresApproval : r.requiresApproval ? 1 : 0;
      const upsertSql =
        db.dialect === "postgres"
          ? `INSERT INTO routing_rules (id, org_id, intent, department, default_sla_hours, requires_approval, priority, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (org_id, intent) DO UPDATE SET
               department = EXCLUDED.department,
               default_sla_hours = EXCLUDED.default_sla_hours,
               requires_approval = EXCLUDED.requires_approval,
               priority = EXCLUDED.priority`
          : `INSERT INTO routing_rules (id, org_id, intent, department, default_sla_hours, requires_approval, priority, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(org_id, intent) DO UPDATE SET
               department = excluded.department,
               default_sla_hours = excluded.default_sla_hours,
               requires_approval = excluded.requires_approval,
               priority = excluded.priority`;
      await db.run(upsertSql, [
        `rr_${user.orgId}_${r.intent}`,
        user.orgId,
        r.intent,
        r.department,
        r.defaultSlaHours,
        reqVal,
        r.priority,
        now,
      ]);
    }

    await recordAuditEventAsync(db, {
      orgId: user.orgId,
      actorUserId: user.id,
      actorLabel: `${user.name} (${user.email})`,
      action: "org.workflow_pack_applied",
      entityType: "organisation",
      entityId: user.orgId,
      payload: { packId: pack.id, packName: pack.name, rulesUpdated: pack.rules.length },
    });
  });

  return NextResponse.json({ ok: true, packId: pack.id, packName: pack.name });
}
