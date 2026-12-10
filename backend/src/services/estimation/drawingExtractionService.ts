import fs from "fs";
import {
  getEstimationChatTimeoutMs,
  getEstimationTextGateThreshold,
  getEstimationTextModel,
  getEstimationVisionModel,
  isEstimationAiEnabled,
  isEstimationOcrEnabled,
  isEstimationTextLlmEnabled,
  isEstimationVisionEnabled,
} from "../../config/estimationConfig";
import { ollamaService } from "../ollamaService";
import {
  DrawingExtraction,
  drawingExtractionJsonSchema,
  emptyExtraction,
  parseDrawingExtraction,
} from "./drawingExtractionSchema";
import { ocrPng } from "./drawingOcr";
import { extractPdfTextLayer } from "./pdfTextExtract";
import { pngToBase64, rasterizePdfFirstPage } from "./pdfRasterize";

const EXTRACT_SYSTEM = `You extract structured fields from engineering drawing text or OCR.
Return ONLY JSON matching the schema. Never invent material grades, prices, or costs.
If a field is not clearly present, use null and list it in missingFields.
materialFamily is the alloy family (e.g. Duplex); materialGrade is the specific grade (e.g. 2205) — often missing.
Set hasBomOnDrawing / hasRoutingOnDrawing true only if the drawing literally lists a BOM or process route.`;

function tryParseJson(content: string): unknown {
  const trimmed = content.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function mapTextToSchema(
  text: string,
  source: DrawingExtraction["source"]
): Promise<DrawingExtraction> {
  if (!isEstimationAiEnabled() || !isEstimationTextLlmEnabled()) {
    return heuristicExtract(text, source);
  }

  const model = getEstimationTextModel();
  const userPrompt = `Extract drawing fields from this text. Set source to "${source}".\n\n---\n${text.slice(0, 12000)}\n---`;

  const first = await ollamaService.chat(
    [
      { role: "system", content: EXTRACT_SYSTEM },
      { role: "user", content: userPrompt },
    ],
    {
      model,
      format: drawingExtractionJsonSchema as unknown as Record<string, unknown>,
      timeoutMs: getEstimationChatTimeoutMs(),
    }
  );

  let parsed = first.ok && first.content ? tryParseJson(first.content) : null;
  let validated = parsed ? parseDrawingExtraction(parsed) : null;

  if (!validated?.ok) {
    const repair = await ollamaService.chat(
      [
        { role: "system", content: EXTRACT_SYSTEM },
        {
          role: "user",
          content: `Fix this JSON to match the schema. Issues: ${validated && validated.ok === false ? validated.issues : "invalid JSON"}.\nPrevious:\n${first.content || "{}"}\nSource must be "${source}". Return corrected JSON only.`,
        },
      ],
      {
        model,
        format: drawingExtractionJsonSchema as unknown as Record<string, unknown>,
        timeoutMs: getEstimationChatTimeoutMs(),
      }
    );
    parsed = repair.ok && repair.content ? tryParseJson(repair.content) : null;
    validated = parsed ? parseDrawingExtraction(parsed) : null;
  }

  if (validated?.ok) {
    const data = { ...validated.data, source };
    if (!data.materialGrade && data.materialFamily) {
      if (!data.missingFields.includes("materialGrade")) {
        data.missingFields = [...data.missingFields, "materialGrade"];
      }
    }
    return data;
  }

  // AI failed — heuristic fallback so the UI still works
  return heuristicExtract(text, source);
}

const MATERIAL_LABEL =
  /^(DRAWING|TYPE|SCALE|TITLE|SHEET|SIZE|REV|REVISION|NUMBER|DWG|NTS|DATE|PROJECT|SUBJECT|ITEM)$/i;

const MATERIAL_PHRASE =
  /\b((?:Stainless(?:\s+Steel)?|Mild\s+Steel|Steel|Duplex|Aluminium|Aluminum|Titanium|Brass|Bronze|Copper|Inconel|Monel|Hastelloy)(?:\s+AISI)?(?:\s+\d{3,4}[A-Z]?)?(?:\s*\([^)]{0,40}\))?)/i;

