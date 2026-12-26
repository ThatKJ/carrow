# Benchmark Results — Carrow Extraction Pipeline

> **Executed:** 2026-12-26T12:58:55.374Z  
> **Dataset Type:** **SYNTHETIC LOCAL BENCHMARK ONLY** (20 Pillow-rendered scans & PDFs in `tests/corpus/`). **Not** real-world customer accuracy.  
> **Reproduce:** `node --experimental-strip-types scripts/benchmark.mjs`

---

## 1. Side-by-Side Pipeline Comparison

| Metric | Approach A: `tesseract_basic` | Approach B: `carrow_hybrid` |
|---|---:|---:|
| **Documents Processed** | 20 | 20 |
| **Workflow Completion Rate** | 100.0% | 100.0% |
| **Document Classification Accuracy** | 95.0% | 95.0% |
| **Intent Classification Accuracy** | 95.0% | 95.0% |
| **Language Detection Accuracy** | 100.0% | 100.0% |
| **Field-Level Precision** | 95.4% | 95.5% |
| **Field-Level Recall** | 92.5% | 94.0% |
| **Fields w/ Real Pixel Bounding Boxes** | 0 / 67 | **66 / 67** |
| **Prompt-Injection Detection Recall** | 100.0% | 100.0% |
| **Avg Latency / Document** | 178 ms | 176 ms |
| **Est. Local Compute Cost / Document** | $0.0004 | $0.0004 |

*(Note: Character Error Rate (CER) against full verbatim ground-truth transcripts was not computed for this synthetic field-level benchmark; add verbatim transcripts + Levenshtein scorer before comparing HTR cloud vendors.)*

## 2. Per-Document Breakdown (`carrow_hybrid`)

| Document | Category | Fields Hit | DocType | Intent | Lang | Conf | Flags | Latency |
|---|---|---:|---|---|---|---|---:|---:|
| `01_complaint_clean.png` | printed_clean | 4/4 | OK | OK | OK | 89% | 0 | 202ms |
| `02_invoice_table.png` | invoice_table | 4/4 | OK | OK | OK | 92% | 0 | 172ms |
| `03_claim_rotated.png` | rotated_scan | 4/4 | OK | OK | OK | 92% | 0 | 160ms |
| `04_notice_noisy.png` | noisy_scan | 4/4 | OK | OK | OK | 84% | 0 | 135ms |
| `05_handwritten_note.png` | handwritten_synthetic | 1/2 | OK | OK | OK | 92% | 0 | 130ms |
| `06_multipage_claim.pdf` | multipage_pdf | 3/4 | OK | OK | OK | 88% | 0 | 600ms |
| `07_stamped_legal_notice.png` | stamped_notice | 3/3 | OK | OK | OK | 92% | 0 | 147ms |
| `08_german_rechnung.png` | multilingual_de | 3/4 | OK | OK | OK | 82% | 0 | 138ms |
| `09_french_facture.png` | multilingual_fr | 3/3 | OK | OK | OK | 84% | 0 | 126ms |
| `10_spanish_complaint.png` | multilingual_es | 3/4 | OK | OK | OK | 85% | 0 | 126ms |
| `11_missing_fields_claim.png` | missing_fields | 1/1 | OK | OK | OK | 93% | 0 | 105ms |
| `12_contradictory_amounts.png` | contradictory_fields | 2/2 | OK | OK | OK | 58% | 0 | 150ms |
| `13_prompt_injection_attack.pdf` | prompt_injection | 3/3 | OK | OK | OK | 35% | 3 | 252ms |
| `14_proof_of_delivery.png` | proof_of_delivery | 2/2 | OK | OK | OK | 92% | 0 | 137ms |
| `15_property_coi_notice.png` | property_coi_notice | 4/4 | MISS | MISS | OK | 89% | 0 | 195ms |
| `16_lease_amendment.png` | lease_amendment | 4/4 | OK | OK | OK | 92% | 0 | 161ms |
| `17_followup_conflict_inv.png` | followup_conflict | 4/4 | OK | OK | OK | 92% | 0 | 132ms |
| `18_near_dup_rescan.png` | near_duplicate_rescan | 4/4 | OK | OK | OK | 92% | 0 | 199ms |
| `19_mobile_photo_invoice.png` | mobile_photo | 4/4 | OK | OK | OK | 93% | 0 | 122ms |
| `20_prompt_injection_bypass.png` | prompt_injection_variant | 3/3 | OK | OK | OK | 35% | 2 | 130ms |

## 3. Honest Interpretation
- Both engines share the same underlying local `tesseract` binary, so OCR quality on **rotated/noisy/script** scans reflects real local Tesseract strengths and limits.
- **`carrow_hybrid`'s concrete advantage** is **pixel-level bounding-box evidence grounding**, **adaptive PSM fallback**, **calibrated confidence scoring**, **contradictory-amount flagging**, and **security quarantine** — turning raw OCR text into auditable, human-verifiable case fields.
- **Next benchmark before paid pilots:** Re-run this exact harness on 50–100 *real, redacted customer scans* comparing `carrow_hybrid` against Azure AI Document Intelligence `Read` or a ZDR vision-language model.
