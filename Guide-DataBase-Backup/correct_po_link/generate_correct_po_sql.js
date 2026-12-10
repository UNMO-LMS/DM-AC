const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const { loadLiveEnv, dbConfigFromEnv } = require("../lib/load-live-env.js");

const DIR = __dirname;
loadLiveEnv(DIR);

const CSV = process.env.INVOICE_REGISTER_CSV || "/Users/prom2/Downloads/SI_Invoice_Register_clean.csv";
const OUT_SQL = path.join(DIR, "correct_customer_po.sql");
const OUT_CHANGES = path.join(DIR, "CHANGES.md");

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

function poFromCell(s) {
  const t = String(s || "").trim();
  if (!t || t === "-" || /^n\/?a$/i.test(t) || /^wait$/i.test(t)) return null;
  return t;
}

function sqlEscape(s) {
  return String(s).replace(/\\/g, "\\\\").replace(/'/g, "''");
}

function displayPo(v) {
  if (v == null || String(v).trim() === "") return "(empty)";
  return String(v).trim();
}

(async () => {
  console.log(`Database: ${db.user}@${db.host}:${db.port}/${db.database}`);
  console.log(`CSV: ${CSV}`);

  const text = fs.readFileSync(CSV, "utf8");
  const lines = text.split(/\r?\n/).filter(Boolean);
  const h = parseCsvLine(lines[0]);
  const iPo = h.indexOf("PO No.");
  const iSo = h.indexOf("SO No.");

  const soToPo = new Map();
  for (const l of lines.slice(1)) {
    const r = parseCsvLine(l);
    const so = normSoKey(r[iSo]);
    const po = poFromCell(r[iPo]);
    if (!so || !po) continue;
    if (!soToPo.has(so)) soToPo.set(so, po);
    else if (soToPo.get(so) !== po) {
      console.warn(`WARN ${so} multiple PO in CSV — keeping "${soToPo.get(so)}"`);
    }
  }

  const conn = await mysql.createConnection(db);
  const [sos] = await conn.execute("SELECT id, sales_order_number, customer_po FROM sales_orders");
  await conn.end();

  const soByNum = new Map(sos.map((s) => [s.sales_order_number.toUpperCase(), s]));
  const updates = [];
  const skippedOk = [];
  const skippedNoSo = [];

  for (const [soNum, poFromCsv] of soToPo) {
    const row = soByNum.get(soNum.toUpperCase());
    if (!row) {
      skippedNoSo.push({ soNum, poFromCsv });
      continue;
    }
    const was = row.customer_po == null ? "" : String(row.customer_po).trim();
    if (was === poFromCsv) {
      skippedOk.push({ soNum, id: row.id, customer_po: was });
      continue;
    }
    updates.push({
      id: row.id,
      soNum,
      poFromCsv,
      was: was || null,
    });
  }

  const sql = [
    "START TRANSACTION;",
    "",
    ...updates.map(
      (u) =>
        `UPDATE sales_orders SET customer_po = '${sqlEscape(u.poFromCsv)}' WHERE id = ${u.id} AND sales_order_number = '${sqlEscape(u.soNum)}';`
    ),
    "",
    ...updates.map(
      (u) =>
        `UPDATE invoices SET customer_po = '${sqlEscape(u.poFromCsv)}' WHERE sales_order_id = ${u.id};`
    ),
    "",
    "COMMIT;",
    "",
  ].join("\n");

  fs.writeFileSync(OUT_SQL, sql);

  const md = [
    "# Customer PO changes (generated)",
    "",
    `Generated: ${new Date().toISOString()}`,
    `Database: \`${db.database}\` on \`${db.host}\``,
    `CSV: \`${CSV}\``,
    "",
    "Each row is **customer PO on the sales order** (not supplier purchase orders).",
    "After you approve this list, run `correct_customer_po.sql` on live.",
    "",
    "## Will change (" + updates.length + " sales orders)",
    "",
    "| Sales order | SO id | Was (customer_po) | Will set (from CSV) |",
    "|-------------|------:|-------------------|---------------------|",
    ...updates.map(
      (u) =>
        `| ${u.soNum} | ${u.id} | ${displayPo(u.was)} | **${displayPo(u.poFromCsv)}** |`
    ),
    "",
    "## Already correct (" + skippedOk.length + ")",
    "",
    skippedOk.length
      ? skippedOk.map((u) => `- ${u.soNum} (id ${u.id}): ${displayPo(u.customer_po)}`).join("\n")
      : "_none_",
    "",
    "## CSV SO not found in database (" + skippedNoSo.length + ")",
    "",
    skippedNoSo.length
      ? skippedNoSo.map((u) => `- ${u.soNum} → PO ${u.poFromCsv}`).join("\n")
      : "_none_",
    "",
  ].join("\n");

  fs.writeFileSync(OUT_CHANGES, md);

  console.log(`CHANGES.md  -> ${updates.length} to fix, ${skippedOk.length} already OK`);
  console.log(`SQL        -> ${OUT_SQL}`);
})();
