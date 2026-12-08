/**
 * Throwaway dimensional extraction spike — multi-approach comparison.
 *
 * Suite mode:
 *   npx ts-node --transpile-only scripts/dimensional-spike.ts --suite \
 *     <vector.pdf> <scan.pdf> <knl.pdf> <answer_key.json>
 *
 * Legacy: pass PDF paths only (simplified report).
 */
import fs from "fs";
import path from "path";
import os from "os";
import { execFileSync } from "child_process";
import { fileURLToPath, pathToFileURL } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");
const PDFJS_DIR = path.join(REPO_ROOT, "node_modules/pdfjs-dist/legacy/build");

type TextItem = {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDeg: number;
  page: number;
};

type WordBox = {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  confidence: number;
};

type AnswerRow = {
  ref: number;
  label: string;
  min?: number | string;
  max?: number | string;
  source?: string;
  note?: string;
};

type RowResult = {
  ref: number;
  label: string;
  found: boolean;
  valueRead: string;
  position: string;
  confidence: string;
};

type CropBox = { name: string; x: number; y: number; w: number; h: number; note?: string };

/** Eye-picked / OCR-anchored boxes on pdfjs raster @400dpi (page 1). */
const CLICK_REF_TEST_TUBE = { w: 6616, h: 4678 };
const CLICK_BOXES_TEST_TUBE: CropBox[] = [
  { name: "ref1_diam_end", x: 1480, y: 1120, w: 280, h: 160, note: "End-view Ø stack (0.755/0.745)" },
  { name: "ref2_angle_arc", x: 2980, y: 1320, w: 400, h: 260, note: "56°40′ wall callout" },
  { name: "ref3_small_stack_90", x: 4180, y: 2080, w: 180, h: 360, note: "§A-A vertical 0.065/0.075" },
  { name: "ref4_length_2280", x: 4380, y: 2940, w: 380, h: 140, note: "2.280 dimension" },
  { name: "ref5_notes_radius", x: 180, y: 3800, w: 1500, h: 180, note: "NOTES radius 0.005/0.010" },
];

const CLICK_REF_KNL = { w: 4679, h: 3308 };
const CLICK_BOXES_KNL: CropBox[] = [
  { name: "ref1_diam_end", x: 980, y: 720, w: 240, h: 150, note: "End-view Ø stack" },
  { name: "ref2_angle_arc", x: 1520, y: 900, w: 320, h: 220, note: "56°40′ wall callout" },
  { name: "ref3_small_stack_90", x: 2180, y: 1380, w: 150, h: 280, note: "§A-A vertical 0.065/0.075" },
  { name: "ref4_length_2280", x: 2660, y: 1880, w: 340, h: 120, note: "2.280 (OCR anchor ~2813,1947)" },
  { name: "ref5_notes_radius", x: 200, y: 2880, w: 950, h: 140, note: "NOTES radius line" },
];

function rotationFromTransform(t: number[]): number {
  const [a, b] = t;
  return Math.round((Math.atan2(b, a) * 180) / Math.PI);
}

async function loadPdfJs() {
  const pdfUrl = path.join(PDFJS_DIR, "pdf.mjs");
  const worker = path.join(PDFJS_DIR, "pdf.worker.mjs");
  const pdfjs = await import(pathToFileURL(pdfUrl).href);
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(worker).href;
  return pdfjs;
}

async function extractTextItems(pdfPath: string): Promise<{ pages: number; items: TextItem[] }> {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const doc = await pdfjs.getDocument({
    data,
    useSystemFonts: true,
    useWorkerFetch: false,
    isEvalSupported: false,
  }).promise;
  const numPages = doc.numPages;
  const items: TextItem[] = [];
  for (let p = 1; p <= numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    for (const raw of content.items as any[]) {
      if (!raw.str || !String(raw.str).trim()) continue;
      const t = raw.transform as number[];
      items.push({
        str: String(raw.str),
        x: Math.round((t[4] ?? 0) * 100) / 100,
        y: Math.round((t[5] ?? 0) * 100) / 100,
        width: Math.round((raw.width ?? 0) * 100) / 100,
        height: Math.round((raw.height ?? 0) * 100) / 100,
        rotationDeg: rotationFromTransform(t),
        page: p,
      });
    }
  }
  return { pages: numPages, items };
}

