/**
 * Maintenance script to audit and deduplicate legacy document numbers across:
 * - Quotations (quotation_number)
 * - Sales Orders (sales_order_number)
 * - Purchase Orders (po_number)
 * - Contracts (contractNo)
 * - Quality Inspections (inspectionNumber)
 *
 * Usage: npx ts-node scripts/dedupe-all-document-numbers.ts
 */
import "dotenv/config";
import { AppDataSource } from "../src/config/data-source";

interface DedupeTarget {
  name: string;
  table: string;
  column: string;
}

const TARGETS: DedupeTarget[] = [
  { name: "Quotations", table: "quotations", column: "quotation_number" },
  { name: "Sales Orders", table: "sales_orders", column: "sales_order_number" },
  { name: "Purchase Orders", table: "purchase_orders", column: "po_number" },
  { name: "Contracts", table: "contracts", column: "contractNo" },
  { name: "Quality Inspections", table: "quality_inspections", column: "inspectionNumber" },
];

async function dedupeTable(target: DedupeTarget) {
  console.log(`\n🔍 Checking ${target.name} (${target.table}.${target.column})...`);

  const duplicates = await AppDataSource.query(`
    SELECT \`${target.column}\` as val, COUNT(*) as cnt, GROUP_CONCAT(id ORDER BY id ASC) as ids
    FROM \`${target.table}\`
    WHERE \`${target.column}\` IS NOT NULL AND \`${target.column}\` != ''
    GROUP BY \`${target.column}\`
    HAVING cnt > 1
  `);

  if (!duplicates || duplicates.length === 0) {
    console.log(`✅ No duplicates found in ${target.name}.`);
    return;
  }

  console.log(`⚠️  Found ${duplicates.length} duplicate number group(s) in ${target.name}:`);

  for (const group of duplicates) {
    const idList: number[] = String(group.ids).split(",").map(Number);
    const originalId = idList[0];
    const duplicateIds = idList.slice(1);

    console.log(`   - Value "${group.val}": Keeping ID ${originalId}, renaming IDs [${duplicateIds.join(", ")}]`);

    for (let i = 0; i < duplicateIds.length; i++) {
      const dupId = duplicateIds[i];
      const newNumber = `${group.val}-DUP${i + 1}`;
      await AppDataSource.query(
        `UPDATE \`${target.table}\` SET \`${target.column}\` = ? WHERE id = ?`,
        [newNumber, dupId]
      );
      console.log(`     -> ID ${dupId} renamed to "${newNumber}"`);
    }
  }
}

async function main() {
  await AppDataSource.initialize();
  console.log("🚀 Starting document number deduplication audit...");

  try {
    for (const target of TARGETS) {
      await dedupeTable(target);
    }
    console.log("\n🎉 Audit and deduplication complete!\n");
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
