/**
 * Sync items catalog + sales_order_items from SI_Invoice_Register_clean.csv.
 * Default: --dry-run (writes CHANGES.md only). Use --apply to commit in a transaction.
 *
 * Local staging:
 *   DB_NAME=ampracore_staging DB_USER=root DB_PASS= node apply_items_from_register.js --dry-run
 *   DB_NAME=ampracore_staging DB_USER=root DB_PASS= node apply_items_from_register.js --apply
 */
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const { loadLiveEnv, dbConfigFromEnv } = require("../lib/load-live-env.js");

const DIR = __dirname;
loadLiveEnv(DIR);

const CSV = process.env.INVOICE_REGISTER_CSV || "/Users/prom2/Downloads/SI_Invoice_Register_clean.csv";
const OUT_CHANGES = path.join(DIR, "CHANGES.md");

const APPLY = process.argv.includes("--apply");
const DRY = !APPLY;

const db = dbConfigFromEnv();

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

/** Same part number with different zero-padding (01373893 vs 1373893). */
function digitKey(s) {
  const d = digitsOnly(s);
  if (!d) return "";
  return d.replace(/^0+/, "") || "0";
}

function parseMoney(v) {
  const t = String(v ?? "")
    .trim()
    .replace(/[£$,]/g, "");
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

/** Strip trailing "Rev M" style suffixes; trim part numbers from the register. */
function normalizePartNumber(raw) {
  let t = String(raw || "").trim();
  if (!t) return "";
  t = t.replace(/\s+rev\.?\s+[A-Za-z0-9-]+$/i, "").trim();
  return t;
}

function revisionFromRow(row) {
  const itemRev = String(row.itemRev || "").trim();
  const drawRev = String(row.drawingRev || "").trim();
  if (itemRev && itemRev !== "-") return itemRev;
  if (drawRev && drawRev !== "-") return drawRev;
  return null;
}

/** Catalog / SO line title: part code only — revision lives in `items.revision`, not in names. */
function catalogDisplayName(itemIdOrPart) {
  let id = normalizePartNumber(itemIdOrPart);
  if (!id) return "Item";
  id = id.replace(/\s+REV\s+[A-Za-z0-9-]+$/i, "").trim();
  return id || "Item";
}

function soLineFields(csv, cat) {
  if (csv.isService) {
    return {
      item_title: csv.desc,
      item_subtitle: csv.part || "SERVICE",
    };
  }
  const codeFromSheet = catalogDisplayName(csv.part);
  const code =
    codeFromSheet || (cat ? catalogDisplayName(cat.itemId) : "") || csv.desc;
  return {
    item_title: code,
    item_subtitle: csv.desc,
  };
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
      console.warn(`WARN skip excel_row ${r[iExcel]}: bad qty/price`);
      continue;
    }
    if (sub == null) sub = Math.round(qty * unit * 100) / 100;
    rows.push({
      excelRow: Number(r[iExcel]) || rows.length + 2,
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
    });
  }

  const bySo = new Map();
  for (const row of rows) {
    if (!bySo.has(row.soKey)) bySo.set(row.soKey, []);
    bySo.get(row.soKey).push(row);
  }
  for (const [, list] of bySo) {
    list.sort((a, b) => a.excelRow - b.excelRow);
  }
  return { rows, bySo };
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

function findCatalogItem(index, partRaw) {
  const part = normalizePartNumber(partRaw);
  if (!part || isServicePart(part)) return null;

  const hits = [];
  const upper = part.toUpperCase();
  if (index.byId.has(upper)) hits.push(index.byId.get(upper));

  for (const c of [upper, `WEA-${part}`, `WEA-0${part}`, part.replace(/^WEA-0+/, "WEA-")]) {
    if (index.byId.has(c.toUpperCase())) hits.push(index.byId.get(c.toUpperCase()));
  }

  const dk = digitKey(part);
  if (dk && index.byDigits.has(dk)) {
    hits.push(...index.byDigits.get(dk));
  }

  const uniq = [];
  const seen = new Set();
  for (const h of hits) {
    if (!h || seen.has(h.id)) continue;
    seen.add(h.id);
    uniq.push(h);
  }
  return pickBestCatalogMatch(uniq, partRaw);
}

function catalogItemRank(it) {
  const id = String(it.itemId || "");
  let score = 0;
  if (/\bREV\b/i.test(id)) score -= 20;
  if (/[—–]/.test(id)) score -= 15;
  if (id.length <= 32) score += 2;
  return score;
}