function parseTesseractTsv(tsv: string): WordBox[] {
  return tsv
    .trim()
    .split("\n")
    .slice(1)
    .filter((line) => line.startsWith("5\t"))
    .map((line) => {
      const c = line.split("\t");
      const x0 = Number(c[6]) || 0;
      const y0 = Number(c[7]) || 0;
      const w = Number(c[8]) || 0;
      const h = Number(c[9]) || 0;
      return {
        text: String(c[11] || "").trim(),
        x0,
        y0,
        x1: x0 + w,
        y1: y0 + h,
        confidence: Number(c[10]) || 0,
      };
    })
    .filter((w) => w.text.length > 0);
}

async function ocrBuffer(
  buf: Buffer
): Promise<{ words: WordBox[]; fullText: string; avgConf: number }> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng");
  try {
    const { data } = await worker.recognize(buf, {}, { tsv: true });
    const words = parseTesseractTsv(String(data.tsv || ""));
    const avgConf =
      words.length > 0 ? words.reduce((s, w) => s + w.confidence, 0) / words.length : 0;
    return { words, fullText: String(data.text || ""), avgConf };
  } finally {
    await worker.terminate().catch(() => undefined);
  }
}

async function ocrFile(pngPath: string) {
  return ocrBuffer(fs.readFileSync(pngPath));
}

type RasterMeta = { pngPath: string; width: number; height: number; viewportW: number; dpr: number };

/** Render PDF page to PNG via pdfjs + @napi-rs/canvas (flat scans; avoids Chrome PDF viewer chrome). */
async function rasterizePdf(pdfPath: string, dpiApprox: number, pdfPage = 1): Promise<RasterMeta> {
  const { createCanvas } = await import("@napi-rs/canvas");
  const pdfjs = await loadPdfJs();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dim-spike-"));
  const pngPath = path.join(tmpDir, `p${pdfPage}-d${dpiApprox}.png`);
  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const doc = await pdfjs.getDocument({
    data,
    useSystemFonts: true,
    useWorkerFetch: false,
    isEvalSupported: false,
  }).promise;
  const page = await doc.getPage(Math.min(pdfPage, doc.numPages));
  const scale = dpiApprox / 72;
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const ctx = canvas.getContext("2d");
  await page.render({ canvasContext: ctx as any, viewport, canvas: canvas as any }).promise;
  fs.writeFileSync(pngPath, canvas.toBuffer("image/png"));
  const width = Math.ceil(viewport.width);
  const height = Math.ceil(viewport.height);
  return { pngPath, width, height, viewportW: width, dpr: 1 };
}

function sipsCropRotate(
  src: string,
  out: string,
  box: { x: number; y: number; w: number; h: number },
  rotateDeg: number,
  scale: number
) {
  const tmp = `${out}.pre.png`;
  fs.copyFileSync(src, tmp);
  const top = Math.max(0, Math.round(box.y));
  const left = Math.max(0, Math.round(box.x));
  let h = Math.max(24, Math.round(box.h));
  let w = Math.max(24, Math.round(box.w));
  const maxDim = 700;
  if (w > maxDim || h > maxDim) {
    const s = maxDim / Math.max(w, h);
    w = Math.round(w * s);
    h = Math.round(h * s);
  }
  execFileSync(
    "sips",
    ["--cropToHeightWidth", String(h), String(w), "--cropOffset", String(top), String(left), tmp, "--out", out],
    { stdio: "pipe" }
  );
  if (rotateDeg) {
    execFileSync("sips", ["-r", String(rotateDeg), out], { stdio: "pipe" });
  }
  if (scale > 1) {
    const dim = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", out], { encoding: "utf8" });
    const pw = Number(dim.match(/pixelWidth: (\d+)/)?.[1] || 100);
    const ph = Number(dim.match(/pixelHeight: (\d+)/)?.[1] || 100);
    const safeScale = pw * ph * scale * scale > 4_000_000 ? Math.min(scale, 2) : scale;
    execFileSync("sips", ["-z", String(Math.round(ph * safeScale)), String(Math.round(pw * safeScale)), out], {
      stdio: "pipe",
    });
  }
  try {
    fs.unlinkSync(tmp);
  } catch {
    /* ignore */
  }
}

