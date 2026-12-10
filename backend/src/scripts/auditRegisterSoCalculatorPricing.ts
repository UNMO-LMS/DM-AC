/**
 * Register (invoice CSV) SO lines only: find catalog-linked lines where BOM + routing
 * exist and calculator unit price matches the stored line price → candidate for pricing_mode=calculator.
 *
 * Usage (staging):
 *   cd backend
 *   DB_NAME=ampracore_staging DB_HOST=127.0.0.1 DB_USER=root DB_PASS= \
 *     INVOICE_REGISTER_CSV=/path/SI_Invoice_Register_clean.csv \
 *     npx ts-node --transpile-only src/scripts/auditRegisterSoCalculatorPricing.ts
 *
 * Apply updates:
 *   ... npx ts-node --transpile-only src/scripts/auditRegisterSoCalculatorPricing.ts --apply
 */
import "reflect-metadata";
import * as fs from "fs";
import * as path from "path";
import { AppDataSource } from "../config/data-source";
import {
  computeQuotationItemCost,
  quotationLineFreeIssueCostOptions,
} from "../services/quotationItemCostService";
import { alignPdfLineAmounts } from "../utils/pdfMarkupDistribution";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { Item } from "../entity/Item";

const APPLY = process.argv.includes("--apply");
const CSV =
  process.env.INVOICE_REGISTER_CSV ||
  "/Users/prom2/Downloads/SI_Invoice_Register_clean.csv";
const OUT_DIR =
  process.env.REGISTER_PRICING_OUT_DIR ||
  path.join(__dirname, "../../../Guide-DataBase-Backup/correct_items_record");
const PRICE_TOLERANCE = Number(process.env.PRICE_TOLERANCE || "0.05");

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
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

function normSoKey(s: string): string | null {
  const t = String(s || "").trim();
  if (!t || !/^\d+$/.test(t)) return null;
  return `SO-${t}`;
}

function loadRegisterSoKeys(): Set<string> {
  const text = fs.readFileSync(CSV, "utf8");
  const lines = text.split(/\r?\n/).filter(Boolean);
  const h = parseCsvLine(lines[0]);
  const iSo = h.indexOf("SO No.");
  const keys = new Set<string>();
  for (const line of lines.slice(1)) {
    const r = parseCsvLine(line);
    const k = normSoKey(r[iSo]);
    if (k) keys.add(k);
  }
  return keys;
}

function unitPriceMatches(stored: number, calculated: number): boolean {
  if (!Number.isFinite(stored) || stored <= 0) return false;
  const diff = Math.abs(stored - calculated);
  if (diff <= PRICE_TOLERANCE) return true;
  const pct = diff / stored;
  return pct <= 0.01;
}

