import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";
import { reprocessDocument } from "@/lib/workflow";
import { recordAuditEventAsync } from "@/lib/audit";

export async function POST(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(["owner", "admin", "operator"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await ctx.params;

  const jobCheck = await withOrgDb(
    user.orgId,
    async (db): Promise<
      | { ok: true; job: { id: string; job_type: string; entity_id: string; attempts: number } }
      | { ok: false; status: number; error: string }
    > => {
      const job = await db.get<{
        id: string;
        job_type: string;
        entity_id: string;
        status: string;
        attempts: number;
      }>("SELECT * FROM jobs WHERE id = ? AND org_id = ?", [id, user.orgId]);

      if (!job) return { ok: false, status: 404, error: "Job not found." };
      if (job.status !== "dead_letter" && job.status !== "failed") {
        return {
          ok: false,
          status: 409,
          error: `Only failed or dead-letter jobs can be retried (current: ${job.status}).`,
        };
      }

      const now = new Date().toISOString();
      await db.run(
        "UPDATE jobs SET status = 'running', attempts = attempts + 1, last_error = NULL, next_retry_at = NULL, updated_at = ? WHERE id = ? AND org_id = ?",
        [now, job.id, user.orgId]
      );
      await recordAuditEventAsync(db, {
        orgId: user.orgId,
        actorUserId: user.id,
        actorLabel: `${user.name} (${user.email})`,
        action: "job.retried",
        entityType: "job",
        entityId: job.id,
        payload: { jobType: job.job_type, entityId: job.entity_id },
      });
      return { ok: true, job };
    }
  );

  if (!jobCheck.ok) {
    return NextResponse.json({ error: jobCheck.error }, { status: jobCheck.status });
  }
  const { job } = jobCheck;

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
      await withOrgDb(user.orgId, (db) =>
        db.run(
          "UPDATE jobs SET status = 'dead_letter', last_error = ?, next_retry_at = ?, updated_at = ? WHERE id = ? AND org_id = ?",
          [
            out.error,
            new Date(Date.now() + backoffMs).toISOString(),
            new Date().toISOString(),
            job.id,
            user.orgId,
          ]
        )
      );
      return NextResponse.json({ error: out.error }, { status: 500 });
    }
    await withOrgDb(user.orgId, (db) =>
      db.run(
        "UPDATE jobs SET status = 'completed', last_error = NULL, updated_at = ? WHERE id = ? AND org_id = ?",
        [new Date().toISOString(), job.id, user.orgId]
      )
    );
    return NextResponse.json({ ok: true, status: "completed", documentStatus: out.status });
  }

  return NextResponse.json({ error: `Unsupported job type: ${job.job_type}` }, { status: 400 });
}
