import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";

export async function GET(req: NextRequest) {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const status = new URL(req.url).searchParams.get("status");
  const args: string[] = [user.orgId];
  let where = "a.org_id = ?";
  if (status && status !== "all") {
    where += " AND a.status = ?";
    args.push(status);
  }

  const approvals = await withOrgDb(user.orgId, (db) =>
    db.all(
      `SELECT a.*, c.case_number, c.title as case_title, c.department, d.filename as document_filename
       FROM approvals a
       LEFT JOIN cases c ON c.id = a.case_id AND c.org_id = a.org_id
       LEFT JOIN documents d ON d.id = a.document_id AND d.org_id = a.org_id
       WHERE ${where}
       ORDER BY
         CASE a.status WHEN 'pending' THEN 0 ELSE 1 END,
         CASE a.approval_type WHEN 'security_quarantine' THEN 0 ELSE 1 END,
         a.created_at DESC
       LIMIT 150`,
      args
    )
  );

  return NextResponse.json({ approvals });
}