async function main() {
  const registerSos = loadRegisterSoKeys();
  console.log(`Register SOs in CSV: ${registerSos.size}`);
  console.log(`Mode: ${APPLY ? "APPLY" : "report only"}`);
  console.log(`Price tolerance: £${PRICE_TOLERANCE} or 1%`);

  await AppDataSource.initialize();
  const soRepo = AppDataSource.getRepository(SalesOrder);
  const lineRepo = AppDataSource.getRepository(SalesOrderItem);

  const orders = await soRepo.find({
    where: registerSos.size > 0 ? undefined : [],
  });
  const registerOrders = orders.filter((o) =>
    registerSos.has(String(o.sales_order_number).toUpperCase())
  );

  type Row = {
    soNumber: string;
    lineId: number;
    itemId: number;
    itemCode: string;
    qty: number;
    storedPrice: number;
    calcUnitPrice: number;
    calcTotal: number;
    hasBom: boolean;
    hasRouting: boolean;
    pricingMode: string | null;
    action: "convert" | "skip_mismatch" | "skip_no_bom_routing" | "skip_subcon" | "already";
  };

  const rows: Row[] = [];

  for (const order of registerOrders) {
    const lines = await lineRepo.find({
      where: { salesOrder: { id: order.id } },
      relations: ["salesOrder"],
      order: { id: "ASC" },
    });
    const useFormula = Boolean(order.use_material_formula_pricing);

    for (const line of lines) {
      const catalogId = line.itemId ?? null;
      const mode = String(line.pricing_mode || "").toLowerCase();
      if (mode === "subcon" || line.is_subcontracted) {
        continue;
      }
      if (!catalogId) continue;
      if (mode === "calculator") {
        rows.push({
          soNumber: order.sales_order_number,
          lineId: line.id,
          itemId: catalogId,
          itemCode: line.itemTitle,
          qty: line.quantity,
          storedPrice: Number(line.price),
          calcUnitPrice: 0,
          calcTotal: 0,
          hasBom: false,
          hasRouting: false,
          pricingMode: line.pricing_mode,
          action: "already",
        });
        continue;
      }

      const qty = Math.max(1, Number(line.quantity) || 1);
      const cost = await computeQuotationItemCost(catalogId, qty, {
        ...quotationLineFreeIssueCostOptions(line),
        useMaterialFormulaPricing: useFormula,
      });

      const { unitPrice, total } = alignPdfLineAmounts(cost.totalCost, qty);

      const hasBoth = cost.hasBom && cost.hasRouting;
      let action: Row["action"] = "skip_no_bom_routing";
      if (hasBoth) {
        action = unitPriceMatches(Number(line.price), unitPrice)
          ? "convert"
          : "skip_mismatch";
      }

      rows.push({
        soNumber: order.sales_order_number,
        lineId: line.id,
        itemId: catalogId,
        itemCode: line.itemTitle,
        qty,
        storedPrice: Number(line.price),
        calcUnitPrice: unitPrice,
        calcTotal: total,
        hasBom: cost.hasBom,
        hasRouting: cost.hasRouting,
        pricingMode: line.pricing_mode,
        action,
      });
    }
  }

  const toConvert = rows.filter((r) => r.action === "convert");
  const mismatch = rows.filter((r) => r.action === "skip_mismatch");
  const noBr = rows.filter((r) => r.action === "skip_no_bom_routing");
  const already = rows.filter((r) => r.action === "already");

  const itemRepo = AppDataSource.getRepository(Item);
  const uniqueBomRouting = new Map<
    number,
    { itemId: number; code: string; perUnit: number; calcSample: number; lines: number }
  >();
  for (const r of [...mismatch, ...toConvert]) {
    if (!r.hasBom || !r.hasRouting) continue;
    const it = await itemRepo.findOne({ where: { id: r.itemId } });
    const cur = uniqueBomRouting.get(r.itemId);
    if (cur) cur.lines += 1;
    else
      uniqueBomRouting.set(r.itemId, {
        itemId: r.itemId,
        code: it?.itemId || r.itemCode,
        perUnit: Number(it?.perUnitPrice) || 0,
        calcSample: r.calcUnitPrice,
        lines: 1,
      });
  }

  if (APPLY && toConvert.length > 0) {
    await AppDataSource.transaction(async (em) => {
      for (const r of toConvert) {
        await em.update(SalesOrderItem, { id: r.lineId }, { pricing_mode: "calculator" });
      }
    });
    console.log(`Updated pricing_mode=calculator on ${toConvert.length} lines.`);
  }

  const md = [
    "# Register SO lines — calculator pricing audit",
    "",
    `Generated: ${new Date().toISOString()}`,
    `CSV SOs: ${registerSos.size}`,
    `Mode: **${APPLY ? "applied" : "report"}**`,
    `Tolerance: £${PRICE_TOLERANCE} or 1% on unit price`,
    "",
    "## Summary",
    "",
    "| Category | Lines |",
    "|----------|------:|",
    `| Already \`calculator\` | ${already.length} |`,
    `| **Convert to calculator** (BOM+routing, price matches) | ${toConvert.length} |`,
    `| BOM+routing but price differs | ${mismatch.length} |`,
    `| Missing BOM or routing | ${noBr.length} |`,
    "",
    "> **Note:** Calculator uses **BOM + routing manufacturing cost**, not the invoice sell price.",
    "> Example: WEA-02113031 sell £53.80 vs calc ~£3.17; WEA-1373893 sell £47.23 vs calc ~£168.",
    "> Lines stay **manual** unless calc unit price matches the stored line price (within tolerance).",
    "",
    "### Catalog items with BOM + routing on register lines (unique)",
    "",
    uniqueBomRouting.size
      ? [
          "| catalog id | itemId | lines | catalog perUnit £ | calc unit £ (sample) |",
          "|-----------:|--------|------:|------------------:|---------------------:|",
          ...[...uniqueBomRouting.values()]
            .sort((a, b) => a.code.localeCompare(b.code))
            .slice(0, 50)
            .map(
              (u) =>
                `| ${u.itemId} | ${u.code} | ${u.lines} | ${u.perUnit.toFixed(2)} | ${u.calcSample.toFixed(4)} |`
            ),
        ].join("\n")
      : "_none_",
    "",
    "### Convert to calculator",
    "",
    toConvert.length
      ? [
          "| SO | line id | item | qty | stored £ | calc unit £ |",
          "|----|--------:|------|----:|---------:|------------:|",
          ...toConvert.map(
            (r) =>
              `| ${r.soNumber} | ${r.lineId} | ${r.itemCode} | ${r.qty} | ${r.storedPrice.toFixed(2)} | ${r.calcUnitPrice.toFixed(4)} |`
          ),
        ].join("\n")
      : "_none_",
    "",
    "### Price mismatch (stay manual — first 40)",
    "",
    mismatch.length
      ? mismatch
          .slice(0, 40)
          .map(
            (r) =>
              `- ${r.soNumber} line ${r.lineId} ${r.itemCode}: stored £${r.storedPrice.toFixed(2)} vs calc £${r.calcUnitPrice.toFixed(4)} (qty ${r.qty})`
          )
          .join("\n")
      : "_none_",
    "",
    "### No BOM or routing (stay manual — first 30)",
    "",
    noBr.length
      ? noBr
          .slice(0, 30)
          .map(
            (r) =>
              `- ${r.soNumber} line ${r.lineId} ${r.itemCode}: bom=${r.hasBom} routing=${r.hasRouting}`
          )
          .join("\n")
      : "_none_",
    "",
    APPLY
      ? "Updates committed for convert list only (register SO lines)."
      : "Run with `--apply` to set `pricing_mode=calculator` on the convert list.",
    "",
  ].join("\n");

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const outPath = path.join(OUT_DIR, "CALCULATOR_PRICING_REPORT.md");
  fs.writeFileSync(outPath, md);
  console.log(`Report: ${outPath}`);
  console.log(
    `convert=${toConvert.length} mismatch=${mismatch.length} no_bom_routing=${noBr.length} already_calc=${already.length}`
  );

  await AppDataSource.destroy();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