/** Prefer ACC- over WEA- when the sheet has a bare numeric part (e.g. 2169 on Access orders). */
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
    } else if (/^WEA-\d+$/i.test(id)) {
      s += 10;
    }
    return s;
  }
  return [...list].sort((a, b) => score(b) - score(a))[0];
}

function preferredNewItemId(partRaw) {
  const part = normalizePartNumber(partRaw);
  if (!part || isServicePart(part)) return null;
  const code = catalogDisplayName(part);
  if (/^[A-Za-z]{2,}-/.test(code) || /^[A-Z]{2,}\d/.test(code)) return code;
  if (/^\d+$/.test(code)) return `WEA-${code}`;
  if (/^\d/.test(code)) return code;
  return code;
}

function timelineFromShipped(shipped) {
  if (!shipped) {
    return {
      ordered_date: null,
      production_due_date: null,
      ship_by_date: null,
      delivery_due_date: null,
    };
  }
  return {
    ordered_date: shipped,
    production_due_date: shipped,
    ship_by_date: shipped,
    delivery_due_date: shipped,
  };
}

(async () => {
  console.log(`Mode: ${DRY ? "DRY-RUN (CHANGES.md only)" : "APPLY (transaction)"}`);
  console.log(`Database: ${db.user}@${db.host}:${db.port}/${db.database}`);
  console.log(`CSV: ${CSV}`);

  const { rows: registerRows, bySo } = loadRegisterRows();
  const conn = await mysql.createConnection({ ...db, multipleStatements: true });

  const [items] = await conn.execute(
    "SELECT id, itemId, itemName, revision, perUnitPrice FROM items"
  );
  const itemIndex = buildItemIndex(items);

  const [sos] = await conn.execute("SELECT id, sales_order_number, status FROM sales_orders");
  const soByNum = new Map(sos.map((s) => [String(s.sales_order_number).toUpperCase(), s]));

  const log = {
    itemUpdates: [],
    itemCreates: [],
    soStatus: [],
    lineUpdates: [],
    lineInserts: [],
    orphanLines: [],
    orphanDeleted: [],
    missingSo: [],
  };

  const plannedItemUpdates = new Map();
  const plannedItemCreates = new Map();

  for (const row of registerRows) {
    if (row.isService) continue;
    const hit = findCatalogItem(itemIndex, row.part);
    const rev = revisionFromRow(row);
    if (hit) {
      const key = hit.id;
      const prev = plannedItemUpdates.get(key);
      const effectiveRev = rev || prev?.revision || null;
      plannedItemUpdates.set(key, {
        id: hit.id,
        itemId: hit.itemId,
        itemName: catalogDisplayName(hit.itemId),
        itemSubtitle: row.desc || prev?.itemSubtitle || "",
        revision: effectiveRev,
      });
    } else {
      const newId = preferredNewItemId(row.part);
      if (newId && !plannedItemCreates.has(newId.toUpperCase())) {
        plannedItemCreates.set(newId.toUpperCase(), {
          itemId: newId,
          itemName: catalogDisplayName(newId),
          itemSubtitle: row.desc,
          revision: rev,
          perUnitPrice: row.unit,
        });
      }
    }
  }

  async function ensureCatalogItems() {
    for (const u of plannedItemUpdates.values()) {
      if (DRY) {
        log.itemUpdates.push(u);
        continue;
      }
      await conn.execute(
        `UPDATE items SET itemName = ?, itemSubtitle = ?, revision = ? WHERE id = ?`,
        [u.itemName, u.itemSubtitle, u.revision, u.id]
      );
      log.itemUpdates.push(u);
    }
    for (const c of plannedItemCreates.values()) {
      if (DRY) {
        log.itemCreates.push(c);
        continue;
      }
      const [res] = await conn.execute(
        `INSERT INTO items (itemId, itemName, itemSubtitle, perUnitPrice, revision, item_type, status, unit_of_measure)
         VALUES (?, ?, ?, ?, ?, 'Make Sell', 'Active', 'Pieces')`,
        [c.itemId, c.itemName, c.itemSubtitle, c.perUnitPrice, c.revision]
      );
      const newRow = { id: res.insertId, ...c };
      itemIndex.byId.set(String(c.itemId).toUpperCase(), newRow);
      const dk = digitKey(c.itemId);
      if (dk) {
        if (!itemIndex.byDigits.has(dk)) itemIndex.byDigits.set(dk, []);
        itemIndex.byDigits.get(dk).push(newRow);
      }
      log.itemCreates.push(c);
    }
  }

  async function syncSalesOrders() {
    for (const [soKey, csvLines] of bySo) {
      const so = soByNum.get(soKey.toUpperCase());
      if (!so) {
        log.missingSo.push(soKey);
        continue;
      }

      const statusWas = so.status;
      if (String(statusWas).toLowerCase() !== "pending") {
        log.soStatus.push({ soKey, id: so.id, was: statusWas, will: "pending" });
        if (!DRY) {
          await conn.execute(`UPDATE sales_orders SET status = 'pending' WHERE id = ?`, [so.id]);
        }
      }

      const [existing] = await conn.execute(
        `SELECT id, item_title, quantity, price, total, item_id
         FROM sales_order_items WHERE sales_order_id = ? ORDER BY id ASC`,
        [so.id]
      );

      for (let i = 0; i < csvLines.length; i++) {
        const csv = csvLines[i];
        const cat = csv.isService ? null : findCatalogItem(itemIndex, csv.part);
        const tl = timelineFromShipped(csv.shipped);
        const { item_title, item_subtitle } = soLineFields(csv, cat);

        const payload = {
          soKey,
          excelRow: csv.excelRow,
          item_title,
          item_subtitle,
          price: csv.unit,
          quantity: csv.qty,
          total: csv.sub,
          item_id: cat ? cat.id : null,
          ...tl,
        };

        if (i < existing.length) {
          const line = existing[i];
          log.lineUpdates.push({ soKey, lineId: line.id, ...payload });
          if (!DRY) {
            await conn.execute(
              `UPDATE sales_order_items SET
                item_title = ?, item_subtitle = ?, price = ?, quantity = ?, total = ?,
                item_id = ?, ordered_date = ?, production_due_date = ?,
                ship_by_date = ?, delivery_due_date = ?
               WHERE id = ? AND sales_order_id = ?`,
              [
                payload.item_title,
                payload.item_subtitle,
                payload.price,
                payload.quantity,
                payload.total,
                payload.item_id,
                payload.ordered_date,
                payload.production_due_date,
                payload.ship_by_date,
                payload.delivery_due_date,
                line.id,
                so.id,
              ]
            );
          }
        } else {
          log.lineInserts.push({ soKey, ...payload });
          if (!DRY) {
            await conn.execute(
              `INSERT INTO sales_order_items (
                sales_order_id, item_title, item_subtitle, price, quantity, total, item_id,
                ordered_date, production_due_date, ship_by_date, delivery_due_date,
                is_subcontracted, received_qty, reserve_qty, fulfillment_mode
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, NULL)`,
              [
                so.id,
                payload.item_title,
                payload.item_subtitle,
                payload.price,
                payload.quantity,
                payload.total,
                payload.item_id,
                payload.ordered_date,
                payload.production_due_date,
                payload.ship_by_date,
                payload.delivery_due_date,
              ]
            );
          }
        }
      }

      for (let j = csvLines.length; j < existing.length; j++) {
        const extra = existing[j];
        const [jobRows] = await conn.execute(
          "SELECT COUNT(*) AS c FROM sales_order_item_jobs WHERE sales_order_item_id = ?",
          [extra.id]
        );
        const jobCount = Number(jobRows[0]?.c || 0);
        if (jobCount > 0) {
          log.orphanLines.push({
            soKey,
            lineId: extra.id,
            item_title: extra.item_title,
            quantity: extra.quantity,
            price: extra.price,
            jobs: jobCount,
          });
          continue;
        }
        log.orphanDeleted.push({
          soKey,
          lineId: extra.id,
          item_title: extra.item_title,
        });
        if (!DRY) {
          await conn.execute(
            "DELETE FROM sales_order_items WHERE id = ? AND sales_order_id = ?",
            [extra.id, so.id]
          );
        }
      }
    }
  }

  try {
    if (!DRY) await conn.beginTransaction();
    await ensureCatalogItems();
    if (!DRY) {
      const [items2] = await conn.execute(
        "SELECT id, itemId, itemName, revision, perUnitPrice FROM items"
      );
      const freshIndex = buildItemIndex(items2);
      itemIndex.byId = freshIndex.byId;
      itemIndex.byDigits = freshIndex.byDigits;
    }
    await syncSalesOrders();
    if (!DRY) await conn.commit();
  } catch (e) {
    if (!DRY) await conn.rollback();
    throw e;
  } finally {
    await conn.end();
  }

  const md = [
    "# Items + sales order lines (from invoice register)",
    "",
    `Generated: ${new Date().toISOString()}`,
    `Mode: **${DRY ? "dry-run" : "applied"}**`,
    `Database: \`${db.database}\` on \`${db.host}\``,
    `CSV: \`${CSV}\``,
    "",
    "Rules: one **sales_order_items** row per CSV register row (order = excel_row). Line No. N/A is ignored.",
    "Catalog: `itemName` = part code (no REV text); `revision` column = Item/Drawing Rev; `itemSubtitle` = Part Description.",
    "SO lines: `item_title` = part code; `item_subtitle` = Part Description.",
    "Service / blank part rows: no catalog `item_id`; title = Part Description.",
    "Shipped date → ordered, production, ship-by, and delivery due on each line.",
    "Sales orders touched → `status = pending` (not completed).",
    "",
    "## Catalog item updates (" + log.itemUpdates.length + ")",
    "",
    log.itemUpdates.length
      ? [
          "| itemId | itemName | itemSubtitle | revision |",
          "|--------|----------|--------------|----------|",
          ...log.itemUpdates.map(
            (u) =>
              `| ${u.itemId} | ${u.itemName.replace(/\|/g, "\\|")} | ${String(u.itemSubtitle || "").slice(0, 40).replace(/\|/g, "\\|")} | ${u.revision || ""} |`
          ),
        ].join("\n")
      : "_none_",
    "",
    "## Catalog item creates (" + log.itemCreates.length + ")",
    "",
    log.itemCreates.length
      ? log.itemCreates.map((c) => `- **${c.itemId}** — ${c.itemName} (rev ${c.revision || "—"}, £${c.perUnitPrice})`).join("\n")
      : "_none_",
    "",
    "## Sales order status → pending (" + log.soStatus.length + ")",
    "",
    log.soStatus.length
      ? log.soStatus.map((s) => `- ${s.soKey} (id ${s.id}): \`${s.was}\` → \`pending\``).join("\n")
      : "_none already pending_",
    "",
    "## Line updates (" + log.lineUpdates.length + ")",
    "",
    "_First 40 shown; full count in summary._",
    "",
    log.lineUpdates.length
      ? [
          "| SO | line id | title | qty | unit | total | ship |",
          "|----|--------:|-------|----:|-----:|-----:|------|",
          ...log.lineUpdates.slice(0, 40).map(
            (l) =>
              `| ${l.soKey} | ${l.lineId || "—"} | ${String(l.item_title).slice(0, 40).replace(/\|/g, "\\|")} | ${l.quantity} | ${l.price} | ${l.total} | ${l.ship_by_date || ""} |`
          ),
        ].join("\n")
      : "_none_",
    "",
    "## Line inserts (" + log.lineInserts.length + ")",
    "",
    log.lineInserts.length
      ? log.lineInserts
          .slice(0, 40)
          .map((l) => `- ${l.soKey} excel ${l.excelRow}: ${l.item_title} × ${l.quantity} @ ${l.price}`)
          .join("\n")
      : "_none_",
    "",
    "## Extra DB lines not in CSV (" + log.orphanLines.length + ")",
    "",
    log.orphanLines.length
      ? [
          "_Not deleted automatically (may have jobs). Review in UI._",
          "",
          ...log.orphanLines.map(
            (o) => `- ${o.soKey} line ${o.lineId}: ${o.item_title} qty ${o.quantity} @ ${o.price}`
          ),
        ].join("\n")
      : "_none_",
    "",
    "## CSV sales orders missing in DB (" + log.missingSo.length + ")",
    "",
    log.missingSo.length ? log.missingSo.map((s) => `- ${s}`).join("\n") : "_none_",
    "",
    DRY
      ? "Run with `--apply` after reviewing this file."
      : "Changes committed. Run `verify_items_from_register.sql` on the same database.",
    "",
  ].join("\n");

  fs.writeFileSync(OUT_CHANGES, md);
  console.log(`CHANGES.md → ${OUT_CHANGES}`);
  console.log(
    `Summary: items upd ${log.itemUpdates.length}, create ${log.itemCreates.length}, ` +
      `lines upd ${log.lineUpdates.length}, ins ${log.lineInserts.length}, orphans ${log.orphanLines.length}`
  );
})();
