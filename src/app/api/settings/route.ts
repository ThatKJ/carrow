import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { withOrgDb, ensureDefaultRoutingRulesAsync } from "@/lib/runtime-db";
import { getExternalAdapterStatuses } from "@/lib/cloud-adapter";
import { recordAuditEventAsync } from "@/lib/audit";

export async function GET() {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const data = await withOrgDb(user.orgId, async (db) => {
    await ensureDefaultRoutingRulesAsync(db, user.orgId);

    const org = await db.get(
      "SELECT id, name, slug, domain, default_retention_days, confidence_threshold, local_only_extraction, created_at FROM organisations WHERE id = ?",
      [user.orgId]
    );
    const team = await db.all(
      "SELECT id, name, email, role, created_at FROM users WHERE org_id = ? ORDER BY created_at ASC",
      [user.orgId]
    );
    const invites = await db.all(
      "SELECT id, email, role, status, invited_by, expires_at, created_at FROM team_invites WHERE org_id = ? ORDER BY created_at DESC",
      [user.orgId]
    );
    const routingRules = await db.all(
      "SELECT * FROM routing_rules WHERE org_id = ? ORDER BY intent ASC",
      [user.orgId]
    );
    const apiKeys = await db.all(
      "SELECT id, name, key_prefix, scopes, last_used_at, expires_at, revoked_at, created_by, created_at FROM api_keys WHERE org_id = ? ORDER BY created_at DESC",
      [user.orgId]
    );
    const deadLetterJobs = await db.all(
      "SELECT id, job_type, entity_id, attempts, last_error, updated_at FROM jobs WHERE org_id = ? AND status = 'dead_letter' ORDER BY updated_at DESC LIMIT 20",
      [user.orgId]
    );

    return {
      org,
      team,
      invites,
      routingRules,
      apiKeys,
      deadLetterJobs,
      adapters: getExternalAdapterStatuses(),
    };
  });

  return NextResponse.json(data);
}

const patchSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  confidenceThreshold: z.number().min(0.3).max(0.98).optional(),
  defaultRetentionDays: z.number().int().min(30).max(3650).optional(),
  localOnlyExtraction: z.boolean().optional(),
  routingRule: z
    .object({
      intent: z.string(),
      department: z.string().min(2).max(40),
      defaultSlaHours: z.number().int().min(1).max(720),
      requiresApproval: z.boolean(),
      priority: z.enum(["low", "normal", "high", "critical"]),
    })
    .optional(),
});

export async function PATCH(req: NextRequest) {
  const auth = await requireSession(["owner", "admin"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings payload." }, { status: 400 });
  }
  const b = parsed.data;

  await withOrgDb(user.orgId, async (db) => {
    if (b.name !== undefined) {
      await db.run("UPDATE organisations SET name = ? WHERE id = ?", [b.name.trim(), user.orgId]);
    }
    if (b.confidenceThreshold !== undefined) {
      await db.run("UPDATE organisations SET confidence_threshold = ? WHERE id = ?", [
        b.confidenceThreshold,
        user.orgId,
      ]);
    }
    if (b.defaultRetentionDays !== undefined) {
      await db.run("UPDATE organisations SET default_retention_days = ? WHERE id = ?", [
        b.defaultRetentionDays,
        user.orgId,
      ]);
    }
    if (b.localOnlyExtraction !== undefined) {
      const val = db.dialect === "postgres" ? b.localOnlyExtraction : b.localOnlyExtraction ? 1 : 0;
      await db.run("UPDATE organisations SET local_only_extraction = ? WHERE id = ?", [
        val,
        user.orgId,
      ]);
    }
    if (b.routingRule) {
      const r = b.routingRule;
      const reqVal = db.dialect === "postgres" ? r.requiresApproval : r.requiresApproval ? 1 : 0;
      await db.run(
        `UPDATE routing_rules SET department = ?, default_sla_hours = ?, requires_approval = ?, priority = ?
         WHERE org_id = ? AND intent = ?`,
        [r.department, r.defaultSlaHours, reqVal, r.priority, user.orgId, r.intent]
      );
    }

    await recordAuditEventAsync(db, {
      orgId: user.orgId,
      actorUserId: user.id,
      actorLabel: `${user.name} (${user.email})`,
      action: "settings.updated",
      entityType: "organisation",
      entityId: user.orgId,
      payload: b as Record<string, unknown>,
    });
  });

  return NextResponse.json({ ok: true });
}