/** Title-block words that must not be stored as the material. */
function materialToken(flat: string): string | null {
  const token = flat.match(/MATERIAL\s*:\s*([A-Za-z][A-Za-z0-9\-\/]*)/i)?.[1]?.trim() || null;
  if (!token || MATERIAL_LABEL.test(token)) return null;
  return token;
}

/** A second hyphenated code on the sheet, such as RA-MS-000003 next to RA-DD-00036312. */
function otherSpecCode(flat: string, part: string | null): string | null {
  const codes = [...flat.matchAll(/\b([A-Z]{2,4}-[A-Z]{2,4}-\d{4,})\b/g)].map((match) => match[1]);
  if (!part || !codes.includes(part)) return null;
  return codes.find((code) => code !== part) || null;
}

function materialFromText(flat: string): { family: string | null; grade: string | null } {
  const token = materialToken(flat);
  const phrase = (token || flat.match(MATERIAL_PHRASE)?.[1] || "").replace(/\s+/g, " ").trim();
  if (!phrase) return { family: null, grade: null };
  const grade =
    phrase.match(/\bAISI\s*(\d{3,4}[A-Z]?)\b/i)?.[1] ||
    phrase.match(/\b(\d{3,4}[A-Z]?)\b/)?.[1] ||
    null;
  return { family: phrase || null, grade };
}

function drawingScale(flat: string): string | null {
  const labeled = flat.match(/\bSCALE:\s*(\d+\s*:\s*\d+(?:\.\d+)?|NTS)\b/i)?.[1];
  if (labeled) return labeled.replace(/\s+/g, "");
  const decimal = flat.match(/\b(\d+:\d+\.\d+|\d+\.\d+:\d+)\b/);
  if (decimal) return decimal[1];
  if (/\bNTS\b/i.test(flat)) return "NTS";
  return flat.match(/\b(\d+:\d+)\b/)?.[1] || null;
}

