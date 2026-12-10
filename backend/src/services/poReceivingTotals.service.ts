import { AppDataSource } from "../config/data-source";
import { GoodsReceipt } from "../entity/GoodsReceipt";

/** Sum received qty per PO line across all GRNs for a purchase order. */
export async function getCumulativeReceivedByPoItem(
  poId: number,
  excludeGrnId?: number
): Promise<Map<number, number>> {
  const grns = await AppDataSource.getRepository(GoodsReceipt).find({
    where: { poId },
    relations: ["items"],
    order: { createdAt: "ASC" },
  });
  const map = new Map<number, number>();
  for (const grn of grns) {
    if (excludeGrnId && grn.id === excludeGrnId) continue;
    for (const it of grn.items || []) {
      const pid = it.poItemId != null ? Number(it.poItemId) : NaN;
      if (!Number.isFinite(pid)) continue;
      const qty = Number(it.receivedQty ?? 0);
      map.set(pid, (map.get(pid) ?? 0) + qty);
    }
  }
  return map;
}
