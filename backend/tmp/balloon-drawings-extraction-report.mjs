/**
 * One-off QA report — does not modify app code.
 * Usage: node tmp/balloon-drawings-extraction-report.mjs [pdfPath]
 */
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
require("ts-node/register/transpile-only");

const PDF = process.argv[2] || "/Users/prom2/Downloads/balloon_drawings_all_6.pdf";
const { extractTextItems } = require("../src/shared/pdf/extractTextItems");
const { rasterizePdfPage } = require("../src/shared/pdf/rasterizePdfPage");
const { ocrPageFile } = require("../src/shared/pdf");
const {
  extractProposalsFromTextItems,
  extractEasyProposalsFromOcr,
} = require("../src/services/dimensionalInspection/dimensionalExtractionEngine");

const TABLE_X_MIN = 540;
const TABLE_Y_MIN = 330;
const DRAWING_X_MAX = 535;

const PAGE_META = [
  { page: 1, drawing: "BD-001 Flange Plate", mode: "Mode A - normal dimensions + numbered balloons" },
  { page: 2, drawing: "BD-002 Stepped Shaft", mode: "Mode B - measurement inside balloon" },
  { page: 3, drawing: "BD-003 L-Bracket", mode: "Mixed" },
  { page: 4, drawing: "BD-004 Bushing", mode: "Mode A" },
  { page: 5, drawing: "BD-005 Mounting Plate", mode: "Mode B" },
  { page: 6, drawing: "BD-006 Housing Block", mode: "Mixed" },
];

