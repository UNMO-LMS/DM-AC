import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { Routing } from "../entity/Routing";

export const ROUTING_COLOR_PALETTE_SIZE = 8;

export function defaultRoutingColorIndex(routingId: number): number {
  return Math.abs(routingId) % ROUTING_COLOR_PALETTE_SIZE;
}

export async function getOrAssignRoutingColorIndex(routingId: number): Promise<number> {
  const repo = AppDataSource.getRepository(Routing);
  const row = await repo.findOne({ where: { id: routingId } });
  if (!row) return defaultRoutingColorIndex(routingId);
  if (row.colorPaletteIndex != null && row.colorPaletteIndex >= 0) {
    return row.colorPaletteIndex % ROUTING_COLOR_PALETTE_SIZE;
  }
  const idx = defaultRoutingColorIndex(routingId);
  row.colorPaletteIndex = idx;
  await repo.save(row);
  return idx;
}

function pickNonClashing(avoid: Set<number>): number {
  for (let i = 0; i < ROUTING_COLOR_PALETTE_SIZE; i++) {
    if (!avoid.has(i)) return i;
  }
  return 0;
}

/** Adjacent ops in routing sequence must not share a palette index. */
export async function resolveRoutingSequenceColorCollisions(
  itemId: number,
  movedRoutingId?: number | null
): Promise<void> {
  const repo = AppDataSource.getRepository(Routing);
  const ops = await repo.find({
    where: { itemId },
    order: { operationSequence: "ASC" },
  });
  if (ops.length < 2) return;

  const indices = ops.map((op) => {
    if (op.colorPaletteIndex != null && op.colorPaletteIndex >= 0) {
      return op.colorPaletteIndex % ROUTING_COLOR_PALETTE_SIZE;
    }
    return defaultRoutingColorIndex(op.id);
  });

  const movedIdx = movedRoutingId ? ops.findIndex((o) => o.id === movedRoutingId) : -1;

  const fixAt = (i: number) => {
    const avoid = new Set<number>();
    if (i > 0) avoid.add(indices[i - 1]);
    if (i < indices.length - 1) avoid.add(indices[i + 1]);
    if (!avoid.has(indices[i])) return;
    indices[i] = pickNonClashing(avoid);
    ops[i].colorPaletteIndex = indices[i];
  };

  if (movedIdx >= 0) {
    fixAt(movedIdx);
  } else {
    for (let i = 0; i < ops.length; i++) fixAt(i);
  }

  await repo.save(ops.filter((o) => o.colorPaletteIndex != null));
}
