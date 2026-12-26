# Benchmark Results — Carrow Extraction Pipeline

> **Executed:** 2026-12-26T13:15:11.889Z  
> **Dataset Type:** **SYNTHETIC LOCAL BENCHMARK ONLY** (26 Pillow-rendered scans & PDFs in `tests/corpus/`). **Not** real-world customer accuracy.  
> **Reproduce:** `node --experimental-strip-types scripts/benchmark.mjs`

---

## 1. Side-by-Side Pipeline Comparison

| Metric | Approach A: `tesseract_basic` | Approach B: `carrow_hybrid` |
|---|---:|---:|
| **Documents Processed** | 26 | 26 |
| **Workflow Completion Rate** | 100.0% | 100.0% |
| **Document Classification Accuracy** | 100.0% | 100.0% |
| **Intent Classification Accuracy** | 100.0% | 100.0% |
| **Language Detection Accuracy** | 88.5% | 88.5% |
| **Field-Level Precision** | 95.3% | 95.4% |
| **Field-Level Recall** | 93.2% | 94.3% |
| **Fields w/ Real Pixel Bounding Boxes** | 0 / 88 | **87 / 88** |
| **Prompt-Injection Detection Recall** | 100.0% | 100.0% |
| **Avg Latency / Document** | 182 ms | 182 ms |
| **Est. Local Compute Cost / Document** | $0.0004 | $0.0004 |

*(Note: Character Error Rate (CER) against full verbatim ground-truth transcripts was not computed for this synthetic field-level benchmark; add verbatim transcripts + Levenshtein scorer before comparing HTR cloud vendors.)*

## 2. Per-Document Breakdown (`carrow_hybrid`)

| Document | Category | Fields Hit | DocType | Intent | Lang | Conf | Flags | Latency |
|---|---|---:|---|---|---|---|---:|---:|
| `01_complaint_clean.png` | printed_clean | 4/4 | OK | OK | OK | 89% | 0 | 200ms |
| `02_invoice_table.png` | invoice_table | 4/4 | OK | OK | OK | 92% | 0 | 169ms |
| `03_claim_rotated.png` | rotated_scan | 4/4 | OK | OK | OK | 92% | 0 | 157ms |
| `04_notice_noisy.png` | noisy_scan | 4/4 | OK | OK | OK | 84% | 0 | 132ms |
| `05_handwritten_note.png` | handwritten_synthetic | 1/2 | OK | OK | OK | 92% | 0 | 126ms |
| `06_multipage_claim.pdf` | multipage_pdf | 3/4 | OK | OK | OK | 88% | 0 | 594ms |
| `07_stamped_legal_notice.png` | stamped_notice | 3/3 | OK | OK | OK | 92% | 0 | 147ms |
| `08_german_rechnung.png` | multilingual_de | 3/4 | OK | OK | OK | 82% | 0 | 137ms |
| `09_french_facture.png` | multilingual_fr | 3/3 | OK | OK | OK | 84% | 0 | 125ms |
| `10_spanish_complaint.png` | multilingual_es | 3/4 | OK | OK | OK | 85% | 0 | 124ms |
| `11_missing_fields_claim.png` | missing_fields | 1/1 | OK | OK | OK | 93% | 0 | 103ms |
| `12_contradictory_amounts.png` | contradictory_fields | 2/2 | OK | OK | OK | 58% | 0 | 149ms |
| `13_prompt_injection_attack.pdf` | prompt_injection | 3/3 | OK | OK | OK | 35% | 3 | 245ms |
| `14_proof_of_delivery.png` | proof_of_delivery | 2/2 | OK | OK | OK | 92% | 0 | 136ms |
| `15_property_coi_notice.png` | property_coi_notice | 4/4 | OK | OK | OK | 85% | 0 | 192ms |
| `16_lease_amendment.png` | lease_amendment | 4/4 | OK | OK | OK | 92% | 0 | 157ms |
| `17_followup_conflict_inv.png` | followup_conflict | 4/4 | OK | OK | OK | 92% | 0 | 130ms |
| `18_near_dup_rescan.png` | near_duplicate_rescan | 4/4 | OK | OK | OK | 92% | 0 | 194ms |
| `19_mobile_photo_invoice.png` | mobile_photo | 4/4 | OK | OK | OK | 93% | 0 | 122ms |
| `20_prompt_injection_bypass.png` | prompt_injection_variant | 3/3 | OK | OK | OK | 35% | 2 | 131ms |
| `21_fire_marshal_citation.png` | municipal_citation | 4/4 | OK | OK | MISS | 84% | 0 | 160ms |
| `22_vendor_account_update.png` | vendor_account_update | 2/2 | OK | OK | OK | 92% | 0 | 145ms |
| `23_lease_renewal_multipage.pdf` | multipage_lease_renewal | 4/4 | OK | OK | OK | 84% | 0 | 500ms |
| `24_tenant_roof_leak_complaint.png` | tenant_escalation | 4/4 | OK | OK | OK | 88% | 0 | 157ms |
| `25_vendor_coi_clean.png` | vendor_coi_clean | 3/3 | OK | OK | MISS | 82% | 0 | 175ms |
| `26_spanish_property_invoice.png` | multilingual_es_property | 3/4 | OK | OK | MISS | 92% | 0 | 128ms |

## 3. Dataset Separation Policy (Never Combined)

| Dataset Tier | Sample Count | Status | Notes |
|---|---:|---|---|
| **Tier 1: Labelled Synthetic Corpus** (`tests/corpus/`) | 26 | **Measured above** | Pillow-rendered scans, PDFs, rotated/noisy/script/multilingual/adversarial docs. |
| **Tier 2: Publicly Available Sample Documents** (`tests/corpus_public/`) | 1 | **Measured below (separate)** | Public-domain IRS Form W-9 (`irs_form_w9_public.pdf`, 6 pages, 37,692 OCR chars, 8/8 bbox-grounded fields, `en`, 10,475 ms, 0 false security flags; failure case: IRS statutory penalty prose triggered `legal_notice` instead of `government_notice`). |
| **Tier 3: Redacted Pilot Customer Documents** | 0 | **Not yet run** | Requires signed pilot NDA/DPA with 2–3 Commercial Property Management operators. |

## 4. Honest Interpretation
- Both engines share the same underlying local `tesseract` binary, so OCR quality on **rotated/noisy/script** scans reflects real local Tesseract strengths and limits.
- **`carrow_hybrid`'s concrete advantage** is **pixel-level bounding-box evidence grounding**, **adaptive PSM fallback**, **calibrated confidence scoring**, **contradictory-amount flagging**, and **security quarantine** — turning raw OCR text into auditable, human-verifiable case fields.
- **Next benchmark before paid pilots:** Re-run this exact harness on 50–100 *real, redacted customer scans* comparing `carrow_hybrid` against Azure AI Document Intelligence `Read` or a ZDR vision-language model.
