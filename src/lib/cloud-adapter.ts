/**
 * Honest integration-readiness reporter for optional external cloud adapters.
 * Carrow NEVER fakes cloud API responses when credentials are absent.
 */
export interface AdapterStatus {
  id: string;
  label: string;
  configured: boolean;
  mode: string;
  detail: string;
}

export function getExternalAdapterStatuses(): AdapterStatus[] {
  const azureOk = Boolean(
    process.env.AZURE_DOC_INTEL_ENDPOINT && process.env.AZURE_DOC_INTEL_KEY
  );
  const llmOk = Boolean(
    process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY
  );
  const emailOk = Boolean(
    process.env.POSTMARK_SERVER_TOKEN ||
      (process.env.SMTP_HOST && process.env.SMTP_USER)
  );
  const pgOk = Boolean(process.env.DATABASE_URL);

  return [
    {
      id: "local_ocr",
      label: "Local OCR & Layout (Tesseract TSV + pdftoppm)",
      configured: true,
      mode: "active",
      detail: "Runs entirely on local machine with zero cloud data egress.",
    },
    {
      id: "azure_doc_intel",
      label: "Azure AI Document Intelligence (Cursive HTR Upgrade)",
      configured: azureOk,
      mode: azureOk ? "configured" : "not_configured",
      detail: azureOk
        ? "Credentials detected — optional fallback ready."
        : "Not configured (set AZURE_DOC_INTEL_ENDPOINT & AZURE_DOC_INTEL_KEY to enable).",
    },
    {
      id: "cloud_vlm",
      label: "Zero-Data-Retention Cloud VLM (OpenAI / Anthropic)",
      configured: llmOk,
      mode: llmOk ? "configured" : "not_configured",
      detail: llmOk
        ? "API key detected — available when Local-Only Extraction is off."
        : "Not configured — using local Carrow Hybrid engine only.",
    },
    {
      id: "email_ingest",
      label: "Inbound/Outbound Email (Postmark / SMTP)",
      configured: emailOk,
      mode: emailOk ? "configured" : "not_configured",
      detail: emailOk
        ? "Email credentials detected."
        : "Not configured — use Upload Inbox or POST /api/ingest API instead.",
    },
    {
      id: "postgres_rls",
      label: "PostgreSQL + Row-Level Security",
      configured: pgOk,
      mode: pgOk ? "configured" : "local_sqlite",
      detail: pgOk
        ? "DATABASE_URL configured."
        : "Running local SQLite (.data/carrow.db). Apply migrations/001_postgres_rls.sql in prod.",
    },
  ];
}
