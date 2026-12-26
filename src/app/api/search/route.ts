import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";

export async function GET(req: NextRequest) {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 1) {
    return NextResponse.json({ cases: [], documents: [] });
  }

  const like = `%${q}%`;
  const data = await withOrgDb(user.orgId, async (db) => {
    const cases = await db.all<{
      id: string;
      case_number: string;
      title: string;
      status: string;
      priority: string;
      department: string;
    }>(
      `SELECT id, case_number, title, status, priority, department
       FROM cases
       WHERE org_id = ?
         AND (case_number LIKE ? OR title LIKE ? OR sender_name LIKE ? OR reference_number LIKE ?)
       ORDER BY updated_at DESC
       LIMIT 8`,
      [user.orgId, like, like, like, like]
    );

    const documents = await db.all<{
      id: string;
      filename: string;
      status: string;
      intent: string | null;
      case_id: string | null;
    }>(
      `SELECT id, filename, status, intent, case_id
       FROM documents
       WHERE org_id = ? AND (filename LIKE ? OR intent LIKE ?)
       ORDER BY created_at DESC
       LIMIT 8`,
      [user.orgId, like, like]
    );

    return { cases, documents };
  });

  return NextResponse.json(data);
}
