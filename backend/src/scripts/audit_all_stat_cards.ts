import { AppDataSource } from "../config/data-source";

async function main() {
  try {
    await AppDataSource.initialize();

    console.log("=== RFQ STATUS BREAKDOWN ===");
    const rfqBreakdown = await AppDataSource.query(
      "SELECT COALESCE(status,'Unknown') s, COUNT(*) c FROM rfqs GROUP BY s"
    );
    console.log(rfqBreakdown);

    console.log("\n=== PO STATUS BREAKDOWN ===");
    const poBreakdown = await AppDataSource.query(
      "SELECT COALESCE(status,'Unknown') s, COUNT(*) c FROM purchase_orders GROUP BY s"
    );
    console.log(poBreakdown);

    console.log("\n=== SO STATUS BREAKDOWN ===");
    const soBreakdown = await AppDataSource.query(
      "SELECT COALESCE(status,'Unknown') s, COUNT(*) c FROM sales_orders GROUP BY s"
    );
    console.log(soBreakdown);

    console.log("\n=== LOW STOCK BREAKDOWN ===");
    const [lowStockQuery] = await AppDataSource.query(
      `SELECT COUNT(DISTINCT i.id) c
         FROM items i
         LEFT JOIN item_inventory inv ON inv.item_id = i.id
        WHERE LOWER(COALESCE(i.status, '')) NOT IN ('archived', 'deleted', 'inactive')
          AND (
            (i.minimum_stock_level IS NOT NULL AND i.minimum_stock_level > 0 AND COALESCE(inv.quantity_on_hand, 0) < i.minimum_stock_level)
            OR (COALESCE(i.minimum_stock_level, 0) = 0 AND COALESCE(inv.quantity_available, 0) <= 5)
          )`
    );
    console.log("Low stock count:", lowStockQuery.c);

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

main();
