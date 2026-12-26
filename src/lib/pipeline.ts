import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  classifyDocument,
  detectLanguage,
  extractFieldsFromPages,
  parseTesseractTsv,
  type TsvWord,
} from "./extraction-core";
import { scanDocumentSecurity } from "./security-scanner";
import { readPrivateBlob, savePrivateBlob } from "./storage";
import type { PageExtractionResult, PipelineResult } from "./types";

const execFileAsync = promisify(execFile);

const MAX_PDF_PAGES = 15;

export async function checkLocalOcrTools(): Promise<{
  tesseract: boolean;
  pdftoppm: boolean;
}> {
  const check = async (bin: string) => {
    try {
      await execFileAsync(bin, ["-v"]);
      return true;
    } catch {
      try {
        await execFileAsync("which", [bin]);
        return true;
      } catch {
        return false;
      }
    }
  };
  const [tesseract, pdftoppm] = await Promise.all([
    check("tesseract"),
    check("pdftoppm"),
  ]);
  return { tesseract, pdftoppm };
}

function parsePngDimensions(buf: Buffer): { width: number; height: number } {
  if (
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return {
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
    };
  }
  return { width: 1200, height: 1600 };
}

async function runTesseractTsv(
  imgPath: string,
  psm: number
): Promise<{
  words: TsvWord[];
  pageWidth: number;
  pageHeight: number;
  avgConfidence: number;
  text: string;
}> {
  const { stdout } = await execFileAsync(
    "tesseract",
    [imgPath, "stdout", "--psm", String(psm), "tsv"],
    { timeout: 30000, maxBuffer: 15 * 1024 * 1024 }
  );
  return parseTesseractTsv(stdout);
}

async function runTesseractPlain(imgPath: string): Promise<string> {
  const { stdout } = await execFileAsync(
    "tesseract",
    [imgPath, "stdout", "--psm", "3"],
    { timeout: 30000, maxBuffer: 15 * 1024 * 1024 }
  );
  return stdout;
}

