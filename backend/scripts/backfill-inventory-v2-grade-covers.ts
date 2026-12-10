/**
 * Backfill Inventory 2 list avatars:
 * 1) Raw material grades — one cover shared across all material-form group parents.
 * 2) Other inventory_v2_listed rows — set itemImage from first image attachment when missing.
 *
 * Usage (from backend/):
 *   npx ts-node scripts/backfill-inventory-v2-grade-covers.ts
 *   DRY_RUN=1 npx ts-node scripts/backfill-inventory-v2-grade-covers.ts
 */
import "dotenv/config";
import { AppDataSource } from "../src/config/data-source";
import { Item } from "../src/entity/Item";
import { RAW_MATERIAL_CATEGORY } from "../src/constants/inventoryCategories";

const DRY_RUN = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true";

function normGrade(grade: string): string {
  return String(grade || "").trim().toLowerCase();
}

function parseAttachmentPaths(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((a) => {
        if (typeof a === "string") return a.trim();
        if (a && typeof a === "object" && "path" in a) return String((a as { path?: string }).path || "").trim();
        return "";
      })
      .filter(Boolean);
  }
  if (typeof raw === "string") {
    const s = raw.trim();
    if (!s) return [];
    try {
      if (s.startsWith("[") || s.startsWith("{")) {
        const parsed = JSON.parse(s);
        return parseAttachmentPaths(parsed);
      }
    } catch {
      /* plain path */
    }
    if (s.includes(",")) return s.split(",").map((x) => x.trim()).filter(Boolean);
    return [s];
  }
  return [];
}

function isImagePath(path: string): boolean {
  const p = path.toLowerCase().split("?")[0];
  return /\.(png|jpe?g|gif|webp|bmp|svg|avif)$/i.test(p);
}

function pickCoverFromParents(parents: Item[]): string | null {
  const ordered = [...parents].sort((a, b) => a.id - b.id);
  for (const row of ordered) {
    const img = String(row.itemImage || "").trim();
    if (img && isImagePath(img)) return img;
    for (const path of parseAttachmentPaths(row.attachments)) {
      if (isImagePath(path)) return path.startsWith("/") ? path : `/${path.replace(/^\/+/, "")}`;
    }
  }
  return null;
}

function resolveAvatarFromItem(row: Item): string | null {
  const existing = String(row.itemImage || "").trim();
  if (existing && isImagePath(existing)) return existing;
  for (const path of parseAttachmentPaths(row.attachments)) {
    if (isImagePath(path)) return path.startsWith("/") ? path : `/${path.replace(/^\/+/, "")}`;
  }
  return null;
}

async function main() {
  await AppDataSource.initialize();
  const itemRepo = AppDataSource.getRepository(Item);

  const inv2Rows = await itemRepo.find({
    where: { inventoryV2Listed: true },
  });
  console.log(`Inventory v2 listed items: ${inv2Rows.length}`);
  if (DRY_RUN) console.log("(DRY_RUN — no writes)\n");

  const rawParents = inv2Rows.filter(
    (i) =>
      String(i.inventory_category || "").trim() === RAW_MATERIAL_CATEGORY &&
      i.isGroup &&
      !i.parentItemId
  );

  const byGrade = new Map<string, Item[]>();
  for (const p of rawParents) {
    const grade = normGrade(p.material_grade || p.itemName || "");
    if (!grade) continue;
    const bucket = byGrade.get(grade) ?? [];
    bucket.push(p);
    byGrade.set(grade, bucket);
  }

  let gradeSynced = 0;
  let gradeSkipped = 0;

  for (const [gradeKey, parents] of byGrade) {
    if (parents.length === 0) continue;
    const cover = pickCoverFromParents(parents);
    if (!cover) {
      gradeSkipped++;
      console.log(`  [grade] ${gradeKey}: no image found (${parents.length} parent(s))`);
      continue;
    }
    const toUpdate = parents.filter((p) => String(p.itemImage || "").trim() !== cover);
    if (!toUpdate.length) {
      gradeSkipped++;
      continue;
    }
    console.log(
      `  [grade] ${gradeKey}: sync cover to ${toUpdate.length}/${parents.length} parent(s) -> ${cover}`
    );
    if (!DRY_RUN) {
      for (const p of toUpdate) {
        await itemRepo.update(p.id, { itemImage: cover });
      }
    }
    gradeSynced += toUpdate.length;
  }

  let itemBackfilled = 0;
  let itemSkipped = 0;

  const otherInv2 = inv2Rows.filter(
    (i) =>
      !(
        String(i.inventory_category || "").trim() === RAW_MATERIAL_CATEGORY &&
        i.isGroup &&
        !i.parentItemId
      )
  );

  for (const row of otherInv2) {
    if (row.parentItemId) {
      itemSkipped++;
      continue;
    }
    const current = String(row.itemImage || "").trim();
    if (current && isImagePath(current)) {
      itemSkipped++;
      continue;
    }
    const cover = resolveAvatarFromItem(row);
    if (!cover) {
      itemSkipped++;
      continue;
    }
    console.log(`  [item] #${row.id} ${row.itemName || row.itemId}: itemImage -> ${cover}`);
    if (!DRY_RUN) {
      await itemRepo.update(row.id, { itemImage: cover });
    }
    itemBackfilled++;
  }

  console.log("\nDone.");
  console.log(`  Grade parent rows updated: ${gradeSynced}`);
  console.log(`  Other inv2 rows backfilled: ${itemBackfilled}`);
  console.log(`  Skipped: ${gradeSkipped} grade groups, ${itemSkipped} items`);

  await AppDataSource.destroy();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
