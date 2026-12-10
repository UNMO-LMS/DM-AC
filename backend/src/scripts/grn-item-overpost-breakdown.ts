/**
 * Read-only: GRN lines contributing to item 14 over-post estimate.
 */
import "dotenv/config";
import { AppDataSource } from "../config/data-source";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import { IsNull } from "typeorm";

const ITEM_ID = 14;

async function main() {
  await AppDataSource.initialize();
  try {
    const lines = await AppDataSource.getRepository(GoodsReceiptItem).find({
      where: { itemId: ITEM_ID },
      relations: ["goodsReceipt", "goodsReceipt.purchaseOrder"],
    });
    let totalOver = 0;
    console.log(`=== GRN lines for item ${ITEM_ID} where received > accepted ===\n`);
    for (const line of lines) {
      const po = line.goodsReceipt?.purchaseOrder;
      if (po?.customerId && !po?.vendorId) continue;
      if (line.ownershipSource === "blank_po_replacement") continue;
      const received = Number(line.receivedQty || 0);
      const accepted = Number(line.acceptedQty || 0);
      const over = Math.max(0, received - accepted);
      if (over <= 0) continue;
      totalOver += over;
      const grn = line.goodsReceipt;
      console.log(
        `GRN ${grn?.grnNumber ?? grn?.id} (PO ${po?.poNumber ?? po?.id}) line#${line.id}: received=${received}, accepted=${accepted}, over=${over}`
      );
    }
    console.log(`\nSum (received−accepted) for item ${ITEM_ID}: ${totalOver}`);
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
