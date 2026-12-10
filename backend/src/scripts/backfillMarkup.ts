import "reflect-metadata";
import dotenv from "dotenv";
dotenv.config();

import { AppDataSource } from "../config/data-source";

async function runBackfill() {
  console.log("🚀 Starting One-Off Backfill Script for Old Record Markups...");
  try {
    await AppDataSource.initialize();
    console.log("✅ Database Connected.");

    // 1. Direct link update: sales_order_items.quotation_item_id -> quotation_items.id
    const res1 = await AppDataSource.query(`
      UPDATE \`sales_order_items\` soi
      INNER JOIN \`quotation_items\` qi ON soi.\`quotation_item_id\` = qi.id
      INNER JOIN \`quotations\` q ON qi.\`quotation_id\` = q.id
      SET soi.\`markup_pct\` = COALESCE(NULLIF(qi.\`markup_pct\`, 0), NULLIF(q.\`markup_percent\`, 0), 0)
      WHERE (soi.\`markup_pct\` IS NULL OR soi.\`markup_pct\` = 0)
        AND COALESCE(NULLIF(qi.\`markup_pct\`, 0), NULLIF(q.\`markup_percent\`, 0), 0) > 0
    `);
    console.log(`✅ Backfilled item-level markups from linked quotation items. Rows affected: ${res1?.affectedRows ?? res1?.changedRows ?? 0}`);

    // 2. Parent link update: sales_orders linked to quotations via quotation_id or sales_order_id
    const res2 = await AppDataSource.query(`
      UPDATE \`sales_order_items\` soi
      INNER JOIN \`sales_orders\` so ON soi.\`sales_order_id\` = so.id
      INNER JOIN \`quotations\` q ON (so.\`quotation_id\` = q.id OR q.\`sales_order_id\` = so.id)
      LEFT JOIN \`quotation_items\` qi ON (qi.\`quotation_id\` = q.id AND (soi.\`item_id\` = qi.\`item_id\` OR soi.\`item_title\` = qi.\`item_title\`))
      SET soi.\`markup_pct\` = COALESCE(NULLIF(qi.\`markup_pct\`, 0), NULLIF(q.\`markup_percent\`, 0), 0)
      WHERE (soi.\`markup_pct\` IS NULL OR soi.\`markup_pct\` = 0)
        AND COALESCE(NULLIF(qi.\`markup_pct\`, 0), NULLIF(q.\`markup_percent\`, 0), 0) > 0
    `);
    console.log(`✅ Backfilled item-level markups from parent quotation overall markup. Rows affected: ${res2?.affectedRows ?? res2?.changedRows ?? 0}`);

    // 3. Fallback matching: Match sales order items and quotation items by customer name & item title/ID
    const res3 = await AppDataSource.query(`
      UPDATE \`sales_order_items\` soi
      INNER JOIN \`sales_orders\` so ON soi.\`sales_order_id\` = so.id
      INNER JOIN \`quotation_items\` qi ON (soi.\`item_id\` = qi.\`item_id\` OR (soi.\`item_title\` = qi.\`item_title\` AND soi.\`item_title\` IS NOT NULL AND soi.\`item_title\` != ''))
      INNER JOIN \`quotations\` q ON qi.\`quotation_id\` = q.id AND (so.\`customer_id\` = q.\`customer_id\` OR so.\`customer_name\` = q.\`customer_name\`)
      SET soi.\`markup_pct\` = COALESCE(NULLIF(qi.\`markup_pct\`, 0), NULLIF(q.\`markup_percent\`, 0), 0),
          soi.\`quotation_item_id\` = COALESCE(soi.\`quotation_item_id\`, qi.id)
      WHERE (soi.\`markup_pct\` IS NULL OR soi.\`markup_pct\` = 0)
        AND COALESCE(NULLIF(qi.\`markup_pct\`, 0), NULLIF(q.\`markup_percent\`, 0), 0) > 0
    `);
    console.log(`✅ Backfilled markups by customer & item title matching. Rows affected: ${res3?.affectedRows ?? res3?.changedRows ?? 0}`);

    // 4. Backfill lead times from quotation items if missing on sales order items
    const res4 = await AppDataSource.query(`
      UPDATE \`sales_order_items\` soi
      INNER JOIN \`sales_orders\` so ON soi.\`sales_order_id\` = so.id
      INNER JOIN \`quotations\` q ON (so.\`quotation_id\` = q.id OR q.\`sales_order_id\` = so.id)
      INNER JOIN \`quotation_items\` qi ON (qi.\`quotation_id\` = q.id AND (soi.\`quotation_item_id\` = qi.id OR soi.\`item_id\` = qi.\`item_id\` OR soi.\`item_title\` = qi.\`item_title\`))
      SET soi.\`lead_time\` = qi.\`lead_time\`
      WHERE (soi.\`lead_time\` IS NULL OR soi.\`lead_time\` = '')
        AND qi.\`lead_time\` IS NOT NULL AND qi.\`lead_time\` != ''
    `);
    console.log(`✅ Backfilled line lead times from quotation items. Rows affected: ${res4?.affectedRows ?? res4?.changedRows ?? 0}`);

    // 5. Document-level backfill: sales_orders linked to quotations
    const res5 = await AppDataSource.query(`
      UPDATE \`sales_orders\` so
      INNER JOIN \`quotations\` q ON (so.\`quotation_id\` = q.id OR q.\`sales_order_id\` = so.id)
      SET 
        so.\`shipping_cost\` = CASE WHEN (so.\`shipping_cost\` IS NULL OR so.\`shipping_cost\` = 0) THEN COALESCE(q.\`shipping_cost\`, 0) ELSE so.\`shipping_cost\` END,
        so.\`certifications_charge\` = CASE WHEN (so.\`certifications_charge\` IS NULL OR so.\`certifications_charge\` = 0) THEN COALESCE(q.\`certifications_charge\`, 0) ELSE so.\`certifications_charge\` END,
        so.\`certifications_title\` = CASE WHEN (so.\`certifications_title\` IS NULL OR so.\`certifications_title\` = '') THEN q.\`certifications_title\` ELSE so.\`certifications_title\` END,
        so.\`discount\` = CASE WHEN (so.\`discount\` IS NULL OR so.\`discount\` = 0) THEN COALESCE(q.\`discount\`, 0) ELSE so.\`discount\` END,
        so.\`discount_type\` = CASE WHEN (so.\`discount_type\` IS NULL OR so.\`discount_type\` = '') THEN q.\`discount_type\` ELSE so.\`discount_type\` END,
        so.\`discount_value\` = CASE WHEN (so.\`discount_value\` IS NULL OR so.\`discount_value\` = 0) THEN COALESCE(q.\`discount_value\`, 0) ELSE so.\`discount_value\` END,
        so.\`tax_amount\` = CASE WHEN (so.\`tax_amount\` IS NULL OR so.\`tax_amount\` = 0) THEN COALESCE(q.\`tax_amount\`, 0) ELSE so.\`tax_amount\` END
      WHERE (so.\`shipping_cost\` IS NULL OR so.\`shipping_cost\` = 0 OR so.\`certifications_charge\` IS NULL OR so.\`certifications_charge\` = 0 OR so.\`discount\` IS NULL OR so.\`discount\` = 0)
    `);
    console.log(`✅ Backfilled document-level charges & discounts from linked quotations. Rows affected: ${res5?.affectedRows ?? res5?.changedRows ?? 0}`);

    console.log("🎉 Backfill completed successfully!");
  } catch (err) {
    console.error("❌ Backfill failed:", err);
  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
    process.exit(0);
  }
}

runBackfill();
