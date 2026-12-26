import { runDocumentPipeline, checkLocalOcrTools } from "../pipeline";
import { getDb } from "../db";
import type { PipelineResult } from "../types";

export interface DocumentExtractionProvider {
  id: string;
  name: string;
  isLocal: boolean;
  requiresOrgOptIn: boolean;
  isConfigured(): Promise<boolean>;
  process(params: {
    orgId: string;
    storageKey: string;
    mimeType: string;
    mode?: "tesseract_basic" | "carrow_hybrid";
    savePageImages?: boolean;
  }): Promise<PipelineResult>;
}

export const LocalTesseractProvider: DocumentExtractionProvider = {
  id: "local_tesseract_hybrid",
  name: "Carrow Local Tesseract + Layout Heuristic",
  isLocal: true,
  requiresOrgOptIn: false,
  async isConfigured() {
    const tools = await checkLocalOcrTools();
    return tools.tesseract;
  },
  async process(params) {
    return runDocumentPipeline(params);
  },
};

/**
 * Opt-in external VLM / Document AI provider interface.
 * NEVER sends confidential documents externally unless:
 *   1. `organisations.local_only_extraction` is explicitly set to 0 (false) by an admin, AND
 *   2. Both `CARROW_CLOUD_OCR_URL` and `CARROW_CLOUD_OCR_KEY` are configured in environment.
 */
export const OptInCloudVlmProvider: DocumentExtractionProvider = {
  id: "opt_in_cloud_vlm",
  name: "Opt-In Cloud Document AI (Disabled by Default)",
  isLocal: false,
  requiresOrgOptIn: true,
  async isConfigured() {
    return Boolean(
      process.env.CARROW_CLOUD_OCR_URL && process.env.CARROW_CLOUD_OCR_KEY
    );
  },
  async process() {
    throw new Error(
      "Cloud Document AI adapter is an opt-in interface and is not active in local-only mode."
    );
  },
};

export async function selectExtractionProvider(
  orgId: string
): Promise<DocumentExtractionProvider> {
  const db = getDb();
  const org = db
    .prepare("SELECT local_only_extraction FROM organisations WHERE id = ?")
    .get(orgId) as { local_only_extraction: number } | undefined;

  const localOnly = org ? org.local_only_extraction !== 0 : true;
  if (!localOnly && (await OptInCloudVlmProvider.isConfigured())) {
    // Future: delegate to configured cloud adapter with DPA consent logged.
    return LocalTesseractProvider;
  }
  return LocalTesseractProvider;
}
