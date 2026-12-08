/**
 * DRY-RUN (default): prints planned group_key / size_key rewrites and parent merges.
 * Apply: INVENTORY_V2_KEY_MIGRATION_APPLY=1 (requires fresh DB backup; runs in one transaction).
 *
 * Usage: npx ts-node --transpile-only src/scripts/inventoryV2GroupKeyMigrationDryRun.ts
 */
import "dotenv/config";
import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import {
  buildGroupKey,
  buildSizeKey,
  buildSizeLabel,
  type RawMaterialDims,
} from "../utils/inventoryV2GroupKeys";
import { RAW_MATERIAL_CATEGORY, parseRawMaterialForm } from "../constants/inventoryCategories";

function dimsFromItem(row: Item): RawMaterialDims | null {
  const form = parseRawMaterialForm(row.material_form);
  if (!form || !row.material_grade) return null;
  return {
    material_form: form,
    material_grade: row.material_grade,
    outer_diameter: row.outer_diameter,
    inner_diameter: row.inner_diameter,
    stock_length: row.stock_length,
    section_profile: row.section_profile,
    thickness: row.thickness,
    width: row.width,
    length: row.length,
    height: row.height,
  };
}

async function main() {
  const apply = process.env.INVENTORY_V2_KEY_MIGRATION_APPLY === "1";
  await AppDataSource.initialize();
  const repo = AppDataSource.getRepository(Item);

  const parents = await repo.find({
    where: { isGroup: true, inventory_category: RAW_MATERIAL_CATEGORY },
    order: { id: "ASC" },
  });
  const sizes = await repo.find({
    where: { isGroup: false, inventory_category: RAW_MATERIAL_CATEGORY },
    order: { id: "ASC" },
  });
  const sizeChildren = sizes.filter((s) => s.parentItemId != null);

  console.log("=== Inventory v2 group_key migration", apply ? "APPLY" : "DRY-RUN", "===\n");
  console.log("Parents before:", parents.length);
  console.log("Size children before:", sizeChildren.length);

  type ParentPlan = {
    id: number;
    oldKey: string | null;
    newKey: string;
    itemName: string | null;
  };
  const parentPlans: ParentPlan[] = [];
  for (const p of parents) {
    const dims = dimsFromItem(p);
    if (!dims) continue;
    parentPlans.push({
      id: p.id,
      oldKey: p.groupKey,
      newKey: buildGroupKey(dims),
      itemName: p.itemName,
    });
  }

  const mergeMap = new Map<string, number[]>();
  for (const plan of parentPlans) {
    const list = mergeMap.get(plan.newKey) || [];
    list.push(plan.id);
    mergeMap.set(plan.newKey, list);
  }
  const merges = [...mergeMap.entries()].filter(([, ids]) => ids.length > 1);

  console.log("\nParent group_key changes:", parentPlans.filter((p) => p.oldKey !== p.newKey).length);
  console.log("Parent merge groups (same new key):", merges.length);
  for (const [key, ids] of merges) {
    console.log(`  ${key} → keep parent ${Math.min(...ids)}, merge/archive: ${ids.filter((id) => id !== Math.min(...ids)).join(", ")}`);
  }

  let sizeKeyChanges = 0;
  for (const s of sizeChildren) {
    const dims = dimsFromItem(s);
    if (!dims) continue;
    const newKey = buildSizeKey(dims);
    const newLabel = buildSizeLabel(dims);
    if (s.sizeKey !== newKey || s.sizeLabel !== newLabel) {
      sizeKeyChanges++;
      if (sizeKeyChanges <= 15) {
        console.log(`\nSize ${s.id}: ${s.sizeKey} → ${newKey}`);
        console.log(`  label: ${s.sizeLabel} → ${newLabel}`);
      }
    }
  }
  if (sizeKeyChanges > 15) console.log(`\n... and ${sizeKeyChanges - 15} more size rows`);

  console.log("\nSize rows needing size_key/label rewrite:", sizeKeyChanges);

  if (!apply) {
    console.log("\nNo writes (dry-run). Set INVENTORY_V2_KEY_MIGRATION_APPLY=1 to apply after backup.");
    await AppDataSource.destroy();
    return;
  }

  await AppDataSource.transaction(async (manager) => {
    const itemRepo = manager.getRepository(Item);
    const canonicalParentByKey = new Map<string, number>();

    for (const plan of parentPlans.sort((a, b) => a.id - b.id)) {
      const canonical = canonicalParentByKey.get(plan.newKey);
      if (canonical == null) {
        canonicalParentByKey.set(plan.newKey, plan.id);
        await itemRepo.update(plan.id, { groupKey: plan.newKey });
      } else if (plan.id !== canonical) {
        await itemRepo.update(
          { parentItemId: plan.id },
          { parentItemId: canonical, groupKey: plan.newKey }
        );
        await itemRepo.update(plan.id, { status: "Archived", groupKey: plan.newKey });
      }
    }

    for (const s of sizeChildren) {
      const dims = dimsFromItem(s);
      if (!dims) continue;
      const newGroupKey = buildGroupKey(dims);
      const canonicalParent = canonicalParentByKey.get(newGroupKey);
      await itemRepo.update(s.id, {
        sizeKey: buildSizeKey(dims),
        sizeLabel: buildSizeLabel(dims),
        groupKey: newGroupKey,
        ...(canonicalParent && s.parentItemId !== canonicalParent
          ? { parentItemId: canonicalParent }
          : {}),
      });
    }
  });

  console.log("\nApplied in transaction.");
  await AppDataSource.destroy();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
