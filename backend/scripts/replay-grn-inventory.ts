/**
 * Replays one or more historical GRNs into inventory.
 *
 * Use this only for older receipts that were saved before the inventory fix
 * and never increased on-hand quantity.
 *
 * Usage:
 *   npx ts-node scripts/replay-grn-inventory.ts <grnId> [grnId...]
 * Example:
 *   npx ts-node scripts/replay-grn-inventory.ts 2 5
 */
import "dotenv/config";
import { AppDataSource } from "../src/config/data-source";
import { GoodsReceipt } from "../src/entity/GoodsReceipt";
import { InventoryService } from "../src/services/InventoryService";

function normalizePoItemId(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

async function getCumulativeReceivedByPoItem(poId: number, excludeGrnId?: number): Promise<Map<number, number>> {
  const grnRepo = AppDataSource.getRepository(GoodsReceipt);
  const grns = await grnRepo.find({
    where: { poId },
    relations: ["items"],
    order: { createdAt: "ASC" },
  });
  const map = new Map<number, number>();
  for (const grn of grns) {
    if (excludeGrnId != null && grn.id === excludeGrnId) continue;
    for (const it of grn.items || []) {
      const pid = normalizePoItemId(it.poItemId ?? (it as any).po_item_id);
      if (pid == null) continue;
      const qty = Number(it.receivedQty ?? (it as any).received_qty ?? 0);
      map.set(pid, (map.get(pid) ?? 0) + qty);
    }
  }
  return map;
}

async function replayOne(grnId: number): Promise<void> {
  const grnRepo = AppDataSource.getRepository(GoodsReceipt);
  const grn = await grnRepo.findOne({ where: { id: grnId }, relations: ["items"] });
  if (!grn) {
    console.warn(`GRN ${grnId} not found; skipping.`);
    return;
  }
  const previousReceivedByPoItem = await getCumulativeReceivedByPoItem(grn.poId, grn.id);
  await AppDataSource.transaction(async (tx) => {
    await InventoryService.receivePurchaseOrderFromGrn(
      tx,
      grn.poId,
      grn,
      previousReceivedByPoItem,
      "create"
    );
  });
  console.log(`Replayed GRN ${grn.id} (${grn.grnNumber}) into inventory.`);
}

async function main() {
  const grnIds = process.argv
    .slice(2)
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0);

  if (!grnIds.length) {
    console.error("Usage: npx ts-node scripts/replay-grn-inventory.ts <grnId> [grnId...]");
    process.exit(1);
  }

  await AppDataSource.initialize();
  try {
    for (const grnId of grnIds) {
      await replayOne(grnId);
    }
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
