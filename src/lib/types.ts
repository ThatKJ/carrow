export type UserRole = "owner" | "admin" | "reviewer" | "operator" | "viewer";

export type DocumentStatus =
  | "queued"
  | "processing"
  | "extracted"
  | "needs_review"
  | "verified"
  | "quarantined"
  | "failed";

export type CaseStatus =
  | "open"
  | "in_review"
  | "awaiting_external"
  | "awaiting_approval"
  | "resolved"
  | "closed";

export type Priority = "low" | "normal" | "high" | "critical";

export interface SessionUser {
  id: string;
  orgId: string;
  orgName: string;
  orgSlug: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface BoundingBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ExtractedFieldRecord {
  id: string;
  document_id: string;
  field_key: string;
  field_label: string;
  field_value: string | null;
  normalized_value: string | null;
  confidence: number;
  page_number: number;
  bbox_json: string | null;
  source_span: string | null;
  extraction_method: string;
  human_corrected: number;
  original_value: string | null;
  corrected_by: string | null;
  corrected_at: string | null;
}

export interface SecurityFlag {
  code: string;
  severity: "warning" | "critical";
  message: string;
  evidence: string;
}

export interface ExtractionFieldDraft {
  fieldKey: string;
  fieldLabel: string;
  fieldValue: string | null;
  normalizedValue: string | null;
  confidence: number;
  pageNumber: number;
  bbox: BoundingBox | null;
  sourceSpan: string | null;
  extractionMethod: string;
}

export interface PageExtractionResult {
  pageNumber: number;
  imageStorageKey: string | null;
  widthPx: number;
  heightPx: number;
  ocrText: string;
  avgConfidence: number;
}

export interface PipelineResult {
  pipelineVersion: "tesseract_basic" | "carrow_hybrid";
  ocrText: string;
  pages: PageExtractionResult[];
  fields: ExtractionFieldDraft[];
  documentType: string;
  intent: string;
  language: string;
  urgency: Priority;
  overallConfidence: number;
  missingItems: string[];
  suggestedSteps: string[];
  draftResponse: string;
  securityFlags: SecurityFlag[];
  processingMs: number;
  estimatedCostUsd: number;
  qualityWarnings: string[];
}