function normNum(s) {
  if (s == null) return null;
  const n = Number(String(s).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function normDim(s) {
  return String(s || "")
    .replace(/\s+/g, " ")
    .replace(/Ø/g, "Ø")
    .trim()
    .toLowerCase();
}

function parseTableRows(items, page) {
  const rowYs = [443, 427, 411, 395, 379, 363];
  const rows = [];
  for (const y of rowYs) {
    const band = items.filter(
      (i) => i.page === page && Math.abs(i.y - y) <= 2 && i.x >= 560 && i.x <= 810
    );
    const byX = (lo, hi) =>
      band.find((i) => i.x >= lo && i.x < hi)?.str?.trim() ?? "";
    const refStr = byX(558, 572);
    const ref = Number(refStr);
    if (!ref) continue;
    const nominal = byX(628, 660);
    const tol = byX(660, 705);
    const min = byX(705, 735);
    const max = byX(735, 765);
    const style = byX(765, 795);
    const characteristic = byX(570, 628);
    const dimensionText = [nominal, tol].filter(Boolean).join(" ").trim();
    rows.push({ ref, characteristic, dimensionText, nominal, tol, min, max, style });
  }
  return rows;
}

function maskTableItems(items, page) {
  return items.filter((i) => {
    if (i.page !== page) return false;
    if (i.x >= TABLE_X_MIN && i.y >= TABLE_Y_MIN) return false;
    if (/^INSPECTION REPORT|^Characteristic$|^Nominal$|^Min = Nom/i.test(i.str)) return false;
    return true;
  });
}

function findBalloonMarkers(items, page) {
  return items
    .filter(
      (i) =>
        i.page === page &&
        i.x < DRAWING_X_MAX &&
        /^[1-9]$/.test(i.str.trim()) &&
        !items.some(
          (o) =>
            o !== i &&
            o.page === page &&
            Math.abs(o.y - i.y) <= 3 &&
            Math.abs(o.x - i.x) <= 40 &&
            /[\d.±Ø]/.test(o.str) &&
            o.x > i.x
        )
    )
    .map((i) => ({ ref: Number(i.str), x: i.x, y: i.y }));
}

function drawingDimensionStrings(items, page) {
  return items
    .filter(
      (i) =>
        i.page === page &&
        i.x < DRAWING_X_MAX &&
        (/\d/.test(i.str) || /Ø|±|°/.test(i.str)) &&
        !/^[1-9]$/.test(i.str.trim()) &&
        !/SECTION|Drawing|Mode|Units|Scale|Rev/i.test(i.str)
    )
    .map((i) => i.str.trim());
}

function proposalMatchesRow(prop, row) {
  const pDim = normDim(prop.dimensionText);
  const rDim = normDim(row.dimensionText);
  const pMin = normNum(prop.minValue);
  const pMax = normNum(prop.maxValue);
  const rMin = normNum(row.min);
  const rMax = normNum(row.max);

  let dimOk =
    pDim.includes(rDim) ||
    rDim.includes(pDim) ||
    normDim(row.nominal).length > 0 && pDim.includes(normDim(row.nominal).replace(/ø/g, "Ø"));

  const minOk = pMin != null && rMin != null ? Math.abs(pMin - rMin) < 0.02 : pMin == null && rMin == null;
  const maxOk = pMax != null && rMax != null ? Math.abs(pMax - rMax) < 0.02 : pMax == null && rMax == null;

  if (!dimOk) {
    for (const part of [row.nominal, row.tol, row.dimensionText]) {
      if (part && pDim.includes(normDim(part))) dimOk = true;
    }
  }

  return { dimOk, minOk, maxOk, full: dimOk && minOk && maxOk };
}

function matchProposalsToTable(proposals, tableRows) {
  const matched = [];
  const used = new Set();
  for (const row of tableRows) {
    let best = null;
    let bestScore = 0;
    for (let i = 0; i < proposals.length; i++) {
      if (used.has(i)) continue;
      const m = proposalMatchesRow(proposals[i], row);
      const score = (m.dimOk ? 2 : 0) + (m.minOk ? 1 : 0) + (m.maxOk ? 1 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = { idx: i, ...m, proposal: proposals[i] };
      }
    }
    if (best && bestScore >= 2) {
      used.add(best.idx);
      matched.push({ row, ...best, status: best.full ? "match" : "partial" });
    } else {
      matched.push({ row, status: "missing", proposal: null });
    }
  }
  const extras = proposals.filter((_, i) => !used.has(i));
  return { matched, extras };
}

function isLikelyBalloonDigitFalsePositive(prop, markers) {
  const n = normNum(prop.dimensionText);
  if (n == null || n < 1 || n > 20) return false;
  if (prop.minValue != null || prop.maxValue != null) return false;
  if (!/^\d+\.?\d*$/.test(String(prop.dimensionText).trim())) return false;
  return markers.some((m) => m.ref === Math.round(n));
}

async function runPage(textResult, page, mode) {
  const allItems = textResult.items;
  const pageItems = allItems.filter((i) => i.page === page);
  const tableRows = parseTableRows(pageItems, page);
  const markers = findBalloonMarkers(pageItems, page);
  const drawingDims = drawingDimensionStrings(pageItems, page);

  const maskedItems = maskTableItems(allItems, page);
  const maskedPageCount = maskedItems.filter((i) => i.page === page).length;

  const textMasked = extractProposalsFromTextItems(maskedItems, page);
  const textFull = extractProposalsFromTextItems(allItems, page);

  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "balloon-scan-"));
  let ocrMasked = { proposals: [] };
  let ocrFull = { proposals: [] };
  let ocrWords = 0;
  try {
    const raster = await rasterizePdfPage(PDF, { page, dpi: 300, cacheDir, useCache: false });
    const scale = raster.scale;
    const tablePx = {
      x0: TABLE_X_MIN * scale,
      y0: (792 - TABLE_Y_MIN) * scale,
    };
    const ocr = await ocrPageFile(raster.pngPath);
    ocrWords = ocr.words.length;
    const ocrDrawingWords = ocr.words.filter((w) => {
      const ux = w.x0 / scale;
      const uy = (raster.height / scale) - w.y0 / scale;
      return ux < TABLE_X_MIN && uy < TABLE_Y_MIN;
    });
    ocrMasked = extractEasyProposalsFromOcr(ocrDrawingWords, ocr.fullText, page, 300);
    ocrFull = extractEasyProposalsFromOcr(ocr.words, ocr.fullText, page, 300);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }

  const balloonRefsInTable = new Set(tableRows.map((r) => r.ref));
  const markersOnDrawing = markers.filter((m) => balloonRefsInTable.has(m.ref));
  const missingMarkers = [...balloonRefsInTable].filter(
    (r) => !markers.some((m) => m.ref === r)
  );

  return {
    meta: PAGE_META[page - 1],
    tableRows,
    markers,
    markersOnDrawing,
    missingMarkers,
    drawingDims,
    maskedPageItems: maskedPageCount,
    text_layer: {
      masked: matchProposalsToTable(textMasked.proposals, tableRows),
      unmaskedExtraCount: textFull.proposals.length - textMasked.proposals.length,
      proposalsMasked: textMasked.proposals,
      falsePosBalloonDigits: textMasked.proposals.filter((p) =>
        isLikelyBalloonDigitFalsePositive(p, markers)
      ),
    },
    ocr_scan: {
      masked: matchProposalsToTable(ocrMasked.proposals, tableRows),
      proposalsMasked: ocrMasked.proposals,
      ocrWordCount: ocrWords,
      unmaskedProposalCount: ocrFull.proposals.length,
      maskedProposalCount: ocrMasked.proposals.length,
      falsePosBalloonDigits: ocrMasked.proposals.filter((p) =>
        isLikelyBalloonDigitFalsePositive(p, markers)
      ),
    },
    headerStyles: tableRows.map((r) => ({ ref: r.ref, style: r.style })),
    mode,
  };
}

