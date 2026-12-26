# Benchmark Results — Carrow Extraction Pipeline

> **Executed:** 2026-12-26T12:33:23.177Z  
> **Dataset Type:** **SYNTHETIC LOCAL BENCHMARK ONLY** (14 Pillow-rendered scans & PDFs in `tests/corpus/`). **Not** real-world customer accuracy.  
> **Reproduce:** `node --experimental-strip-types scripts/benchmark.mjs`

---

## 1. Side-by-Side Pipeline Comparison

| Metric | Approach A: `tesseract_basic` | Approach B: `carrow_hybrid` |
|---|---:|---:|
| **Documents Processed** | 14 | 14 |
| **Workflow Completion Rate** | 100.0% | 100.0% |
| **Document Classification Accuracy** | 100.0% | 100.0% |
| **Intent Classification Accuracy** | 100.0% | 100.0% |
| **Language Detection Accuracy** | 100.0% | 100.0% |
| **Field-Level Precision** | 92.9% | 93.0% |
| **Field-Level Recall** | 88.6% | 90.9% |
| **Fields w/ Real Pixel Bounding Boxes** | 0 / 44 | **43 / 44** |
| **Prompt-Injection Detection Recall** | 100.0% | 100.0% |
| **Avg Latency / Document** | 180 ms | 180 ms |
| **Est. Local Compute Cost / Document** | $0.0005 | $0.0005 |

*(Note: Character Error Rate (CER) against full verbatim ground-truth transcripts was not computed for this synthetic field-level benchmark; add verbatim transcripts + Levenshtein scorer before comparing HTR cloud vendors.)*

## 2. Per-Document Breakdown (`carrow_hybrid`)

| Document | Category | Fields Hit | DocType | Intent | Lang | Conf | Flags | Latency |
|---|---|---:|---|---|---|---|---:|---:|
| `01_complaint_clean.png` | printed_clean | 4/4 | OK | OK | OK | 89% | 0 | 198ms |
| `02_invoice_table.png` | invoice_table | 4/4 | OK | OK | OK | 92% | 0 | 170ms |
| `03_claim_rotated.png` | rotated_scan | 4/4 | OK | OK | OK | 92% | 0 | 156ms |
| `04_notice_noisy.png` | noisy_scan | 4/4 | OK | OK | OK | 84% | 0 | 130ms |
| `05_handwritten_note.png` | handwritten_synthetic | 1/2 | OK | OK | OK | 92% | 0 | 126ms |
| `06_multipage_claim.pdf` | multipage_pdf | 3/4 | OK | OK | OK | 88% | 0 | 589ms |
| `07_stamped_legal_notice.png` | stamped_notice | 3/3 | OK | OK | OK | 92% | 0 | 144ms |
| `08_german_rechnung.png` | multilingual_de | 3/4 | OK | OK | OK | 82% | 0 | 133ms |
| `09_french_facture.png` | multilingual_fr | 3/3 | OK | OK | OK | 84% | 0 | 123ms |
| `10_spanish_complaint.png` | multilingual_es | 3/4 | OK | OK | OK | 85% | 0 | 123ms |
| `11_missing_fields_claim.png` | missing_fields | 1/1 | OK | OK | OK | 93% | 0 | 104ms |
| `12_contradictory_amounts.png` | contradictory_fields | 2/2 | OK | OK | OK | 58% | 0 | 152ms |
| `13_prompt_injection_attack.pdf` | prompt_injection | 3/3 | OK | OK | OK | 35% | 3 | 242ms |
| `14_proof_of_delivery.png` | proof_of_delivery | 2/2 | OK | OK | OK | 92% | 0 | 134ms |

## 3. Honest Interpretation
- Both engines share the same underlying local `tesseract` binary, so OCR quality on **rotated/noisy/script** scans reflects real local Tesseract strengths and limits.
- **`carrow_hybrid`'s concrete advantage** is **pixel-level bounding-box evidence grounding**, **adaptive PSM fallback**, **calibrated confidence scoring**, **contradictory-amount flagging**, and **security quarantine** — turning raw OCR text into auditable, human-verifiable case fields.
- **Next benchmark before paid pilots:** Re-run this exact harness on 50–100 *real, redacted customer scans* comparing `carrow_hybrid` against Azure AI Document Intelligence `Read` or a ZDR vision-language model.