function pairStackedLimits(
  items: TextItem[],
  highRe: RegExp,
  lowRe: RegExp,
  maxDist = 45
): { high: TextItem; low: TextItem; dy: number; dx: number }[] {
  const highs = items.filter((i) => highRe.test(i.str));
  const lows = items.filter((i) => lowRe.test(i.str));
  const pairs: { high: TextItem; low: TextItem; dy: number; dx: number }[] = [];
  for (const hi of highs) {
    for (const lo of lows) {
      if (hi.page !== lo.page) continue;
      const dx = Math.abs(hi.x - lo.x);
      const dy = Math.abs(hi.y - lo.y);
      if (dx < maxDist && dy > 0 && dy < maxDist) pairs.push({ high: hi, low: lo, dy, dx });
    }
  }
  return pairs;
}

function extractToleranceSnippets(items: TextItem[], flat: string): string[] {
  const out: string[] = [];
  const keys = [/X\.XX/i, /X\.XXX/i, /ANGULAR/i, /FRACTIONAL/i, /DIAMETER/i, /UNLESS OTHER/i];
  for (const i of items) {
    if (keys.some((k) => k.test(i.str))) out.push(`p${i.page} "${i.str}" @(${i.x},${i.y}) rot=${i.rotationDeg}°`);
  }
  for (const k of keys) {
    const m = flat.match(new RegExp(`.{0,40}${k.source}.{0,40}`, "i"));
    if (m && !out.some((o) => o.includes(m[0].slice(0, 20)))) out.push(`flat: ${m[0].replace(/\s+/g, " ").trim()}`);
  }
  return out.slice(0, 15);
}

function loadAnswerKey(p: string): AnswerRow[] {
  const j = JSON.parse(fs.readFileSync(p, "utf8"));
  return j.rows as AnswerRow[];
}

function rowMatchers(ref: number): Array<{ re: RegExp; label: string }> {
  switch (ref) {
    case 1:
      return [
        { re: /0\.745/, label: "0.745" },
        { re: /0\.755/, label: "0.755" },
      ];
    case 2:
      return [{ re: /56\s*°\s*40|56.{0,3}40/i, label: "56°40" }];
    case 3:
      return [
        { re: /0\.065/, label: "0.065" },
        { re: /0\.075/, label: "0.075" },
      ];
    case 4:
      return [{ re: /2\.280/, label: "2.280" }];
    case 5:
      return [
        { re: /radius|edge/i, label: "radius note" },
        { re: /0\.005/, label: "0.005" },
        { re: /0\.010/, label: "0.010" },
      ];
    default:
      return [];
  }
}

