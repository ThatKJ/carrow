/**
 * Integration Adapter Registry — Honest readiness status & typed interfaces.
 * Carrow never fakes an unconfigured external connector as live.
 */

export type IntegrationStatus = "implemented_live" | "interface_ready" | "planned";

export interface IntegrationDescriptor {
  id: string;
  name: string;
  category: "intake" | "notifications" | "vertical_pms" | "storage" | "identity";
  status: IntegrationStatus;
  description: string;
  setupNote: string;
}

export const INTEGRATION_CATALOG: IntegrationDescriptor[] = [
  {
    id: "rest_ingest_api",
    name: "REST Document Ingest API",
    category: "intake",
    status: "implemented_live",
    description:
      "Authenticated Bearer API key endpoint (POST /api/ingest) supporting multipart files, plain text, and RFC 822 (.eml) email payloads.",
    setupNote: "Create an API key in Settings -> API Keys and send Authorization: Bearer crw_...",
  },
  {
    id: "zero_login_tasklinks",
    name: "External TaskLinks (Zero-Login Collection)",
    category: "intake",
    status: "implemented_live",
    description:
      "Expiring, single-submission, capability-hashed external upload links (/t/:token) for collecting missing documents from tenants, vendors, or claimants.",
    setupNote: "Generate directly inside any Case Workspace.",
  },
  {
    id: "outbound_webhooks",
    name: "Signed Outbound Webhooks",
    category: "notifications",
    status: "interface_ready",
    description:
      "HMAC-SHA256 signed event delivery for case.created, approval.decided, and case.closed.",
    setupNote:
      "Adapter interface defined; configure CARROW_WEBHOOK_URL and CARROW_WEBHOOK_SECRET in a future deployment to activate.",
  },
  {
    id: "microsoft_365_mail",
    name: "Microsoft 365 / Gmail Shared Mailbox Sync",
    category: "intake",
    status: "planned",
    description:
      "Direct OAuth2 polling/push ingestion for shared operations mailboxes (e.g. notices@, claims@, propertyops@).",
    setupNote:
      "Requires Microsoft Entra ID / Google OAuth app credentials. Forward .eml payloads via POST /api/ingest in the interim.",
  },
  {
    id: "pms_connectors",
    name: "Property Management Systems (AppFolio / Yardi / Buildium)",
    category: "vertical_pms",
    status: "planned",
    description:
      "Bi-directional sync of tenant/vendor entities, COI expiration dates, and closed case proof packets.",
    setupNote:
      "Requires customer partner API access. Export verified JSON/CSV case proof packets from Case Workspace today.",
  },
  {
    id: "s3_private_storage",
    name: "S3-Compatible Encrypted Object Storage (R2 / S3 / MinIO)",
    category: "storage",
    status: "interface_ready",
    description:
      "Private bucket storage with SSE-KMS encryption and tenant-prefixed object keys.",
    setupNote:
      "Local filesystem private storage (.data/storage, mode 0600) is active in dev; swap storage.ts adapter for S3 in production.",
  },
];
