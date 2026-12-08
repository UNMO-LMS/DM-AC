/**
 * Fix duplicate grn_number values within the same PO (historical data).
 * Keeps the oldest GRN per (poId, grnNumber); renames newer ones with -R2, -R3, ...
 *
 * Usage: npx ts-node scripts/dedupe-grn-numbers.ts
 */
import "dotenv/config";
import { AppDataSource } from "../src/config/data-source";
import { GoodsReceipt } from "../src/entity/GoodsReceipt";

async function main() {
  await AppDataSource.initialize();
  const repo = AppDataSource.getRepository(GoodsReceipt);
  try {
    const all = await repo.find({ order: { poId: "ASC", grnNumber: "ASC", id: "ASC" } });
    const seenFirst = new Map<string, number>();
    let renamed = 0;
    for (const g of all) {
      const key = `${g.poId}::${g.grnNumber}`;
      const firstId = seenFirst.get(key);
      if (firstId === undefined) {
        seenFirst.set(key, g.id);
        continue;
      }
      const base = g.grnNumber;
      let seq = 1;
      let candidate: string;
      do {
        candidate = `${base}-R${seq}`;
        seq += 1;
      } while (
        (await repo.findOne({ where: { poId: g.poId, grnNumber: candidate } })) != null
      );
      g.grnNumber = candidate;
      await repo.save(g);
      renamed += 1;
      console.log(`GRN id ${g.id} on PO ${g.poId} renamed to ${candidate}`);
    }
    console.log(renamed ? `Done. Renamed ${renamed} receipt(s).` : "No duplicates found.");
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
