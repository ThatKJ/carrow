/**
 * Tier 2 Public-Domain Document Benchmark (STRICTLY SEPARATE from Tier 1 Synthetic).
 * Evaluates Carrow's local OCR + classification + extraction pipeline on legally
 * public-domain documents stored in tests/corpus_public/.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "carrow-public-bench-"));
process.env.CARROW_DATA_DIR = tmpDir;

const { runDocumentPipeline } = await import("../src/lib/pipeline.ts");
const { savePrivateBlob } = await import("../src/lib/storage.ts");

async function main() {
  const pubDir = path.resolve(process.cwd(), "tests/corpus_public");
  if (!fs.existsSync(pubDir)) {
    console.error("tests/corpus_public not found.");
    process.exit(1);
  }
  const files = fs
    .readdirSync(pubDir)
    .filter((f) => /\.(pdf|png|jpg|jpeg)$/i.test(f))
    .sort();

  const rows = [];
  for (const file of files) {
    const buf = fs.readFileSync(path.join(pubDir, file));
    const ext = path.extname(file).toLowerCase();
    const mime = ext === ".pdf" ? "application/pdf" : ext === ".png" ? "image/png" : "image/jpeg";
    const key = savePrivateBlob("org_public_bench", buf, ext);
    const res = await runDocumentPipeline({
      orgId: "org_public_bench",
      storageKey: key,
      mimeType: mime,
      mode: "carrow_hybrid",
      savePageImages: false,
    });
    const populatedFields = res.fields.filter((f) => f.fieldValue !== null);
    const bboxFields = populatedFields.filter((f) => f.bbox !== null);
    rows.push({
      file,
      pages: res.pages.length,
      docType: res.documentType,
      intent: res.intent,
      language: res.language,
      confidencePct: Math.round(res.overallConfidence * 100),
      populatedFields: populatedFields.length,
      bboxGrounded: bboxFields.length,
      ocrChars: res.ocrText.length,
      securityFlags: res.securityFlags.length,
      latencyMs: res.processingMs,
      estCostUsd: Number(res.estimatedCostUsd.toFixed(5)),
    });
  }

  console.log(JSON.stringify({ tier: "Tier 2 — Public-Domain Samples (Separate from Synthetic)", rows }, null, 2));
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