function scoreFromTextItems(items: TextItem[], rows: AnswerRow[]): RowResult[] {
  const flat = items.map((i) => i.str).join(" ");
  return rows.map((row) => {
    const matchers = rowMatchers(row.ref);
    const hits = items.filter((i) => matchers.some((m) => m.re.test(i.str)));
    let found = false;
    let valueRead = "";
    let position = "";
    let confidence = "";

    if (row.ref === 1) {
      const pairs = pairStackedLimits(items, /0\.755/, /0\.745/);
      if (pairs.length) {
        found = true;
        const p = pairs[0];
        valueRead = `${p.high.str} / ${p.low.str}`;
        position = `pdf @(${p.high.x},${p.high.y}) & @(${p.low.x},${p.low.y}) rot=${p.high.rotationDeg}°/${p.low.rotationDeg}°`;
        confidence = "high (stack pair)";
      }
    } else if (row.ref === 3) {
      const pairs = pairStackedLimits(items, /0\.075/, /0\.065/, 60);
      const rot = items.filter(
        (i) => (Math.abs(i.rotationDeg) > 75 && Math.abs(i.rotationDeg) < 105) && /0\.06|0\.07/.test(i.str)
      );
      if (pairs.length) {
        found = true;
        valueRead = `${pairs[0].high.str} / ${pairs[0].low.str}`;
        position = `pdf pair @(${pairs[0].high.x},${pairs[0].high.y}) rot=${pairs[0].high.rotationDeg}°`;
        confidence = pairs[0].high.rotationDeg !== 0 ? "high (rotated stack)" : "high (stack)";
      } else if (rot.length >= 2) {
        found = true;
        valueRead = rot.map((r) => r.str).join(" / ");
        position = rot.map((r) => `@(${r.x},${r.y}) rot=${r.rotationDeg}°`).join("; ");
        confidence = "medium (rotated fragments)";
      }
    } else if (row.ref === 2) {
      const ang = items.filter((i) => /56/.test(i.str) && /°|deg|40|'|′/.test(i.str));
      const rot = items.filter((i) => /56/.test(i.str) && Math.abs(i.rotationDeg) > 20);
      if (ang.length) {
        found = true;
        valueRead = ang.map((a) => a.str).join(" | ");
        position = ang.map((a) => `p${a.page} @(${a.x},${a.y}) rot=${a.rotationDeg}°`).join("; ");
        confidence = rot.length ? "high (rotated text item)" : "high";
      }
    } else if (row.ref === 5) {
      const note = items.filter((i) => /radius/i.test(i.str) || /0\.005|0\.010/.test(i.str));
      if (note.length >= 2 || /0\.005.*0\.010|RADIUS ALL/i.test(flat)) {
        found = true;
        valueRead = note.map((n) => n.str).join(" ") || flat.match(/0\.005.*0\.010/i)?.[0] || "note";
        position = note[0] ? `@(${note[0].x},${note[0].y})` : "flat";
        confidence = note.length ? "high" : "medium";
      }
    } else if (row.ref === 4) {
      const len = items.filter((i) => /2\.280/.test(i.str));
      if (len.length) {
        found = true;
        valueRead = len[0].str;
        position = `p${len[0].page} @(${len[0].x},${len[0].y}) rot=${len[0].rotationDeg}°`;
        confidence = "high";
      }
    }

    if (!found && hits.length) {
      found = true;
      valueRead = hits.map((h) => h.str).join(" | ");
      position = hits.map((h) => `@(${h.x},${h.y}) rot=${h.rotationDeg}°`).join("; ");
      confidence = "medium (token hit, unparsed)";
    }
    if (!found && matchers.every((m) => m.re.test(flat))) {
      found = true;
      valueRead = "matched in flat join";
      position = "—";
      confidence = "low (flat only)";
    }

    return { ref: row.ref, label: row.label, found, valueRead, position, confidence };
  });
}

function scoreFromOcr(words: WordBox[], fullText: string, rows: AnswerRow[]): RowResult[] {
  const flat = `${fullText} ${words.map((w) => w.text).join(" ")}`;
  return rows.map((row) => {
    const matchers = rowMatchers(row.ref);
    const hitWords = words.filter((w) => matchers.some((m) => m.re.test(w.text)));
    let found = false;
    let valueRead = "";
    let position = "";
    let confidence = "";

    if (row.ref === 1) {
      const a = words.filter((w) => /0\.755|755/.test(w.text));
      const b = words.filter((w) => /0\.745|745/.test(w.text));
      if ((!a.length || !b.length) && /0\.755|755/.test(flat) && /0\.745|745/.test(flat)) {
        found = true;
        valueRead = `${flat.match(/0\.755|755/)?.[0]} / ${flat.match(/0\.745|745/)?.[0]}`;
        position = a[0] ? `[${a[0].x0},${a[0].y0}]` : "fullText";
        confidence = "medium (flat OCR)";
      }
      if (!found && a.length && b.length) {
        found = true;
        valueRead = `${a[0].text} / ${b[0].text}`;
        position = `[${a[0].x0},${a[0].y0}] & [${b[0].x0},${b[0].y0}]`;
        confidence = `${Math.min(a[0].confidence, b[0].confidence).toFixed(0)}%`;
      }
    } else if (row.ref === 3) {
      const a = words.filter((w) => /0\.075|075/.test(w.text));
      const b = words.filter((w) => /0\.065|065/.test(w.text));
      if (a.length && b.length) {
        found = true;
        valueRead = `${a[0].text} / ${b[0].text}`;
        position = `[${a[0].x0},${a[0].y0}] & [${b[0].x0},${b[0].y0}]`;
        confidence = `${Math.min(a[0].confidence, b[0].confidence).toFixed(0)}%`;
      }
    } else if (row.ref === 2 && /56\s*°?\s*40|56.{0,4}40/i.test(flat)) {
      found = true;
      valueRead = flat.match(/56\s*°?\s*\d+['′"]?/i)?.[0] || hitWords.map((w) => w.text).join(" ");
      position = hitWords[0] ? `[${hitWords[0].x0},${hitWords[0].y0}]` : "flat";
      confidence = hitWords[0] ? `${hitWords[0].confidence.toFixed(0)}%` : "low";
    } else if (row.ref === 4 && /2\.280/.test(flat)) {
      found = true;
      const w = hitWords.find((x) => /2\.280/.test(x.text)) || words.find((x) => /2\.280/.test(x.text));
      valueRead = w?.text || "2.280";
      position = w ? `[${w.x0},${w.y0}-${w.x1},${w.y1}]` : "flat";
      confidence = w ? `${w.confidence.toFixed(0)}%` : "medium";
    } else if (row.ref === 5 && (/0\.005.*0\.010|RADIUS/i.test(flat) || hitWords.length >= 2)) {
      found = true;
      valueRead = flat.match(/0\.005\s*\/?\s*0\.010/)?.[0] || hitWords.map((w) => w.text).join(" ");
      const w = hitWords[0] || words.find((x) => /0\.005/.test(x.text));
      position = w ? `[${w.x0},${w.y0}-${w.x1},${w.y1}]` : "phrase";
      confidence = w ? `${w.confidence.toFixed(0)}%` : "medium";
    } else if (hitWords.length) {
      found = true;
      valueRead = hitWords.map((w) => w.text).join(" | ");
      position = `[${hitWords[0].x0},${hitWords[0].y0}-${hitWords[0].x1},${hitWords[0].y1}]`;
      confidence = `${hitWords[0].confidence.toFixed(0)}%`;
    } else if (matchers.some((m) => m.re.test(flat))) {
      found = true;
      valueRead = "flat OCR phrase";
      position = "—";
      confidence = "low";
    }

    return { ref: row.ref, label: row.label, found, valueRead, position, confidence };
  });
}

function printRowResults(approach: string, rows: RowResult[]) {
  const n = rows.filter((r) => r.found).length;
  console.log(`\n[${approach}] ${n}/${rows.length} rows`);
  console.log("| ref | label | found | value | position | conf |");
  for (const r of rows) {
    const v = (r.valueRead || "—").slice(0, 40);
    const p = (r.position || "—").slice(0, 36);
    console.log(`| ${r.ref} | ${r.label.slice(0, 22)} | ${r.found ? "Y" : "N"} | ${v} | ${p} | ${r.confidence} |`);
  }
}

async function approachTextLayer(pdfPath: string, rows: AnswerRow[]): Promise<RowResult[]> {
  const { items } = await extractTextItems(pdfPath);
  const tol = extractToleranceSnippets(items, items.map((i) => i.str).join(" "));
  console.log("  Tolerance snippets:", tol.length ? tol.join(" || ") : "—");
  const stacked = pairStackedLimits(items, /0\.755/, /0\.745/);
  console.log("  Stack pairs 0.755/0.745:", stacked.length);
  const rot90 = items.filter((i) => Math.abs(i.rotationDeg) > 75 && Math.abs(i.rotationDeg) < 105);
  console.log("  Items ~90° rotation:", rot90.slice(0, 8).map((i) => `"${i.str}" rot=${i.rotationDeg}`).join("; ") || "—");
  return scoreFromTextItems(items, rows);
}

async function approachOcrWhole(pngPath: string, rows: AnswerRow[]): Promise<RowResult[]> {
  const ocr = await ocrFile(pngPath);
  console.log(`  OCR words: ${ocr.words.length}, text chars: ${ocr.fullText.length}, avg conf ${ocr.avgConf.toFixed(0)}%`);
  return scoreFromOcr(ocr.words, ocr.fullText, rows);
}

async function approachOcrTiles(pngPath: string, rows: AnswerRow[], grid = 3): Promise<RowResult[]> {
  const meta = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", pngPath], { encoding: "utf8" });
  const W = Number(meta.match(/pixelWidth: (\d+)/)?.[1] || 1600);
  const H = Number(meta.match(/pixelHeight: (\d+)/)?.[1] || 1200);
  const tw = Math.floor(W / grid);
  const th = Math.floor(H / grid);
  const mergedWords: WordBox[] = [];
  let mergedText = "";
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dim-tiles-"));
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      const tilePath = path.join(tmpDir, `t_${gx}_${gy}.png`);
      sipsCropRotate(pngPath, tilePath, { x: gx * tw, y: gy * th, w: tw, h: th }, 0, 1);
      const o = await ocrFile(tilePath);
      for (const w of o.words) {
        mergedWords.push({
          ...w,
          x0: w.x0 + gx * tw,
          y0: w.y0 + gy * th,
          x1: w.x1 + gx * tw,
          y1: w.y1 + gy * th,
        });
      }
      mergedText += " " + o.fullText;
    }
  }
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
  return scoreFromOcr(mergedWords, mergedText, rows);
}

async function approachOcrRegionRotations(
  pngPath: string,
  seedWords: WordBox[],
  rows: AnswerRow[]
): Promise<RowResult[]> {
  const dimWords = seedWords.filter((w) => /[0-9°]/.test(w.text) && w.confidence > 25).slice(0, 40);
  const mergedWords: WordBox[] = [...seedWords];
  let mergedText = "";
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dim-reg-"));
  for (const w of dimWords) {
    const pad = 30;
    const box = {
      x: Math.max(0, w.x0 - pad),
      y: Math.max(0, w.y0 - pad),
      w: w.x1 - w.x0 + pad * 2,
      h: w.y1 - w.y0 + pad * 2,
    };
    for (const rot of [0, 90, 270]) {
      const cropPath = path.join(tmpDir, `r_${w.x0}_${rot}.png`);
      try {
        sipsCropRotate(pngPath, cropPath, box, rot, 3);
        const o = await ocrFile(cropPath);
        mergedText += " " + o.fullText;
        mergedWords.push(...o.words);
      } catch {
        /* skip bad crop */
      }
    }
  }
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
  return scoreFromOcr(mergedWords, mergedText, rows);
}

async function approachClickOcr(
  pngPath: string,
  boxes: CropBox[],
  rows: AnswerRow[]
): Promise<RowResult[]> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dim-click-"));
  const results: RowResult[] = rows.map((row) => ({
    ref: row.ref,
    label: row.label,
    found: false,
    valueRead: "",
    position: "",
    confidence: "",
  }));

  for (const box of boxes) {
    let bestText = "";
    let bestConf = 0;
    for (const rot of [0, 90, 270]) {
      const cropPath = path.join(tmpDir, `${box.name}_r${rot}.png`);
      try {
        sipsCropRotate(pngPath, cropPath, box, rot, 3);
        const o = await ocrFile(cropPath);
        if (o.avgConf > bestConf && o.fullText.trim()) {
          bestConf = o.avgConf;
          bestText = o.fullText.replace(/\s+/g, " ").trim();
        }
      } catch (e: any) {
        console.log(`  crop fail ${box.name} rot${rot}: ${e?.message?.slice(0, 60)}`);
      }
    }
    const ref =
      box.name.includes("diam") ? 1 : box.name.includes("angle") ? 2 : box.name.includes("small") ? 3 : box.name.includes("2280") ? 4 : 5;
    const r = results.find((x) => x.ref === ref)!;
    console.log(`  click box ${box.name} [${box.x},${box.y},${box.w},${box.h}]: "${bestText.slice(0, 80)}" avg~${bestConf.toFixed(0)}%`);
    const scored = scoreFromOcr([], bestText, [rows.find((x) => x.ref === ref)!]);
    if (scored[0].found || bestText.length > 2) {
      r.found = scored[0].found || rowMatchers(ref).some((m) => m.re.test(bestText));
      r.valueRead = bestText.slice(0, 120);
      r.position = `box [${box.x},${box.y},${box.w},${box.h}] ${box.note || ""}`;
      r.confidence = `${bestConf.toFixed(0)}% click-ocr`;
    }
  }
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
  return results;
}

