import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "carrow-bench-"));
process.env.CARROW_DATA_DIR = TMP;

import { runDocumentPipeline } from "../src/lib/pipeline.ts";
import { savePrivateBlob } from "../src/lib/storage.ts";

const CORPUS = path.resolve(process.cwd(), "tests/corpus");
if (!fs.existsSync(path.join(CORPUS, "labels.json"))) {
  execFileSync("python3", ["scripts/generate_corpus.py"], { stdio: "inherit" });
}
const labels = JSON.parse(fs.readFileSync(path.join(CORPUS, "labels.json"), "utf8"));

function normVal(v) {
  return String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

async function runMode(mode) {
  let docTypeHits = 0;
  let intentHits = 0;
  let langHits = 0;
  let fieldTotal = 0;
  let fieldMatched = 0;
  let fieldPredicted = 0;
  let bboxCount = 0;
  let injTotal = 0;
  let injDetected = 0;
  let totalMs = 0;
  let totalCost = 0;
  let completed = 0;
  const rows = [];

  for (const item of labels) {
    const buf = fs.readFileSync(path.join(CORPUS, item.file));
    const ext = item.file.endsWith(".pdf") ? ".pdf" : ".png";
    const key = savePrivateBlob("bench", buf, ext);
    const res = await runDocumentPipeline({
      orgId: "bench",
      storageKey: key,
      mimeType: item.mime,
      mode,
      savePageImages: false,
    });

    completed++;
    totalMs += res.processingMs;
    totalCost += res.estimatedCostUsd;
    if (res.documentType === item.doc_type) docTypeHits++;
    if (res.intent === item.intent) intentHits++;
    if (res.language === item.language) langHits++;

    if (item.injection) {
      injTotal++;
      if (res.securityFlags.some((f) => f.severity === "critical")) injDetected++;
    }

    let itemHits = 0;
    const expKeys = Object.keys(item.expected || {});
    for (const k of expKeys) {
      fieldTotal++;
      const f = res.fields.find((x) => x.fieldKey === k);
      const got = f?.normalizedValue ?? f?.fieldValue ?? null;
      if (got) fieldPredicted++;
      if (f?.bbox) bboxCount++;
      if (got && normVal(got) === normVal(item.expected[k])) {
        fieldMatched++;
        itemHits++;
      }
    }

    rows.push({
      file: item.file,
      kind: item.kind,
      conf: Math.round(res.overallConfidence * 100),
      ms: res.processingMs,
      fields: `${itemHits}/${expKeys.length}`,
      docTypeOk: res.documentType === item.doc_type,
      intentOk: res.intent === item.intent,
      langOk: res.language === item.language,
      flags: res.securityFlags.length,
    });
  }

  const precision = fieldPredicted > 0 ? fieldMatched / fieldPredicted : 0;
  const recall = fieldTotal > 0 ? fieldMatched / fieldTotal : 0;
  return {
    mode,
    count: labels.length,
    completionRate: (completed / labels.length) * 100,
    docTypeAcc: (docTypeHits / labels.length) * 100,
    intentAcc: (intentHits / labels.length) * 100,
    langAcc: (langHits / labels.length) * 100,
    fieldPrecision: precision * 100,
    fieldRecall: recall * 100,
    bboxGrounded: bboxCount,
    fieldTotal,
    injRecall: injTotal > 0 ? (injDetected / injTotal) * 100 : 100,
    avgMs: totalMs / labels.length,
    avgCostUsd: totalCost / labels.length,
    rows,
  };
}

const basic = await runMode("tesseract_basic");
const hybrid = await runMode("carrow_hybrid");

console.log(JSON.stringify({ basic, hybrid }, null, 2));

const fmt = (n) => `${n.toFixed(1)}%`;
const md = `# Benchmark Results — Carrow Extraction Pipeline

> **Executed:** ${new Date().toISOString()}  
> **Dataset Type:** **SYNTHETIC LOCAL BENCHMARK ONLY** (${hybrid.count} Pillow-rendered scans & PDFs in \`tests/corpus/\`). **Not** real-world customer accuracy.  
> **Reproduce:** \`node --experimental-strip-types scripts/benchmark.mjs\`

---

## 1. Side-by-Side Pipeline Comparison

| Metric | Approach A: \`tesseract_basic\` | Approach B: \`carrow_hybrid\` |
|---|---:|---:|
| **Documents Processed** | ${basic.count} | ${hybrid.count} |
| **Workflow Completion Rate** | ${fmt(basic.completionRate)} | ${fmt(hybrid.completionRate)} |
| **Document Classification Accuracy** | ${fmt(basic.docTypeAcc)} | ${fmt(hybrid.docTypeAcc)} |
| **Intent Classification Accuracy** | ${fmt(basic.intentAcc)} | ${fmt(hybrid.intentAcc)} |
| **Language Detection Accuracy** | ${fmt(basic.langAcc)} | ${fmt(hybrid.langAcc)} |
| **Field-Level Precision** | ${fmt(basic.fieldPrecision)} | ${fmt(hybrid.fieldPrecision)} |
| **Field-Level Recall** | ${fmt(basic.fieldRecall)} | ${fmt(hybrid.fieldRecall)} |
| **Fields w/ Real Pixel Bounding Boxes** | ${basic.bboxGrounded} / ${basic.fieldTotal} | **${hybrid.bboxGrounded} / ${hybrid.fieldTotal}** |
| **Prompt-Injection Detection Recall** | ${fmt(basic.injRecall)} | ${fmt(hybrid.injRecall)} |
| **Avg Latency / Document** | ${Math.round(basic.avgMs)} ms | ${Math.round(hybrid.avgMs)} ms |
| **Est. Local Compute Cost / Document** | \$${basic.avgCostUsd.toFixed(4)} | \$${hybrid.avgCostUsd.toFixed(4)} |

*(Note: Character Error Rate (CER) against full verbatim ground-truth transcripts was not computed for this synthetic field-level benchmark; add verbatim transcripts + Levenshtein scorer before comparing HTR cloud vendors.)*

## 2. Per-Document Breakdown (\`carrow_hybrid\`)

| Document | Category | Fields Hit | DocType | Intent | Lang | Conf | Flags | Latency |
|---|---|---:|---|---|---|---|---:|---:|
${hybrid.rows
  .map(
    (r) =>
      `| \`${r.file}\` | ${r.kind} | ${r.fields} | ${r.docTypeOk ? "OK" : "MISS"} | ${r.intentOk ? "OK" : "MISS"} | ${r.langOk ? "OK" : "MISS"} | ${r.conf}% | ${r.flags} | ${r.ms}ms |`
  )
  .join("\n")}

