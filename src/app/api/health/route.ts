import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { checkLocalOcrTools } from "@/lib/pipeline";
import { getExternalAdapterStatuses } from "@/lib/cloud-adapter";
import { validateRuntimeConfig } from "@/lib/config";
import { checkPostgresHealth, isPostgresConfigured } from "@/lib/pg-adapter";

export async function GET() {
  try {
    const config = validateRuntimeConfig();
    const pgHealth = isPostgresConfigured() ? await checkPostgresHealth() : null;
    if (!pgHealth) {
      const db = getDb();
      db.prepare("SELECT 1 as ok").get();
    }
    const tools = await checkLocalOcrTools();
    return NextResponse.json({
      status: pgHealth && !pgHealth.ok ? "degraded" : "ok",
      backends: config.backends,
      postgres: pgHealth,
      configWarnings: config.warnings,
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
