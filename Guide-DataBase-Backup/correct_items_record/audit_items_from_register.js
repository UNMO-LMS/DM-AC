/**
 * Read-only: compare live/staging DB to SI_Invoice_Register_clean.csv expectations.
 * Exit 0 = all checks pass; exit 1 = mismatches (see AUDIT_REPORT.md).
 *
 *   DB_NAME=ampracore_staging DB_USER=root DB_PASS= node audit_items_from_register.js
 */
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const { loadLiveEnv, dbConfigFromEnv } = require("../lib/load-live-env.js");

const DIR = __dirname;
loadLiveEnv(DIR);

const CSV = process.env.INVOICE_REGISTER_CSV || "/Users/prom2/Downloads/SI_Invoice_Register_clean.csv";
const OUT = path.join(DIR, "AUDIT_REPORT.md");

const db = dbConfigFromEnv();

// --- shared parsing (keep in sync with apply_items_from_register.js) ---
function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQ = false;
  for (const c of line) {
    if (c === '"') {
      inQ = !inQ;
      continue;
    }
    if (c === "," && !inQ) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += c;
  }
  out.push(cur);
  return out;
}

function normSoKey(s) {
  const t = String(s || "").trim();
  if (!t || t === "-" || /^n\/?a$/i.test(t) || /^wait$/i.test(t) || !/^\d+$/.test(t)) return null;
  return `SO-${t}`;
}

function digitsOnly(s) {
  return String(s || "").replace(/\D/g, "");
}

function digitKey(s) {
  const d = digitsOnly(s);
  if (!d) return "";
  return d.replace(/^0+/, "") || "0";
}

function parseMoney(v) {
  const t = String(v ?? "").trim().replace(/[£$,]/g, "");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

function parseQty(v) {
  const t = String(v ?? "").trim();
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n);
}

