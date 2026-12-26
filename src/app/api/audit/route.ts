import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";
import { verifyAuditChainAsync } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const url = new URL(req.url);
  const action = url.searchParams.get("action");
  const entityType = url.searchParams.get("entityType");

  const clauses = ["org_id = ?"];
  const args: string[] = [user.orgId];
  if (action && action !== "all") {
    clauses.push("action = ?");
    args.push(action);
  }
  if (entityType && entityType !== "all") {
    clauses.push("entity_type = ?");
    args.push(entityType);
  }

  const data = await withOrgDb(user.orgId, async (db) => {
    const events = await db.all(
      `SELECT seq, id, actor_label, action, entity_type, entity_id, payload_json, prev_hash, entry_hash, created_at FROM audit_events WHERE ${clauses.join(
        " AND "
      )} ORDER BY seq DESC LIMIT 250`,
      args
    );
    const chain = await verifyAuditChainAsync(db, user.orgId);
    return { events, chain };
  });

  return NextResponse.json(data);
}
