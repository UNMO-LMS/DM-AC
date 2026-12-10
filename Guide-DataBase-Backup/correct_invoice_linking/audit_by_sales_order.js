const fs = require("fs");
const mysql = require("mysql2/promise");

const CSV = process.env.INVOICE_REGISTER_CSV || "/Users/prom2/Downloads/SI_Invoice_Register_clean.csv";
const db = {
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASS || "",
  database: process.env.DB_NAME || "ampracore_staging",
};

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
  const text = fs.readFileSync(CSV, "utf8");
  const lines = text.split(/\r?\n/).filter(Boolean);
  const h = parseCsvLine(lines[0]);
  const iInv = h.indexOf("Invoice No.");
  const iSo = h.indexOf("SO No.");
  const soToInvoices = new Map();
  for (const l of lines.slice(1)) {
    const r = parseCsvLine(l);
    const inv = normInv(r[iInv]);
    const so = normSoKey(r[iSo]);
    if (!inv || inv === "-" || !so) continue;
    if (!soToInvoices.has(so)) soToInvoices.set(so, new Set());
    soToInvoices.get(so).add(inv);
  }

  const conn = await mysql.createConnection(db);
  const [invoices] = await conn.execute(
    "SELECT id, invoice_number, xero_invoice_number, xero_invoice_id, sales_order_id FROM invoices"
  );
  const [sos] = await conn.execute("SELECT id, sales_order_number FROM sales_orders");
  await conn.end();

  const soByNum = new Map(sos.map((s) => [s.sales_order_number.toUpperCase(), s]));
  let fullyOk = 0;
  let withProblems = 0;
  let invExpected = 0;
  let invLinkedOk = 0;
  let invMissing = 0;

  for (const [soNum, invSet] of soToInvoices) {
    const soRow = soByNum.get(soNum.toUpperCase());
    if (!soRow) {
      withProblems++;
      continue;
    }
    let soOk = true;
    for (const csvInv of invSet) {
      invExpected++;
      const m = invoices.filter(
        (i) => exactInvMatch(i.invoice_number, csvInv) || exactInvMatch(i.xero_invoice_number, csvInv)
      );
      if (!m.length) {
        invMissing++;
        soOk = false;
        continue;
      }
      const inv = m[0];
      const xeroExact = exactInvMatch(inv.xero_invoice_number, csvInv);
      const linked = inv.sales_order_id === soRow.id;
      if (!xeroExact || !linked || !inv.xero_invoice_id) soOk = false;
      else invLinkedOk++;
    }
    if (soOk) fullyOk++;
    else withProblems++;
  }

  console.log({
    salesOrdersInCsv: soToInvoices.size,
    salesOrdersFullyCorrect: fullyOk,
    salesOrdersWithProblems: withProblems,
    invoiceNumbersExpectedOnThoseSos: invExpected,
    invoiceNumbersInDbAndLinkedToCorrectSo: invLinkedOk,
    invoiceNumbersMissingFromDb: invMissing,
  });
})();
