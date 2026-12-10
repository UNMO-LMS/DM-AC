/**
 * Plain-text index of register sales orders: line count and part numbers in CSV order.
 * Use to verify counts in Excel without opening each SO in the app.
 *
 *   node register_so_line_review.js
 *   OUT=REGISTER_SO_LINE_REVIEW.txt node register_so_line_review.js
 */
const fs = require("fs");
const path = require("path");

const CSV = process.env.INVOICE_REGISTER_CSV || "/Users/prom2/Downloads/SI_Invoice_Register_clean.csv";
const OUT = process.env.OUT || path.join(__dirname, "REGISTER_SO_LINE_REVIEW.txt");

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
  if (!t || !/^\d+$/.test(t)) return null;
  return `SO-${t}`;
}

const text = fs.readFileSync(CSV, "utf8");
const lines = text.split(/\r?\n/).filter(Boolean);
const h = parseCsvLine(lines[0]);
const iSo = h.indexOf("SO No.");
const iPart = h.indexOf("Part Number");
const iDesc = h.indexOf("Part Description");
const iQty = h.indexOf("Quantity");

const bySo = new Map();
for (const line of lines.slice(1)) {
  const r = parseCsvLine(line);
  const soKey = normSoKey(r[iSo]);
  if (!soKey) continue;
  const part = String(r[iPart] ?? "").trim();
  const desc = String(r[iDesc] ?? "").trim();
  const qty = String(r[iQty] ?? "").trim();
  if (!bySo.has(soKey)) bySo.set(soKey, []);
  bySo.get(soKey).push({ part: part || "(blank)", desc, qty });
}

const sorted = [...bySo.keys()].sort(
  (a, b) => Number(a.slice(3)) - Number(b.slice(3))
);

const out = [];
out.push("Register sales orders — line counts and parts (CSV order)");
out.push(`Source: ${CSV}`);
out.push(`Generated: ${new Date().toISOString()}`);
out.push("");
out.push(`Total sales orders in register: ${sorted.length}`);
out.push("");

for (const soKey of sorted) {
  const rows = bySo.get(soKey);
  out.push(`${soKey} — ${rows.length} lines`);
  rows.forEach((row, i) => {
    out.push(`  ${String(i + 1).padStart(2, " ")}. ${row.part}  qty ${row.qty}  ${row.desc.slice(0, 60)}`);
  });
  out.push("");
}

fs.writeFileSync(OUT, out.join("\n"));
console.log(`Wrote ${OUT} (${sorted.length} sales orders)`);