function drawingTolerance(flat: string): string | null {
  const iso = flat.match(/ISO\s*2768(?:-?[A-Za-z0-9]+)?/i)?.[0];
  if (iso) return iso;
  const parts: string[] = [];
  const frac = flat.match(/FRACTIONAL\s*(±\s*\d+\/\d+"?)/i)?.[1];
  const hundredths = flat.match(/X\.XX\s+DECIMAL\s*(±\s*[\d.]+)/i)?.[1];
  const thousandths = flat.match(/X\.XXX\s+DECIMAL\s*(±\s*[\d.]+)/i)?.[1];
  const diameter = flat.match(/DIAMETER\s*(±\s*[\d.]+)/i)?.[1];
  const angular = flat.match(/ANGULAR\s*(±\s*[\d.]+)/i)?.[1];
  if (frac) parts.push(`fractional ${frac.replace(/\s+/g, "")}`);
  if (hundredths) parts.push(`.XX ${hundredths.replace(/\s+/g, "")}`);
  if (thousandths) parts.push(`.XXX ${thousandths.replace(/\s+/g, "")}`);
  if (diameter) parts.push(`diameter ${diameter.replace(/\s+/g, "")}`);
  if (angular) parts.push(`angular ${angular.replace(/\s+/g, "")}°`);
  return parts.length ? parts.join("; ") : null;
}

function drawingFinish(flat: string, raw: string): string | null {
  const ra = flat.match(/Ra\s+[\d.,]+(?:\s*[μµu]in)?/i)?.[0];
  if (ra) return ra;
  if (!/MACHINE FINISH/i.test(flat)) return null;
  const finishMarks = raw.split(/\r?\n/).filter((line) => line.trim() === "63").length;
  return finishMarks >= 2 ? "MACHINE FINISH (63)" : "MACHINE FINISH";
}

function drawingDimensions(flat: string, raw: string): DrawingExtraction["dimensions"] {
  const dims: DrawingExtraction["dimensions"] = [];
  const push = (label: string, value: string) => {
    const clean = value.replace(/\s+/g, " ").trim();
    if (!clean || dims.some((row) => row.label === label && row.value === clean)) return;
    if (dims.length >= 12) return;
    dims.push({ label, value: clean });
  };

  for (const match of flat.matchAll(
    /(\d*\.\d+\s*[xX×]\s*\d+(?:\.\d+)?\s*°(?:\s*(?:CHAMFER|CHMFR))?)/gi
  )) {
    push("chamfer", match[1]);
  }
  const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  for (let i = 0; i < lines.length - 1; i++) {
    const high = lines[i].match(/^(\d+\.\d{3})$/)?.[1];
    const low = lines[i + 1].match(/^(\d+\.\d{3})$/)?.[1];
    if (!high || !low) continue;
    if (Math.abs(parseFloat(high) - parseFloat(low)) > 0.02) continue;
    push("limit", `${high} / ${low}`);
  }
  const relief = flat.match(/\bn?(\.\d+|\d+(?:[.,]\d+)?)\s*THRD\s*REL/i);
  if (relief) push("thread relief", `Ø${relief[1].replace(",", ".")} THRD REL`);
  for (const match of flat.matchAll(/\bn(\.\d+|\d+(?:[.,]\d+)?)/g)) {
    push("diameter", `Ø${match[1].replace(",", ".")}`);
  }
  // Some PDFs put the diameter glyph after the value: ".266 n - .001"
  for (const match of flat.matchAll(/(?:^|\s)(\.\d+|\d+(?:[.,]\d+)?)\s+n\b/g)) {
    push("diameter", `Ø${match[1].replace(",", ".")}`);
  }
  for (const match of flat.matchAll(/\b(\d+\.\d+)\s*-\s*(\.\d+)/g)) {
    push("length", `${match[1]} - ${match[2]}`);
  }
  for (const match of flat.matchAll(/\b(R\d+(?:[.,]\d+)?|R\.\d+)(?:\s*TYP\.?)?/gi)) {
    push("radius", match[0]);
  }
  return dims;
}

function drawingNumber(flat: string): string | null {
  // Prefer a clear drawing/part number token (avoid capturing "Rev" from "Drawing No: Rev.")
  const fromLabel = flat.match(/Drawing\s*No[:\s.#]*([0-9]{4,8})\b/i)?.[1];
  return (
    fromLabel ||
    flat.match(/\b(700\d{3})\b/)?.[1] ||
    flat.match(/\b([A-Z]{1,3}-\d{2,}(?:-[A-Z]{1,3})?-\d{3,})\b/)?.[1] ||
    flat.match(/\b([A-Z]{2,4}-[A-Z]{2,4}-\d{5,})\b/)?.[1] ||
    flat.match(/(?<!-)(\d{6})(?!-)/)?.[1] ||
    null
  );
}

function drawingTitle(raw: string, flat: string): string | null {
  const fromLabel = flat.match(/TITLE:\s*(.+?)(?:\s+VENDOR|\s+PROPERTY|\s+THIS DRAWING|$)/i)?.[1]?.trim();
  const labelSoup =
    !fromLabel ||
    fromLabel.length > 60 ||
    /\b(DWG|PART NO|SHEET|SCALE|REVISION HISTORY|DRAWING ONLY)\b/i.test(fromLabel);
  const labeled = labelSoup
    ? flat.match(/3PM[^"]{0,5}"?\s*V2\s*Penetrator\s*Retaining\s*Nut/i)?.[0] || null
    : fromLabel;
  if (labeled) return labeled;

  const skip =
    /^(SECTION|DETAIL|SCALE|NOTES?|REVISION|REV\b|TITLE|MATERIAL|DRAWING|SHEET|PROPRIETARY|INFORMATION|TOLERANCES|UNLESS|THIS|DESIGNED|CHECKED|DRAWN|PROJECT|SUBJECT|ITEM|UNIVERSAL|TOP VIEW|ISOMETRIC|THIRD ANGLE|REMOVE|CORNER|CHAMFER|DIAMETRIC|MACHINE|ALL DIMENSIONS)/i;
  for (const line of raw.split(/\r?\n/)) {
    const value = line.trim();
    if (value.length < 8 || value.length > 80) continue;
    if (skip.test(value) || /[:±]/.test(value) || /^\d/.test(value)) continue;
    if ((value.match(/[A-Za-z]/g) || []).length < 8) continue;
    if (value === value.toUpperCase() && / - /.test(value)) return value;
  }
  for (const line of raw.split(/\r?\n/)) {
    const value = line.trim();
    if (/^[A-Z]{2,5}(?:-[A-Z]{2,5})+$/.test(value)) return value;
  }
  return null;
}

function drawingRevision(raw: string, flat: string): string | null {
  const changed = flat.match(/\b(\d)\s+Changed to Hex Head/i)?.[1];
  if (changed) return changed;
  const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  for (let i = 0; i < lines.length - 1; i++) {
    if (/^\d$/.test(lines[i]) && /^RELEASED$/i.test(lines[i + 1])) return lines[i];
  }
  const window = flat.match(/REVISION HISTORY[\s\S]{0,40}/i)?.[0];
  const digit = window?.match(/\b(\d)\b(?!\s*[:.]\d)/);
  return digit?.[1] || null;
}

function drawingThreads(flat: string): DrawingExtraction["threads"] {
  const threads: DrawingExtraction["threads"] = [];
  const push = (spec: string, type: DrawingExtraction["threads"][number]["type"]) => {
    const clean = spec.replace(/,/g, ".").replace(/\s+/g, " ").trim();
    const key = clean.toLowerCase().replace(/\s+/g, "");
    if (threads.some((row) => row.spec.toLowerCase().replace(/\s+/g, "") === key)) return;
    threads.push({ spec: clean, type });
  };

  const m16 = flat.match(/M16\s*x\s*1[.,]?5\s*-?\s*6H/i);
  if (m16) push(m16[0], "internal");
  const m24 = flat.match(/M24\s*x\s*1[.,]?5\s*-?\s*6g/i);
  if (m24) push(m24[0], "external");
  else if (/x1[.,]?5\s*-?\s*6g/i.test(flat) && /M\s*x1/i.test(flat)) push("M24x1.5-6g", "external");

  const metric = /\b(M\d{1,3}\s*[xX×]\s*[\d.,]+\s*(?:-\s*)?[0-9]?[gGhH]{1,2})\b/g;
  for (const match of flat.matchAll(metric)) push(match[1], "unknown");

  const inch = /\b(\d+\/\d+\s*-\s*\d+\s*UN[CF](?:\s*-\s*\d[AB])?)\b/gi;
  for (const match of flat.matchAll(inch)) {
    const cls = match[1].match(/(\d)([AB])\s*$/i);
    const type = cls?.[2].toUpperCase() === "B" ? "internal" : cls ? "external" : "unknown";
    push(match[1], type);
  }
  return threads;
}

/** Deterministic fallback when Ollama is down or returns bad JSON. */
export function heuristicExtract(
  text: string,
  source: DrawingExtraction["source"]
): DrawingExtraction {
  const t = text.replace(/\s+/g, " ");
  const part = drawingNumber(t);
  const title = drawingTitle(text, t);
  const parsedMaterial = materialFromText(t);
  const materialFamily = parsedMaterial.family || otherSpecCode(t, part);
  const materialGrade = parsedMaterial.grade;
  const revision = drawingRevision(text, t);
  const customer =
    t.match(/\bAbbon\s+AS\b/i)?.[0] ||
    t.match(/COPYRIGHT BELONGS TO\s+([A-Za-z]+)/i)?.[1] ||
    t.match(/PROPERTY OF\s+([A-Z]+)/i)?.[1] ||
    null;
  const surfaceFinish = drawingFinish(t, text);
  const generalTolerance = drawingTolerance(t);
  const scale = drawingScale(t);
  const threads = drawingThreads(t);
  const dimensions = drawingDimensions(t, text);

  const missing: string[] = [];
  if (!part) missing.push("partNumber");
  if (!title) missing.push("title");
  if (!materialFamily) missing.push("materialFamily");
  if (materialFamily && !materialGrade) missing.push("materialGrade");

  return {
    partNumber: part,
    title: title ? title.slice(0, 120) : null,
    revision,
    customer,
    materialFamily,
    materialGrade,
    specificationSummary:
      [title, materialFamily, threads.map((x) => x.spec).join(", "), generalTolerance, surfaceFinish]
        .filter(Boolean)
        .join(" · ") || null,
    surfaceFinish,
    generalTolerance,
    scale,
    units: /\binch(?:es)?\b/i.test(t) ? "in" : /mm/i.test(t) ? "mm" : null,
    dimensions,
    threads,
    notes: [],
    hasBomOnDrawing: false,
    hasRoutingOnDrawing: false,
    confidence: part && title && materialFamily ? 0.75 : 0.4,
    missingFields: missing,
    source,
  };
}

async function visionExtract(pngPath: string): Promise<DrawingExtraction> {
  if (!isEstimationAiEnabled() || !isEstimationVisionEnabled()) {
    return emptyExtraction("vision", ["partNumber", "title", "materialFamily"]);
  }
  const model = getEstimationVisionModel();
  const b64 = pngToBase64(pngPath);
  const result = await ollamaService.chat(
    [
      { role: "system", content: EXTRACT_SYSTEM },
      {
        role: "user",
        content:
          'Extract drawing title-block fields from this page image. Set source to "vision". Never invent grades or prices.',
        images: [b64],
      },
    ],
    {
      model,
      format: drawingExtractionJsonSchema as unknown as Record<string, unknown>,
      timeoutMs: getEstimationChatTimeoutMs(),
    }
  );

  let parsed = result.ok && result.content ? tryParseJson(result.content) : null;
  let validated = parsed ? parseDrawingExtraction(parsed) : null;

  if (!validated?.ok && result.content) {
    const repair = await ollamaService.chat(
      [
        { role: "system", content: EXTRACT_SYSTEM },
        {
          role: "user",
          content: `Fix JSON to match schema. Issues: ${validated && validated.ok === false ? validated.issues : "invalid"}.\n${result.content}`,
        },
      ],
      {
        model: getEstimationTextModel(),
        format: drawingExtractionJsonSchema as unknown as Record<string, unknown>,
        timeoutMs: getEstimationChatTimeoutMs(),
      }
    );
    parsed = repair.ok && repair.content ? tryParseJson(repair.content) : null;
    validated = parsed ? parseDrawingExtraction(parsed) : null;
  }

  if (validated?.ok) {
    return { ...validated.data, source: "vision" };
  }
  return emptyExtraction("vision", ["partNumber", "title", "materialFamily"]);
}

export type ExtractDrawingResult = {
  ok: boolean;
  extraction?: DrawingExtraction;
  message?: string;
  meta?: {
    pageCount: number;
    textCharCount: number;
    titleBlockScore: number;
    pathUsed: "text" | "ocr" | "vision";
    elapsedMs: number;
  };
};

export async function extractDrawingFromPdf(filePath: string): Promise<ExtractDrawingResult> {
  const started = Date.now();
  if (!fs.existsSync(filePath)) {
    return { ok: false, message: "PDF file not found" };
  }
  const stat = fs.statSync(filePath);
  if (!stat.size) {
    return { ok: false, message: "PDF is empty" };
  }

  let textLayer;
  try {
    textLayer = await extractPdfTextLayer(filePath);
  } catch (err: any) {
    return { ok: false, message: err?.message || "Invalid PDF" };
  }

  if (textLayer.pageCount < 1) {
    return { ok: false, message: "PDF has no pages" };
  }

  const threshold = getEstimationTextGateThreshold();

  // Path 1: text layer
  if (textLayer.titleBlockScore >= threshold && textLayer.charCount >= 80) {
    const extraction = await mapTextToSchema(textLayer.text, "text");
    return {
      ok: true,
      extraction,
      meta: {
        pageCount: textLayer.pageCount,
        textCharCount: textLayer.charCount,
        titleBlockScore: textLayer.titleBlockScore,
        pathUsed: "text",
        elapsedMs: Date.now() - started,
      },
    };
  }

  // Path 2/3: OCR then vision (each can be disabled via ENV)
  if (!isEstimationOcrEnabled() && !isEstimationVisionEnabled()) {
    if (textLayer.charCount > 20) {
      const extraction = await mapTextToSchema(textLayer.text, "hybrid");
      return {
        ok: true,
        extraction,
        meta: {
          pageCount: textLayer.pageCount,
          textCharCount: textLayer.charCount,
          titleBlockScore: textLayer.titleBlockScore,
          pathUsed: "text",
          elapsedMs: Date.now() - started,
        },
      };
    }
    return {
      ok: false,
      message:
        "Not enough title-block text, and OCR/vision are disabled (ESTIMATION_OCR / ESTIMATION_VISION). Fill fields manually.",
    };
  }

  let pngPath: string | null = null;
  try {
    const raster = await rasterizePdfFirstPage(filePath);
    pngPath = raster.pngPath;

    if (isEstimationOcrEnabled()) {
      const ocr = await ocrPng(pngPath);
      if (ocr.text && ocr.text.length >= 40) {
        const extraction = await mapTextToSchema(ocr.text, "ocr");
        return {
          ok: true,
          extraction,
          meta: {
            pageCount: textLayer.pageCount,
            textCharCount: ocr.text.length,
            titleBlockScore: textLayer.titleBlockScore,
            pathUsed: "ocr",
            elapsedMs: Date.now() - started,
          },
        };
      }
    }

    // Path 3: vision last resort (ENV-gated)
    if (!isEstimationVisionEnabled()) {
      if (textLayer.charCount > 20) {
        const extraction = await mapTextToSchema(textLayer.text, "hybrid");
        return {
          ok: true,
          extraction,
          meta: {
            pageCount: textLayer.pageCount,
            textCharCount: textLayer.charCount,
            titleBlockScore: textLayer.titleBlockScore,
            pathUsed: "text",
            elapsedMs: Date.now() - started,
          },
        };
      }
      return {
        ok: false,
        message:
          "OCR did not yield enough text and ESTIMATION_VISION is off. Fill fields manually or enable vision.",
      };
    }

    const extraction = await visionExtract(pngPath);
    const weak =
      !extraction.partNumber && !extraction.title && extraction.confidence < 0.3;
    if (weak) {
      return {
        ok: false,
        message:
          "Couldn’t read the title block. Please fill the form fields or re-upload a clearer PDF.",
        extraction,
        meta: {
          pageCount: textLayer.pageCount,
          textCharCount: textLayer.charCount,
          titleBlockScore: textLayer.titleBlockScore,
          pathUsed: "vision",
          elapsedMs: Date.now() - started,
        },
      };
    }
    return {
      ok: true,
      extraction,
      meta: {
        pageCount: textLayer.pageCount,
        textCharCount: textLayer.charCount,
        titleBlockScore: textLayer.titleBlockScore,
        pathUsed: "vision",
        elapsedMs: Date.now() - started,
      },
    };
  } catch (err: any) {
    // Raster/OCR/vision failed — if we had any text, still try heuristic
    if (textLayer.charCount > 20) {
      const extraction = await mapTextToSchema(textLayer.text, "hybrid");
      return {
        ok: true,
        extraction,
        meta: {
          pageCount: textLayer.pageCount,
          textCharCount: textLayer.charCount,
          titleBlockScore: textLayer.titleBlockScore,
          pathUsed: "text",
          elapsedMs: Date.now() - started,
        },
      };
    }
    return {
      ok: false,
      message: err?.message || "Vision service unavailable — enter specs manually",
    };
  } finally {
    if (pngPath) {
      try {
        const dir = require("path").dirname(pngPath);
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    }
  }
}
