const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const { loadLiveEnv, dbConfigFromEnv } = require("../lib/load-live-env.js");

const DIR = __dirname;
loadLiveEnv(DIR);

const CSV = process.env.INVOICE_REGISTER_CSV || "/Users/prom2/Downloads/SI_Invoice_Register_clean.csv";
const OUT_SQL = path.join(DIR, "link_invoices_to_sales_orders.sql");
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

function normInv(s) {
  return String(s || "").trim().replace(/\s+/g, " ").toUpperCase();
}

function normSoKey(s) {
  const t = String(s || "").trim();
  if (!t || t === "-" || /^n\/?a$/i.test(t) || /^wait$/i.test(t) || !/^\d+$/.test(t)) return null;
  return `SO-${t}`;
}

function exactInvMatch(dbVal, csvInv) {
  if (!dbVal) return false;
  const a = normInv(dbVal);
  const b = normInv(csvInv);
  if (a === b) return true;
  return a.replace(/\s+/g, "") === b.replace(/\s+/g, "");
}

(async () => {
  console.log(`Database: ${db.user}@${db.host}:${db.port}/${db.database}`);

  const text = fs.readFileSync(CSV, "utf8");
  const lines = text.split(/\r?\n/).filter(Boolean);
  const h = parseCsvLine(lines[0]);
  const iInv = h.indexOf("Invoice No.");
  const iSo = h.indexOf("SO No.");

  const pairs = [];
  for (const l of lines.slice(1)) {
    const r = parseCsvLine(l);
    const csvInv = normInv(r[iInv]);
    const soNum = normSoKey(r[iSo]);
    if (!csvInv || csvInv === "-" || !soNum) continue;
    pairs.push({ csvInv, soNum });
  }

  const conn = await mysql.createConnection(db);
  const [invoices] = await conn.execute(
    "SELECT id, invoice_number, xero_invoice_number, sales_order_id, sales_order_number FROM invoices"
  );
  const [sos] = await conn.execute("SELECT id, sales_order_number FROM sales_orders");
  await conn.end();

  const soById = new Map(sos.map((s) => [s.id, s.sales_order_number]));
  const soByNum = new Map(sos.map((s) => [s.sales_order_number.toUpperCase(), s.id]));
  const link = [];

  for (const { csvInv, soNum } of pairs) {
    const soId = soByNum.get(soNum.toUpperCase());
    if (!soId) continue;

    const matches = invoices.filter(
      (inv) => exactInvMatch(inv.invoice_number, csvInv) || exactInvMatch(inv.xero_invoice_number, csvInv)
    );
    if (!matches.length) continue;

    for (const inv of matches) {
      if (inv.sales_order_id === soId) continue;
      const fromSo = inv.sales_order_id ? soById.get(inv.sales_order_id) || `id ${inv.sales_order_id}` : "(not linked)";
      link.push({
        id: inv.id,
        csvInv,
        soNum,
        soId,
        fromSo,
        invoice_number: inv.invoice_number,
        xero_invoice_number: inv.xero_invoice_number,
      });
    }
  }

  const sql = [
    "START TRANSACTION;",
    "",
    ...link.map((u) => `UPDATE invoices SET sales_order_id = NULL, sales_order_number = NULL WHERE id = ${u.id};`),
    "",
    ...link.map(
      (u) =>
        `UPDATE invoices SET sales_order_id = ${u.soId}, sales_order_number = '${u.soNum}' WHERE id = ${u.id};`
    ),
    "",
    "COMMIT;",
    "",
  ].join("\n");

  fs.writeFileSync(OUT_SQL, sql);

  const md = [
    "# Invoice → sales order links (generated)",
    "",
    `Generated: ${new Date().toISOString()}`,
    `Database: \`${db.database}\` on \`${db.host}\``,
    "",
    "Links **invoices** rows to the **sales order** from CSV (invoice tab on that SO).",
    "Only invoices that **already exist** in the DB (from Xero sync) are listed.",
    "",
    "## Will relink (" + link.length + ")",
    "",
    "| Invoice (CSV) | inv id | Was on SO | Will link to SO |",
    "|---------------|-------:|-----------|-----------------|",
    ...link.map(
      (u) =>
        `| ${u.csvInv} | ${u.id} | ${u.fromSo} | **${u.soNum}** |`
    ),
    "",
    "_Invoices in CSV but missing from DB are not listed — sync from Xero first._",
    "",
  ].join("\n");

  fs.writeFileSync(OUT_CHANGES, md);
  console.log(`CHANGES.md -> ${link.length} relinks`);
  console.log(`SQL       -> ${OUT_SQL}`);
})();
