import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { getDb, withTransaction } from "@/lib/db";
import { reprocessDocument } from "@/lib/workflow";
import { recordAuditEvent } from "@/lib/audit";

export async function POST(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(["owner", "admin", "operator"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await ctx.params;

  const db = getDb();
  const job = db
    .prepare("SELECT * FROM jobs WHERE id = ? AND org_id = ?")
    .get(id, user.orgId) as
    | {
        id: string;
        job_type: string;
        entity_id: string;
        status: string;
        attempts: number;
      }
    | undefined;

  if (!job) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }
  if (job.status !== "dead_letter" && job.status !== "failed") {
    return NextResponse.json(
      { error: `Only failed or dead-letter jobs can be retried (current: ${job.status}).` },
      { status: 409 }
    );
  }

  const now = new Date().toISOString();
  withTransaction(() => {
    db.prepare(
      "UPDATE jobs SET status = 'running', attempts = attempts + 1, last_error = NULL, next_retry_at = NULL, updated_at = ? WHERE id = ? AND org_id = ?"
    ).run(now, job.id, user.orgId);

    recordAuditEvent({
      orgId: user.orgId,
      actorUserId: user.id,
      actorLabel: `${user.name} (${user.email})`,
      action: "job.retried",
      entityType: "job",
      entityId: job.id,
      payload: { jobType: job.job_type, entityId: job.entity_id },
    });
  });

  if (job.job_type === "extract_document") {
    const out = await reprocessDocument({
      orgId: user.orgId,
      documentId: job.entity_id,
      mode: "carrow_hybrid",
      actorUserId: user.id,
      actorLabel: `${user.name} (${user.email})`,
    });
    if (!out.ok) {
      const backoffMs = Math.min(3600_000, 30_000 * Math.pow(2, job.attempts));
      db.prepare(
        "UPDATE jobs SET status = 'dead_letter', last_error = ?, next_retry_at = ?, updated_at = ? WHERE id = ? AND org_id = ?"
      ).run(
        out.error,
        new Date(Date.now() + backoffMs).toISOString(),
        new Date().toISOString(),
        job.id,
        user.orgId
      );
      return NextResponse.json({ error: out.error }, { status: 500 });
    }
    db.prepare(
      "UPDATE jobs SET status = 'completed', last_error = NULL, updated_at = ? WHERE id = ? AND org_id = ?"
    ).run(new Date().toISOString(), job.id, user.orgId);
    return NextResponse.json({ ok: true, status: "completed", documentStatus: out.status });
  }

  return NextResponse.json({ error: `Unsupported job type: ${job.job_type}` }, { status: 400 });
}
