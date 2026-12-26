# AI Document Intelligence Pipeline — Carrow

## 1. Design Philosophy: Grounded Hybrid Extraction
Raw OCR is a commodity; **trustworthy extraction with verifiable evidence** is the product. Carrow uses a **local-first, pluggable multi-tier pipeline**:

1. **Ingestion & Rasterization (`src/lib/pipeline.ts`):**
   - **PDFs:** Multi-page rasterization via `pdftoppm -png -r 180` (caps at 15 pages in local mode to bound latency). Also extracts embedded PDF text layer via `pdftotext` when available for cross-checking!
   - **Images (PNG/JPG/WEBP):** Direct pixel analysis + dimensions via PNG/JPEG header parser (or Python/PIL if needed, falling back cleanly to TSV page bounds).
   - **TXT/EML:** Native RFC-style header + body parsing (no OCR needed, synthetic line coordinates).
2. **Pipeline A — `tesseract_basic` (Baseline for Benchmarking):**
   - Single-pass `tesseract <img_path> stdout --psm 3`.
   - Simple regex extraction (no TSV bounding boxes, no word-confidence calibration, no multi-PSM retry).
3. **Pipeline B — `carrow_hybrid` (Default Production Local Engine):**
   - Runs `tesseract <img_path> stdout --psm 3 tsv` (falling back/retrying with `--psm 6` or `--psm 4` when average confidence < 0.62!).
   - Extracts **word-level text, real pixel bounding boxes `{x, y, w, h}`, and real Tesseract word confidence scores**.
   - Computes image/text quality diagnostics (blur/low-conf handwriting warning, sparse-text warning, dense-ink/stamp/annotation cue).
   - Detects **language** (`en`, `de`, `fr`, `es`, or `unknown`) via stopword/diacritic scoring.
   - Extracts structured fields **only when grounded in OCR text**, attaching exact `{ page, bbox, sourceSpan, confidence, method }`:
     - `sender_name` (from letterhead / `From:` / signature block)
     - `sender_email`
     - `document_date` (normalizes ISO, US `MM/DD/YYYY`, EU `DD.MM.YYYY`, written months)
     - `deadline_date` (explicit `due by`, `within X days`, `respond by`, `deadline`, `frist`)
     - `reference_number` (policy #, invoice #, claim #, case ref, account #)
     - `amount` (currency + numeric value with explicit label preference: `Total Due`, `Claim Amount`, `Amount`, `Betrag`)
     - `recipient_department` / `intent`
     - `missing_items[]` (checks required checklist per document type — e.g., claims require policy ref + incident date + supporting proof + signature!)
   - Classifies **document type** (`invoice`, `claim`, `complaint`, `legal_notice`, `contract_amendment`, `application`, `proof_of_delivery`, `government_notice`, `account_correction`, `correspondence`).
   - Classifies **intent** & **urgency** (`critical`, `high`, `normal`, `low`) combining deadline proximity + legal/dispute/overdue keywords.
   - Runs **Prompt-Injection & Security Scanner** (`src/lib/security-scanner.ts`).
   - Runs **Evidence-Grounding Check** verifying every non-null field value matches an actual OCR span (prevents silent hallucination!).
4. **Optional Pipeline C — Cloud VLM / Azure AI Document Intelligence Adapter (`src/lib/cloud-adapter.ts`):**
   - Clean typed interface activated **only** when `AZURE_DOC_INTEL_ENDPOINT`/`KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY` is configured and `org.local_only_extraction === 0`.
   - When unconfigured, explicitly reports `configured: false` in Settings & Health — **never** simulates cloud calls.

## 2. Known Honest Limitations of Local OCR
- Cursive, smudged, or heavily angled handwriting scores lower than cloud HTR (Hyperscience / Azure Read / frontier VLMs). Carrow **honestly surfaces low confidence** and routes those docs directly to `needs_review` with zoomed evidence crops rather than guessing!
