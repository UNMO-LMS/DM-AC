/**
 * Read-only audit: POs marked Received while cumulative accepted < ordered on any line.
 *
 * Usage: npx ts-node --transpile-only src/scripts/grn-audit-received-open-acceptance.ts
 * Does NOT modify the database.
 */
import "dotenv/config";
import { AppDataSource } from "../config/data-source";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import {
  getCumulativeAcceptedByPoItem,
  normalizePoItemId,
} from "../services/grnReceivingMetrics.service";

async function main() {
  await AppDataSource.initialize();
  try {
    const poRepo = AppDataSource.getRepository(PurchaseOrder);
    const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
    const receivedPos = await poRepo.find({
      where: [{ status: "Received" }, { receivingStatus: "Received" }],
    });

    console.log("=== POs marked Received with accepted < ordered (read-only) ===\n");
    let hitCount = 0;

    for (const po of receivedPos) {
      const poItems = await poItemRepo.find({ where: { poId: po.id } });
      const cumulativeAccepted = await getCumulativeAcceptedByPoItem(po.id);
      const gaps: Array<{
        line: string;
        ordered: number;
        accepted: number;
        rejectedHint: number;
      }> = [];

      for (const pi of poItems) {
        const ordered = Number(pi.orderQuantity || 0);
        if (ordered <= 0) continue;
        const pid = normalizePoItemId(pi.id);
        const accepted = (pid != null ? cumulativeAccepted.get(pid) : undefined) ?? 0;
        if (accepted < ordered) {
          gaps.push({
            line: pi.itemDescription || pi.itemNumber || `PO item ${pi.id}`,
            ordered,
            accepted,
            rejectedHint: Math.max(0, ordered - accepted),
          });
        }
      }

      if (gaps.length === 0) continue;
      hitCount += 1;
      console.log(`PO ${po.poNumber || po.id} (id=${po.id}) status=${po.status}`);
      for (const g of gaps) {
        console.log(
          `  - ${g.line}: ordered=${g.ordered}, accepted=${g.accepted}, open=${g.rejectedHint}`
        );
      }
      console.log("");
    }

    if (hitCount === 0) {
      console.log("(No POs found with Received status and acceptance gaps.)");
    } else {
      console.log(`Total POs with gaps: ${hitCount}`);
    }
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