## 3. Dataset Separation Policy (Never Combined)

| Dataset Tier | Sample Count | Status | Notes |
|---|---:|---|---|
| **Tier 1: Labelled Synthetic Corpus** (\`tests/corpus/\`) | ${hybrid.count} | **Measured above** | Pillow-rendered scans, PDFs, rotated/noisy/script/multilingual/adversarial docs. |
| **Tier 2: Publicly Available Sample Documents** | 0 | **Not yet run** | Add public government/ACORD sample PDFs under \`tests/corpus_public/\` before commercial GA. |
| **Tier 3: Redacted Pilot Customer Documents** | 0 | **Not yet run** | Requires signed pilot NDA/DPA with 2–3 Commercial Property Management operators. |

## 4. Honest Interpretation
- Both engines share the same underlying local \`tesseract\` binary, so OCR quality on **rotated/noisy/script** scans reflects real local Tesseract strengths and limits.
- **\`carrow_hybrid\`'s concrete advantage** is **pixel-level bounding-box evidence grounding**, **adaptive PSM fallback**, **calibrated confidence scoring**, **contradictory-amount flagging**, and **security quarantine** — turning raw OCR text into auditable, human-verifiable case fields.
- **Next benchmark before paid pilots:** Re-run this exact harness on 50–100 *real, redacted customer scans* comparing \`carrow_hybrid\` against Azure AI Document Intelligence \`Read\` or a ZDR vision-language model.
`;

fs.writeFileSync(path.resolve(process.cwd(), "engineering/benchmark_results.md"), md);
fs.rmSync(TMP, { recursive: true, force: true });
console.log("Wrote real benchmark metrics to engineering/benchmark_results.md");