function parseShipDate(v) {
  const t = String(v ?? "").trim();
  if (!t || /^n\/?a$/i.test(t)) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function isServicePart(part) {
  const p = String(part || "").trim().toUpperCase();
  return !p || /^SERVICE(-\d+)?$/i.test(p);
}

function normalizePartNumber(raw) {
  let t = String(raw || "").trim();
  if (!t) return "";
  t = t.replace(/\s+rev\.?\s+[A-Za-z0-9-]+$/i, "").trim();
  return t;
}

function catalogDisplayName(itemIdOrPart) {
  let id = normalizePartNumber(itemIdOrPart);
  if (!id) return "Item";
  id = id.replace(/\s+REV\s+[A-Za-z0-9-]+$/i, "").trim();
  return id || "Item";
}

function revisionFromRow(row) {
  const itemRev = String(row.itemRev || "").trim();
  const drawRev = String(row.drawingRev || "").trim();
  if (itemRev && itemRev !== "-") return itemRev;
  if (drawRev && drawRev !== "-") return drawRev;
  return null;
}

function loadRegisterRows() {
  const text = fs.readFileSync(CSV, "utf8");
  const lines = text.split(/\r?\n/).filter(Boolean);
  const h = parseCsvLine(lines[0]);
  const col = (name) => {
    const i = h.indexOf(name);
    if (i === -1) throw new Error(`CSV missing column: ${name}`);
    return i;
  };
  const iExcel = col("excel_row");
  const iSo = col("SO No.");
  const iPart = col("Part Number");
  const iDesc = col("Part Description");
  const iItemRev = col("Item Rev");
  const iDrawRev = col("Drawing Rev");
  const iQty = col("Quantity");
  const iUnit = col("Unit Price");
  const iSub = col("Line Subtotal (excl VAT)");
  const iShip = col("Shipped");

  const rows = [];
  const skipped = [];
  for (const line of lines.slice(1)) {
    const r = parseCsvLine(line);
    const soKey = normSoKey(r[iSo]);
    if (!soKey) continue;
    const part = String(r[iPart] ?? "").trim();
    const desc = String(r[iDesc] ?? "").trim();
    const qty = parseQty(r[iQty]);
    const unit = parseMoney(r[iUnit]);
    let sub = parseMoney(r[iSub]);
    if (qty == null || unit == null) {
      skipped.push({ excelRow: r[iExcel], soKey, part, desc, reason: "missing qty or unit price" });
      continue;
    }
    if (sub == null) sub = Math.round(qty * unit * 100) / 100;
    rows.push({
      excelRow: Number(r[iExcel]) || 0,
      soKey,
      part,
      desc: desc || part || "Line item",
      itemRev: String(r[iItemRev] ?? "").trim(),
      drawingRev: String(r[iDrawRev] ?? "").trim(),
      qty,
      unit,
      sub,
      shipped: parseShipDate(r[iShip]),
      isService: isServicePart(part),
      revision: revisionFromRow({
        itemRev: String(r[iItemRev] ?? "").trim(),
        drawingRev: String(r[iDrawRev] ?? "").trim(),
      }),
    });
  }
  const bySo = new Map();
  for (const row of rows) {
    if (!bySo.has(row.soKey)) bySo.set(row.soKey, []);
    bySo.get(row.soKey).push(row);
  }
  for (const [, list] of bySo) list.sort((a, b) => a.excelRow - b.excelRow);
  return { rows, bySo, skipped };
}

function buildItemIndex(items) {
  const byId = new Map();
  const byDigits = new Map();
  for (const it of items) {
    byId.set(String(it.itemId).trim().toUpperCase(), it);
    const dk = digitKey(it.itemId);
    if (dk) {
      if (!byDigits.has(dk)) byDigits.set(dk, []);
      byDigits.get(dk).push(it);
    }
  }
  return { byId, byDigits };
}

function catalogItemRank(it) {
  const id = String(it.itemId || "");
  let score = 0;
  if (/\bREV\b/i.test(id)) score -= 20;
  if (/[—–]/.test(id)) score -= 15;
  if (id.length <= 32) score += 2;
  return score;
}

function pickBestCatalogMatch(list, partRaw) {
  if (!list?.length) return null;
  const part = normalizePartNumber(partRaw);
  const bareNumeric = /^\d+$/.test(part);
  function score(it) {
    let s = catalogItemRank(it);
    const id = String(it.itemId || "").toUpperCase();
    if (bareNumeric) {
      if (id === part.toUpperCase()) s += 40;
      if (id === `ACC-${part}`) s += 35;
      if (id === `WEA-${part}`) s += 8;
    } else if (/^WEA-\d+$/i.test(id)) s += 10;
    return s;
  }
  return [...list].sort((a, b) => score(b) - score(a))[0];
}

function findCatalogItem(index, partRaw) {
  const part = normalizePartNumber(partRaw);
  if (!part || isServicePart(part)) return null;
  const hits = [];
  const upper = part.toUpperCase();
  if (index.byId.has(upper)) hits.push(index.byId.get(upper));
  for (const c of [upper, `WEA-${part}`, `WEA-0${part}`]) {
    if (index.byId.has(c.toUpperCase())) hits.push(index.byId.get(c.toUpperCase()));
  }
  const dk = digitKey(part);
  if (dk && index.byDigits.has(dk)) hits.push(...index.byDigits.get(dk));
  const uniq = [];
  const seen = new Set();
  for (const h of hits) {
    if (!h || seen.has(h.id)) continue;
    seen.add(h.id);
    uniq.push(h);
  }
  return pickBestCatalogMatch(uniq, partRaw);
}

function soLineFields(csv, cat) {
  if (csv.isService) {
    return { item_title: csv.desc, item_subtitle: csv.part || "SERVICE" };
  }
  const codeFromSheet = catalogDisplayName(csv.part);
  const code =
    codeFromSheet || (cat ? catalogDisplayName(cat.itemId) : "") || csv.desc;
  return { item_title: code, item_subtitle: csv.desc };
}

function moneyEq(a, b) {
  return Math.abs(Number(a) - Number(b)) < 0.02;
}

function normalizeDate(v) {
  if (v == null || v === "") return null;
  if (v instanceof Date) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, "0");
    const d = String(v.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  return s.slice(0, 10);
}

function dateEq(a, b) {
  return normalizeDate(a) === normalizeDate(b);
}

function textEq(a, b) {
  return String(a || "").trim().replace(/\s+/g, " ") === String(b || "").trim().replace(/\s+/g, " ");
}

(async () => {
  console.log(`Audit DB: ${db.database} @ ${db.host}`);
  console.log(`CSV: ${CSV}`);

  const { rows, bySo, skipped } = loadRegisterRows();
  const conn = await mysql.createConnection(db);

  const [items] = await conn.execute(
    "SELECT id, itemId, itemName, itemSubtitle, revision FROM items"
  );
  const itemIndex = buildItemIndex(items);
  const itemById = new Map(items.map((i) => [i.id, i]));

  const [sos] = await conn.execute("SELECT id, sales_order_number, status FROM sales_orders");
  const soByNum = new Map(sos.map((s) => [String(s.sales_order_number).toUpperCase(), s]));

  const lineMismatches = [];
  const lineCountMismatches = [];
  const catalogMismatches = [];
  const statusMismatches = [];
  const orphanLines = [];
  const missingSo = [];
  const revInName = [];

  for (const it of items) {
    if (/\sREV\s/i.test(String(it.itemName)) && String(it.itemName) !== String(it.itemId)) {
      revInName.push({ id: it.id, itemId: it.itemId, itemName: it.itemName });
    }
  }

  const partsInCsv = new Map();
  for (const row of rows) {
    if (row.isService) continue;
    const hit = findCatalogItem(itemIndex, row.part);
    const key = hit ? `id:${hit.id}` : `part:${normalizePartNumber(row.part)}`;
    const prev = partsInCsv.get(key);
    const rev = row.revision || prev?.expectedRev || null;
    partsInCsv.set(key, {
      hit,
      part: row.part,
      desc: row.desc,
      expectedRev: rev,
      expectedName: hit ? catalogDisplayName(hit.itemId) : catalogDisplayName(row.part),
    });
  }

  for (const [, exp] of partsInCsv) {
    if (!exp.hit) continue;
    const it = itemById.get(exp.hit.id);
    const wantName = exp.expectedName;
    const issues = [];
    if (String(it.itemName).trim() !== wantName) {
      issues.push(`itemName "${it.itemName}" expected "${wantName}"`);
    }
    if (/\sREV\s/i.test(String(it.itemName))) {
      issues.push("itemName contains REV");
    }
    const wantRev = exp.expectedRev;
    const gotRev = it.revision == null ? null : String(it.revision).trim();
    if (wantRev && gotRev !== wantRev) {
      issues.push(`revision "${gotRev}" expected "${wantRev}"`);
    }
    if (!String(it.itemSubtitle || "").trim() && exp.desc) {
      issues.push("itemSubtitle empty");
    }
    if (issues.length) catalogMismatches.push({ itemId: it.itemId, id: it.id, issues });
  }

  for (const [soKey, csvLines] of bySo) {
    const so = soByNum.get(soKey.toUpperCase());
    if (!so) {
      missingSo.push(soKey);
      continue;
    }
    if (String(so.status).toLowerCase() !== "pending") {
      statusMismatches.push({ soKey, id: so.id, status: so.status });
    }

    const [existing] = await conn.execute(
      `SELECT id, item_title, item_subtitle, quantity, price, total, ship_by_date, delivery_due_date, item_id
       FROM sales_order_items WHERE sales_order_id = ? ORDER BY id ASC`,
      [so.id]
    );

    if (existing.length !== csvLines.length) {
      lineCountMismatches.push({
        soKey,
        csv: csvLines.length,
        db: existing.length,
      });
    }

    for (let i = 0; i < csvLines.length; i++) {
      const csv = csvLines[i];
      const cat = csv.isService ? null : findCatalogItem(itemIndex, csv.part);
      const want = soLineFields(csv, cat);
      const wantItemId = cat ? cat.id : null;
      const wantShip = csv.shipped;

      const line = existing[i];
      if (!line) {
        lineMismatches.push({
          soKey,
          index: i + 1,
          excelRow: csv.excelRow,
          issue: "missing line in DB",
        });
        continue;
      }

      const problems = [];
      if (!textEq(line.item_title, want.item_title)) {
        problems.push(`title "${line.item_title}" → "${want.item_title}"`);
      }
      if (!textEq(line.item_subtitle, want.item_subtitle)) {
        problems.push(`subtitle "${line.item_subtitle}" → "${want.item_subtitle}"`);
      }
      if (Number(line.quantity) !== csv.qty) problems.push(`qty ${line.quantity} → ${csv.qty}`);
      if (!moneyEq(line.price, csv.unit)) problems.push(`price ${line.price} → ${csv.unit}`);
      if (!moneyEq(line.total, csv.sub)) problems.push(`total ${line.total} → ${csv.sub}`);
      if (wantShip && !dateEq(line.ship_by_date, wantShip)) {
        problems.push(`ship_by ${line.ship_by_date} → ${wantShip}`);
      }
      const gotLink = line.item_id == null ? null : Number(line.item_id);
      const wantLink = wantItemId == null ? null : Number(wantItemId);
      if (gotLink !== wantLink) {
        problems.push(`item_id ${gotLink} → ${wantLink}`);
      }
      if (problems.length) {
        lineMismatches.push({
          soKey,
          lineId: line.id,
          excelRow: csv.excelRow,
          issue: problems.join("; "),
        });
      }
    }

    for (let j = csvLines.length; j < existing.length; j++) {
      orphanLines.push({
        soKey,
        lineId: existing[j].id,
        title: existing[j].item_title,
        qty: existing[j].quantity,
      });
    }
  }

  await conn.end();

  const pass =
    lineMismatches.length === 0 &&
    catalogMismatches.length === 0 &&
    statusMismatches.length === 0 &&
    missingSo.length === 0;
  // lineCountMismatches / orphans are warnings (extra DB lines), not blocking if first N lines match

  const md = [
    "# Items migration audit",
    "",
    `Generated: ${new Date().toISOString()}`,
    `Database: \`${db.database}\``,
    `CSV: \`${CSV}\``,
    "",
    `## Result: **${pass ? "PASS" : "FAIL"}**${lineCountMismatches.length || orphanLines.length ? " _(warnings: extra SO lines — see below)_" : ""}`,
    "",
    "| Check | Count |",
    "|-------|------:|",
    `| Register rows used | ${rows.length} |`,
    `| Register rows skipped (bad qty/price) | ${skipped.length} |`,
    `| SO line field mismatches | ${lineMismatches.length} |`,
    `| SO line count mismatches | ${lineCountMismatches.length} |`,
    `| Catalog mismatches (CSV parts) | ${catalogMismatches.length} |`,
    `| SO status not pending | ${statusMismatches.length} |`,
    `| Extra DB lines (orphans) | ${orphanLines.length} |`,
    `| CSV SO missing in DB | ${missingSo.length} |`,
    `| Catalog itemName still contains REV | ${revInName.length} |`,
    "",
    "### Skipped CSV rows (not applied by script)",
    "",
    skipped.length
      ? skipped.map((s) => `- excel ${s.excelRow} ${s.soKey}: ${s.reason} — ${s.part || s.desc}`).join("\n")
      : "_none_",
    "",
    "### Line count mismatches",
    "",
    lineCountMismatches.length
      ? lineCountMismatches.map((x) => `- ${x.soKey}: CSV ${x.csv} lines, DB ${x.db} lines`).join("\n")
      : "_none_",
    "",
    "### Line mismatches (first 50)",
    "",
    lineMismatches.length
      ? lineMismatches
          .slice(0, 50)
          .map((m) => `- ${m.soKey} line ${m.lineId || "?"} excel ${m.excelRow}: ${m.issue}`)
          .join("\n")
      : "_none_",
    "",
    "### Catalog mismatches (first 30)",
    "",
    catalogMismatches.length
      ? catalogMismatches
          .slice(0, 30)
          .map((m) => `- ${m.itemId} (id ${m.id}): ${m.issues.join("; ")}`)
          .join("\n")
      : "_none_",
    "",
    "### SO status not pending",
    "",
    statusMismatches.length
      ? statusMismatches.map((s) => `- ${s.soKey}: ${s.status}`).join("\n")
      : "_none_",
    "",
    "### Orphan lines (manual review)",
    "",
    orphanLines.length
      ? orphanLines.map((o) => `- ${o.soKey} line ${o.lineId}: ${o.title} qty ${o.qty}`).join("\n")
      : "_none_",
    "",
    "### itemName contains REV (global)",
    "",
    revInName.length
      ? revInName.slice(0, 20).map((r) => `- id ${r.id} ${r.itemId}: ${r.itemName}`).join("\n")
      : "_none_",
    "",
    pass
      ? "Ready for live after you backup and run `apply_items_from_register.js --apply`."
      : "Fix mismatches (re-run `--apply` or resolve orphans) then audit again.",
    "",
  ].join("\n");

  fs.writeFileSync(OUT, md);
  console.log(`AUDIT_REPORT.md → ${OUT}`);
  console.log(
    `PASS=${pass} lines=${lineMismatches.length} count=${lineCountMismatches.length} ` +
      `catalog=${catalogMismatches.length} orphans=${orphanLines.length} skipped_csv=${skipped.length}`
  );
  process.exit(pass ? 0 : 1);
})();