function printReport(results) {
  console.log(`\n${"=".repeat(72)}`);
  console.log(`Balloon drawings extraction QA report`);
  console.log(`PDF: ${PDF}`);
  console.log(`Table mask: exclude x >= ${TABLE_X_MIN}, y >= ${TABLE_Y_MIN} (user-space)`);
  console.log(`${"=".repeat(72)}\n`);

  for (const r of results) {
    const { meta, tableRows } = r;
    console.log(`\n### Page ${meta.page} — ${meta.drawing}`);
    console.log(`Header: ${meta.mode}`);
    console.log(`Balloon styles in table (Style column): ${r.headerStyles.map((s) => `#${s.ref}=${s.style}`).join(", ")}`);

    console.log(`\nGround truth (inspection table), ${tableRows.length} rows:`);
    for (const row of tableRows) {
      console.log(
        `  #${row.ref} | ${row.dimensionText} | min ${row.min} | max ${row.max} | (${row.characteristic})`
      );
    }

    console.log(`\nDrawing-side balloon markers (lonely digits, x<${DRAWING_X_MAX}): found ${r.markers.length} [${r.markers.map((m) => m.ref).sort((a,b)=>a-b).join(", ")}]`);
    if (r.missingMarkers.length) {
      console.log(`  Missing marker text for table balloon #: ${r.missingMarkers.join(", ")}`);
    }
    console.log(`Drawing dimension strings (text layer, masked area excluded in list): ${r.drawingDims.join(" | ")}`);

    const tm = r.text_layer.masked;
    console.log(`\n--- TEXT LAYER (table masked, ${r.maskedPageItems} items kept on page) ---`);
    console.log(`Proposals: ${r.text_layer.proposalsMasked.length} (unmasked run picked up ${r.text_layer.unmaskedExtraCount} extra vs masked)`);
    for (const m of tm.matched) {
      if (m.status === "match") {
        console.log(`  MATCH #${m.row.ref}: ${m.proposal.dimensionText} min=${m.proposal.minValue} max=${m.proposal.maxValue}`);
      } else if (m.status === "partial") {
        console.log(
          `  PARTIAL #${m.row.ref}: table [${m.row.dimensionText} | ${m.row.min}-${m.row.max}] vs extracted [${m.proposal.dimensionText} | ${m.proposal.minValue}-${m.proposal.maxValue}] (dim=${m.dimOk} min=${m.minOk} max=${m.maxOk})`
        );
      } else {
        console.log(`  MISSING #${m.row.ref}: table [${m.row.dimensionText} | ${m.row.min}-${m.row.max}] — no proposal matched`);
      }
    }
    if (tm.extras.length) {
      console.log(`  EXTRA proposals (no table row): ${tm.extras.map((p) => `${p.dimensionText} (${p.source})`).join("; ")}`);
    }
    if (r.text_layer.falsePosBalloonDigits.length) {
      console.log(
        `  Circled/balloon digits possibly read as dimensions: ${r.text_layer.falsePosBalloonDigits.map((p) => p.dimensionText).join(", ")}`
      );
    } else {
      console.log(`  Circled/balloon digits read as dimensions: none obvious`);
    }
    console.log(`  Balloon numbers assigned by extractor: no (engine does not emit ref/balloon #)`);

    const om = r.ocr_scan.masked;
    console.log(`\n--- SCAN-LIKE (300 DPI OCR, drawing region words only) ---`);
    console.log(`OCR words on page: ${r.ocr_scan.ocrWordCount}; proposals: ${r.ocr_scan.maskedProposalCount} (unmasked whole-page: ${r.ocr_scan.unmaskedProposalCount})`);
    for (const m of om.matched) {
      if (m.status === "match") {
        console.log(`  MATCH #${m.row.ref}: ${m.proposal.dimensionText} min=${m.proposal.minValue} max=${m.proposal.maxValue}`);
      } else if (m.status === "partial") {
        console.log(
          `  PARTIAL #${m.row.ref}: table vs [${m.proposal.dimensionText} | ${m.proposal.minValue}-${m.proposal.maxValue}]`
        );
      } else {
        console.log(`  MISSING #${m.row.ref}: table [${m.row.dimensionText} | ${m.row.min}-${m.row.max}]`);
      }
    }
    if (om.extras.length) {
      console.log(`  EXTRA: ${om.extras.map((p) => p.dimensionText).join("; ")}`);
    }
    if (r.ocr_scan.falsePosBalloonDigits.length) {
      console.log(`  Balloon digits as OCR dimensions: ${r.ocr_scan.falsePosBalloonDigits.map((p) => p.dimensionText).join(", ")}`);
    }
  }
}

const textResult = await extractTextItems(PDF);
const results = [];
for (let p = 1; p <= textResult.pages; p++) {
  results.push(await runPage(textResult, p, PAGE_META[p - 1].mode));
}
printReport(results);
