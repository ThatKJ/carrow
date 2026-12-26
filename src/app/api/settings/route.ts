import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { getDb, ensureDefaultRoutingRules } from "@/lib/db";
import { getExternalAdapterStatuses } from "@/lib/cloud-adapter";
import { recordAuditEvent } from "@/lib/audit";

export async function GET() {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;
  ensureDefaultRoutingRules(user.orgId);
  const db = getDb();

  const org = db
    .prepare("SELECT id, name, slug, domain, default_retention_days, confidence_threshold, local_only_extraction, created_at FROM organisations WHERE id = ?")
    .get(user.orgId);
  const team = db
    .prepare("SELECT id, name, email, role, created_at FROM users WHERE org_id = ? ORDER BY created_at ASC")
    .all(user.orgId);
  const invites = db
    .prepare("SELECT id, email, role, status, invited_by, expires_at, created_at FROM team_invites WHERE org_id = ? ORDER BY created_at DESC")
    .all(user.orgId);
  const routingRules = db
    .prepare("SELECT * FROM routing_rules WHERE org_id = ? ORDER BY intent ASC")
    .all(user.orgId);
  const apiKeys = db
    .prepare("SELECT id, name, key_prefix, scopes, last_used_at, revoked_at, created_by, created_at FROM api_keys WHERE org_id = ? ORDER BY created_at DESC")
    .all(user.orgId);
  const deadLetterJobs = db
    .prepare("SELECT id, job_type, entity_id, attempts, last_error, updated_at FROM jobs WHERE org_id = ? AND status = 'dead_letter' ORDER BY updated_at DESC LIMIT 20")
    .all(user.orgId);

  return NextResponse.json({
    org,
    team,
    invites,
    routingRules,
    apiKeys,
    deadLetterJobs,
    adapters: getExternalAdapterStatuses(),
  });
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
  const db = getDb();

  if (b.name !== undefined) {
    db.prepare("UPDATE organisations SET name = ? WHERE id = ?").run(b.name.trim(), user.orgId);
  }
  if (b.confidenceThreshold !== undefined) {
    db.prepare("UPDATE organisations SET confidence_threshold = ? WHERE id = ?").run(
      b.confidenceThreshold,
      user.orgId
    );
  }
  if (b.defaultRetentionDays !== undefined) {
    db.prepare("UPDATE organisations SET default_retention_days = ? WHERE id = ?").run(
      b.defaultRetentionDays,
      user.orgId
    );
  }
  if (b.localOnlyExtraction !== undefined) {
    db.prepare("UPDATE organisations SET local_only_extraction = ? WHERE id = ?").run(
      b.localOnlyExtraction ? 1 : 0,
      user.orgId
    );
  }
  if (b.routingRule) {
    const r = b.routingRule;
    db.prepare(`
      UPDATE routing_rules SET department = ?, default_sla_hours = ?, requires_approval = ?, priority = ?
      WHERE org_id = ? AND intent = ?
    `).run(r.department, r.defaultSlaHours, r.requiresApproval ? 1 : 0, r.priority, user.orgId, r.intent);
  }

  recordAuditEvent({
    orgId: user.orgId,
    actorUserId: user.id,
    actorLabel: `${user.name} (${user.email})`,
    action: "settings.updated",
    entityType: "organisation",
    entityId: user.orgId,
    payload: b as Record<string, unknown>,
  });

  return NextResponse.json({ ok: true });
}