export async function runDocumentPipeline(params: {
  orgId: string;
  storageKey: string;
  mimeType: string;
  mode?: "tesseract_basic" | "carrow_hybrid";
  savePageImages?: boolean;
}): Promise<PipelineResult> {
  const started = Date.now();
  const mode = params.mode ?? "carrow_hybrid";
  const savePageImages = params.savePageImages ?? true;
  const rawBuffer = readPrivateBlob(params.storageKey);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "carrow-ocr-"));
  const pagesData: Array<{
    pageNumber: number;
    text: string;
    words: TsvWord[];
    avgConfidence: number;
    imageStorageKey: string | null;
    widthPx: number;
    heightPx: number;
  }> = [];

  try {
    if (params.mimeType === "text/plain" || params.mimeType === "message/rfc822") {
      const text = rawBuffer.toString("utf8");
      const lines = text.split(/\r?\n/);
      const words: TsvWord[] = [];
      let y = 40;
      lines.forEach((line, lineIdx) => {
        let x = 40;
        for (const tok of line.split(/\s+/).filter(Boolean)) {
          const w = Math.max(12, tok.length * 9);
          words.push({
            text: tok,
            conf: 0.99,
            x,
            y,
            w,
            h: 20,
            lineNum: lineIdx + 1,
            blockNum: 1,
          });
          x += w + 8;
        }
        y += 28;
      });
      pagesData.push({
        pageNumber: 1,
        text,
        words,
        avgConfidence: 0.99,
        imageStorageKey: null,
        widthPx: 1000,
        heightPx: Math.max(600, y + 60),
      });
    } else if (params.mimeType === "application/pdf") {
      const pdfPath = path.join(tmpDir, "input.pdf");
      fs.writeFileSync(pdfPath, rawBuffer);
      const outPrefix = path.join(tmpDir, "page");
      await execFileAsync(
        "pdftoppm",
        ["-png", "-r", "160", "-l", String(MAX_PDF_PAGES), pdfPath, outPrefix],
        { timeout: 45000 }
      );
      const pngFiles = fs
        .readdirSync(tmpDir)
        .filter((f) => f.startsWith("page-") && f.endsWith(".png"))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

      for (let i = 0; i < pngFiles.length; i++) {
        const pagePath = path.join(tmpDir, pngFiles[i]);
        const imgBuf = fs.readFileSync(pagePath);
        const dims = parsePngDimensions(imgBuf);
        const imageStorageKey = savePageImages
          ? savePrivateBlob(params.orgId, imgBuf, ".png")
          : null;

        if (mode === "tesseract_basic") {
          const text = await runTesseractPlain(pagePath);
          pagesData.push({
            pageNumber: i + 1,
            text,
            words: [],
            avgConfidence: text.trim().length > 0 ? 0.72 : 0,
            imageStorageKey,
            widthPx: dims.width,
            heightPx: dims.height,
          });
        } else {
          let tsv = await runTesseractTsv(pagePath, 3);
          if (tsv.avgConfidence < 0.62 && tsv.text.trim().length < 250) {
            const alt = await runTesseractTsv(pagePath, 6);
            if (
              alt.avgConfidence > tsv.avgConfidence ||
              alt.text.trim().length > tsv.text.trim().length * 1.15
            ) {
              tsv = alt;
            }
          }
          pagesData.push({
            pageNumber: i + 1,
            text: tsv.text,
            words: tsv.words,
            avgConfidence: tsv.avgConfidence,
            imageStorageKey,
            widthPx: tsv.pageWidth || dims.width,
            heightPx: tsv.pageHeight || dims.height,
          });
        }
      }
    } else {
      // Image (PNG/JPEG/WEBP)
      const ext =
        params.mimeType === "image/png"
          ? ".png"
          : params.mimeType === "image/webp"
            ? ".webp"
            : ".jpg";
      const imgPath = path.join(tmpDir, `input${ext}`);
      fs.writeFileSync(imgPath, rawBuffer);
      const dims =
        params.mimeType === "image/png"
          ? parsePngDimensions(rawBuffer)
          : { width: 1200, height: 1600 };

      if (mode === "tesseract_basic") {
        const text = await runTesseractPlain(imgPath);
        pagesData.push({
          pageNumber: 1,
          text,
          words: [],
          avgConfidence: text.trim().length > 0 ? 0.72 : 0,
          imageStorageKey: savePageImages ? params.storageKey : null,
          widthPx: dims.width,
          heightPx: dims.height,
        });
      } else {
        let tsv = await runTesseractTsv(imgPath, 3);
        if (tsv.avgConfidence < 0.62 && tsv.text.trim().length < 250) {
          const alt = await runTesseractTsv(imgPath, 6);
          if (
            alt.avgConfidence > tsv.avgConfidence ||
            alt.text.trim().length > tsv.text.trim().length * 1.15
          ) {
            tsv = alt;
          }
        }
        pagesData.push({
          pageNumber: 1,
          text: tsv.text,
          words: tsv.words,
          avgConfidence: tsv.avgConfidence,
          imageStorageKey: savePageImages ? params.storageKey : null,
          widthPx: tsv.pageWidth || dims.width,
          heightPx: tsv.pageHeight || dims.height,
        });
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const ocrText = pagesData.map((p) => p.text).join("\n\n").trim();
  const language = detectLanguage(ocrText);
  const { documentType, intent, urgency } = classifyDocument(ocrText);
  const securityFlags = scanDocumentSecurity(ocrText);
  const extracted = extractFieldsFromPages(
    pagesData.map((p) => ({
      pageNumber: p.pageNumber,
      text: p.text,
      words: p.words,
      avgConfidence: p.avgConfidence,
    })),
    mode
  );

  // Honest overall confidence calculation
  const populated = extracted.fields.filter((f) => f.fieldValue !== null);
  let overallConfidence =
    populated.length > 0
      ? populated.reduce((a, f) => a + f.confidence, 0) / populated.length
      : 0;
  if (securityFlags.some((f) => f.severity === "critical")) {
    overallConfidence = Math.min(overallConfidence, 0.35);
  }
  if (extracted.contradictoryAmounts) {
    overallConfidence = Math.min(overallConfidence, 0.58);
  }

  const pages: PageExtractionResult[] = pagesData.map((p) => ({
    pageNumber: p.pageNumber,
    imageStorageKey: p.imageStorageKey,
    widthPx: p.widthPx,
    heightPx: p.heightPx,
    ocrText: p.text,
    avgConfidence: Number(p.avgConfidence.toFixed(3)),
  }));

  const processingMs = Date.now() - started;

  return {
    pipelineVersion: mode,
    ocrText,
    pages,
    fields: extracted.fields,
    documentType,
    intent,
    language,
    urgency,
    overallConfidence: Number(overallConfidence.toFixed(3)),
    missingItems: extracted.missingItems,
    suggestedSteps: extracted.suggestedSteps,
    draftResponse: extracted.draftResponse,
    securityFlags,
    processingMs,
    estimatedCostUsd: 0.0004 * Math.max(1, pages.length), // local compute estimate only
    qualityWarnings: extracted.qualityWarnings,
  };
}
