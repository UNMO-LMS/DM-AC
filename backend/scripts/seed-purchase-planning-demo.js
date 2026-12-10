/**
 * Purchase Planning demo helper.
 *
 * Why Batchable is often empty at 21 days:
 *   Your open jobs for shared materials (e.g. Screws / Audio Wire on Wooden Chair)
 *   span months — outside a 3-week window. Use the UI “Batch window” (up to 6 months)
 *   OR run this script with --adjust.
 *
 * Usage:
 *   node scripts/seed-purchase-planning-demo.js           # report
 *   node scripts/seed-purchase-planning-demo.js --adjust  # zero on-hand for shared materials
 *                                                          so Net Required > 0 and Batchable fills
 */
const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const mysql = require("mysql2/promise");

function loadEnv() {
  for (const file of [".env.local", ".env"]) {
    const fullPath = path.resolve(process.cwd(), file);
    if (fs.existsSync(fullPath)) {
      dotenv.config({ path: fullPath });
      return;
    }
  }
  dotenv.config();
}

async function upsertOnHand(conn, itemId, qty) {
  const [existing] = await conn.execute(
    `SELECT id FROM item_inventory WHERE item_id = ? AND location_id IS NULL LIMIT 1`,
    [itemId]
  );
  if (existing.length) {
    await conn.execute(
      `UPDATE item_inventory SET quantity_on_hand = ?, quantity_reserved = 0 WHERE item_id = ? AND location_id IS NULL`,
      [qty, itemId]
    );
  } else {
    await conn.execute(
      `INSERT INTO item_inventory (item_id, location_id, quantity_on_hand, quantity_reserved, created_at, updated_at)
       VALUES (?, NULL, ?, 0, NOW(), NOW())`,
      [itemId, qty]
    );
  }
}

async function main() {
  loadEnv();
  const adjust = process.argv.includes("--adjust");

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  console.log("\n=== Purchase Planning — Batchable readiness ===\n");

  // Materials used by 2+ open production jobs (this is what Batchable means)
  const [shared] = await conn.execute(
    `SELECT
       b.component_item_id AS itemId,
       i.itemName,
       i.item_type AS itemType,
       COUNT(DISTINCT j.id) AS jobCount,
       COUNT(DISTINCT so.id) AS soCount,
       MIN(j.due_date) AS earliestDue,
       MAX(j.due_date) AS latestDue,
       DATEDIFF(MAX(j.due_date), MIN(j.due_date)) AS spanDays
     FROM sales_order_item_jobs j
     INNER JOIN sales_order_items soi ON soi.id = j.sales_order_item_id
     INNER JOIN sales_orders so ON so.id = soi.sales_order_id
     INNER JOIN bom b ON b.parent_item_id = soi.item_id
     INNER JOIN items i ON i.id = b.component_item_id
     WHERE j.job_type = 'Production'
       AND j.status NOT IN ('Completed','Cancelled','Canceled','Shipped','Closed')
     GROUP BY b.component_item_id, i.itemName, i.item_type
     HAVING jobCount >= 2
     ORDER BY jobCount DESC
     LIMIT 20`
  );

  if (!shared.length) {
    console.log("No shared BOM materials across open jobs yet.");
    console.log("Create 2+ Active Production jobs whose finished goods share a BOM component.");
  } else {
    console.log("Materials already shared across open jobs (batch candidates):\n");
    for (const row of shared) {
      console.log(
        `  · ${row.itemName} (${row.itemType || "no type"}) — ${row.jobCount} jobs / ${row.soCount} SOs · span ${row.spanDays ?? "?"} days`
      );
      console.log(`      due ${row.earliestDue} → ${row.latestDue}`);
    }
    console.log(
      "\nTip: set Batch window ≥ the span days above (e.g. 3–6 months) to see Batchable fill."
    );
  }

  if (adjust && shared.length) {
    console.log("\n--adjust: setting on-hand = 0 for shared materials so Net Required > 0…");
    for (const row of shared) {
      await upsertOnHand(conn, row.itemId, 0);
      // Prefer Buy types for true “purchase in bulk” demos when mistyped as Make
      if (row.itemType && String(row.itemType).toLowerCase().includes("make")) {
        // leave catalog as-is — manufacture batch insight still useful
      }
    }
    console.log(`Zeroed inventory for ${shared.length} shared material(s).`);
    console.log("Reload Purchase Planning → set Batch window to 3 or 6 months → open Batchable filter.");
  } else if (!adjust) {
    console.log("\nRun with --adjust to zero on-hand for those materials and surface shortfalls.");
  }

  console.log(`
How batching works:
  1. Engine aggregates by BOM *material* (component), not finished good
  2. Same Screws on Chair job A + Table job B → one batchable line
  3. Window (1 week … 6 months) decides if their due dates are “close enough”
  4. Batchable filter needs: isBatchable AND Net Required > 0
`);

  await conn.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
