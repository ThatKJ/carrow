import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { checkLocalOcrTools } from "@/lib/pipeline";
import { getExternalAdapterStatuses } from "@/lib/cloud-adapter";

export async function GET() {
  try {
    const db = getDb();
    db.prepare("SELECT 1 as ok").get();
    const tools = await checkLocalOcrTools();
    return NextResponse.json({
      status: "ok",
      database: "sqlite_ready",
      ocrTools: tools,
      adapters: getExternalAdapterStatuses().map((a) => ({
        id: a.id,
        configured: a.configured,
        mode: a.mode,
      })),
    });
  } catch (err) {
    return NextResponse.json(
      { status: "error", error: err instanceof Error ? err.message : "Health check failed" },
      { status: 500 }
    );
  }
}