async function runFileSuite(
  label: string,
  pdfPath: string,
  rows: AnswerRow[],
  options: { clickOcr?: boolean; clickRef?: { w: number; h: number }; clickBoxes?: CropBox[] }
) {
  console.log("\n" + "#".repeat(72));
  console.log(`FILE: ${label}`);
  console.log(`PATH: ${pdfPath}`);
  console.log("#".repeat(72));

  const { items, pages } = await extractTextItems(pdfPath);
  const perPage: Record<number, number> = {};
  for (const it of items) perPage[it.page] = (perPage[it.page] || 0) + 1;
  console.log(`Text items: ${items.length} across ${pages} page(s)`, perPage);

  const summary: Array<{ approach: string; score: string; rows: RowResult[] }> = [];

  if (items.length > 0) {
    const textRows = await approachTextLayer(pdfPath, rows);
    summary.push({ approach: "A) pdfjs text + stack/rotate rules", score: `${textRows.filter((r) => r.found).length}/5`, rows: textRows });
    printRowResults("A) pdfjs text", textRows);
  } else {
    console.log("\nA) pdfjs text — skipped (0 items)");
  }

  for (const dpi of [300, 400]) {
    const raster = await rasterizePdf(pdfPath, dpi, 1);
    console.log(`\nRaster ${dpi}DPI: ${raster.width}x${raster.height} px → ${raster.pngPath}`);

    const whole = await approachOcrWhole(raster.pngPath, rows);
    summary.push({ approach: `B) whole-page OCR @${dpi}`, score: `${whole.filter((r) => r.found).length}/5`, rows: whole });
    printRowResults(`B) whole-page OCR @${dpi}`, whole);

    const seed = await ocrFile(raster.pngPath);
    const tiles = await approachOcrTiles(raster.pngPath, rows, 4);
    summary.push({ approach: `C) 4×4 tile OCR @${dpi}`, score: `${tiles.filter((r) => r.found).length}/5`, rows: tiles });
    printRowResults(`C) tile OCR @${dpi}`, tiles);

    const reg = await approachOcrRegionRotations(raster.pngPath, seed.words, rows);
    summary.push({
      approach: `D) seed-region + rot 0/90/270 upscale×3 @${dpi}`,
      score: `${reg.filter((r) => r.found).length}/5`,
      rows: reg,
    });
    printRowResults(`D) region+rotate @${dpi}`, reg);

    if (options.clickOcr && options.clickRef && options.clickBoxes) {
      const scaleX = raster.width / options.clickRef.w;
      const scaleY = raster.height / options.clickRef.h;
      const scaled = options.clickBoxes.map((b) => ({
        ...b,
        x: Math.round(b.x * scaleX),
        y: Math.round(b.y * scaleY),
        w: Math.round(b.w * scaleX),
        h: Math.round(b.h * scaleY),
      }));
      console.log("\nE) click-to-OCR boxes (scaled to this raster):");
      const click = await approachClickOcr(raster.pngPath, scaled, rows);
      summary.push({ approach: `E) click-to-OCR @${dpi}`, score: `${click.filter((r) => r.found).length}/5`, rows: click });
      printRowResults(`E) click-to-OCR @${dpi}`, click);
    }

    try {
      fs.rmSync(path.dirname(raster.pngPath), { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }

  console.log("\n--- SUMMARY " + label + " ---");
  console.log("| approach | score |");
  for (const s of summary) console.log(`| ${s.approach} | ${s.score} |`);

  const best = summary.sort((a, b) => parseInt(b.score, 10) - parseInt(a.score, 10))[0];
  console.log(`Best for ${label}: ${best?.approach} (${best?.score})`);
  return summary;
}

async function runSuite(vector: string, scan: string, knl: string, answerKeyPath: string) {
  const rows = loadAnswerKey(answerKeyPath);
  console.log("Answer key rows:", rows.length);

  await runFileSuite("TEST-TUBE-001_vector", vector, rows, { clickOcr: false });
  await runFileSuite("TEST-TUBE-001_scan", scan, rows, { clickOcr: false });
  await runFileSuite("KNL0036 rfq (client scan)", knl, rows, {
    clickOcr: true,
    clickRef: CLICK_REF_KNL,
    clickBoxes: CLICK_BOXES_KNL,
  });

  console.log(`
================================================================================
PHASE 1 RECOMMENDATION (spike-derived)
================================================================================
1. Gate on pdfjs item count > 0 → run approach A (stack pairing, rotation, title tolerances).
2. Else whole-page OCR @300–400 to pre-fill easy rows (length, notes, some diameters).
3. Always show editable grid + confidence; machinist corrects before PDF.
4. click-to-OCR (crop + 4× upscale + rotations) for missed/vertical/scan rows on KNL-class scans.
5. Optional: tile/region OCR boosts scan PDFs without replacing click-to-OCR for hard callouts.

DECISIONS TO CONFIRM
- Reference raster for click boxes: pdfjs page-1 @400dpi (e.g. TEST-TUBE 6616×4678, KNL 4679×3308)?
- Default OCR DPI for server: 300 vs 400 (CPU/time)?
- Require CAD vector PDF from customer when possible (approach A)?
- click-to-OCR on by default in UI for any row with confidence < threshold?
- Store boxes in PDF user space vs screenshot pixels (scale factor per job)?
================================================================================
`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === "--suite" && args.length >= 5) {
    await runSuite(args[1], args[2], args[3], args[4]);
    return;
  }
  console.error("Usage: npx ts-node --transpile-only scripts/dimensional-spike.ts --suite \\");
  console.error("  <vector.pdf> <scan.pdf> <knl.pdf> <answer_key.json>");
  process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
