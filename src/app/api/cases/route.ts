import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { withOrgDb, nextCaseNumberAsync } from "@/lib/runtime-db";
import { generateId } from "@/lib/crypto-core";
import { recordAuditEventAsync } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const department = url.searchParams.get("department");
  const priority = url.searchParams.get("priority");
  const overdue = url.searchParams.get("overdue");
  const q = url.searchParams.get("q")?.trim();

  const clauses = ["c.org_id = ?"];
  const args: string[] = [user.orgId];

  if (status && status !== "all") {
    clauses.push("c.status = ?");
    args.push(status);
  }
  if (department && department !== "all") {
    clauses.push("c.department = ?");
    args.push(department);
  }
  if (priority && priority !== "all") {
    clauses.push("c.priority = ?");
    args.push(priority);
  }
  if (overdue === "true") {
    clauses.push(
      "c.deadline_at IS NOT NULL AND c.deadline_at < ? AND c.status NOT IN ('resolved','closed')"
    );
    args.push(new Date().toISOString());
  }
  if (q) {
    clauses.push(
      "(c.case_number LIKE ? OR c.title LIKE ? OR c.sender_name LIKE ? OR c.reference_number LIKE ?)"
    );
    const like = `%${q}%`;
    args.push(like, like, like, like);
  }

  const cases = await withOrgDb(user.orgId, (db) =>
    db.all(
      `SELECT c.*,
        u.name as owner_name,
        (SELECT COUNT(*) FROM documents d WHERE d.case_id = c.id AND d.org_id = c.org_id) as document_count,
        (SELECT COUNT(*) FROM approvals a WHERE a.case_id = c.id AND a.org_id = c.org_id AND a.status = 'pending') as pending_approvals,
        (SELECT COUNT(*) FROM task_links t WHERE t.case_id = c.id AND t.org_id = c.org_id AND t.status = 'active') as active_task_links
      FROM cases c
      LEFT JOIN users u ON u.id = c.owner_user_id AND u.org_id = c.org_id
      WHERE ${clauses.join(" AND ")}
      ORDER BY
        CASE c.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
        c.updated_at DESC
      LIMIT 200`,
      args
    )
  );

  return NextResponse.json({ cases });
}

const createSchema = z.object({
  title: z.string().min(3).max(140),
  department: z.string().min(2).max(40).default("Operations"),
  priority: z.enum(["low", "normal", "high", "critical"]).default("normal"),
  senderName: z.string().max(100).optional(),
  senderEmail: z.string().email().optional().or(z.literal("")),
  referenceNumber: z.string().max(60).optional(),
  deadlineAt: z.string().optional(),
  summary: z.string().max(1000).optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireSession(["owner", "admin", "reviewer", "operator"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input." },
      { status: 400 }
    );
  }
  const b = parsed.data;
  const id = generateId("cas");
  const now = new Date().toISOString();

  const caseNum = await withOrgDb(user.orgId, async (db) => {
    const num = await nextCaseNumberAsync(db, user.orgId);
    await db.run(
      `INSERT INTO cases (
        id, org_id, case_number, title, summary, status, priority, department,
        owner_user_id, sender_name, sender_email, reference_number, deadline_at,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        user.orgId,
        num,
        b.title.trim(),
        b.summary ?? "Manually opened correspondence case.",
        b.priority,
        b.department,
        user.id,
        b.senderName ?? null,
        b.senderEmail || null,
        b.referenceNumber ?? null,
        b.deadlineAt
          ? new Date(b.deadlineAt).toISOString()
          : new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
        now,
        now,
      ]
    );

    await db.run(
      `INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
       VALUES (?, ?, ?, 'case_created', ?, ?, ?, ?, ?)`,
      [
        generateId("evt"),
        user.orgId,
        id,
        `Case ${num} created manually`,
        `Department: ${b.department} · Priority: ${b.priority}`,
        user.id,
        `${user.name} (${user.email})`,
        now,
      ]
    );

    await recordAuditEventAsync(db, {
      orgId: user.orgId,
      actorUserId: user.id,
      actorLabel: `${user.name} (${user.email})`,
      action: "case.created",
      entityType: "case",
      entityId: id,
      payload: { caseNumber: num, title: b.title, department: b.department },
    });
    return num;
  });

  return NextResponse.json({ id, caseNumber: caseNum }, { status: 201 });
}
