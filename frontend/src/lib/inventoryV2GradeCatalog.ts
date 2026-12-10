import {
  RAW_MATERIAL_CATEGORY,
  type CatalogItem,
  type ItemInventorySnapshot,
} from "../types/item.types";
import { rawMaterialFormCatalogLabel } from "./rawMaterialCatalogName";

export type InventoryV2GradeHubMeta = {
  materialGrade: string;
  parentIds: number[];
  materialForms: string[];
  /** material_form → group parent item id */
  parentsByForm: Record<string, number>;
  /** Resolved cover for list avatar / grade detail (any form parent). */
  gradeCoverImage?: string | null;
};

export function isInventoryV2RawMaterialGroupParent(item: CatalogItem): boolean {
  if (String(item.inventory_category || "").trim() !== RAW_MATERIAL_CATEGORY) return false;
  if (item.parentItemId ?? item.parent_item_id) return false;
  return Boolean(item.is_group ?? item.isGroup);
}

function normGradeKey(grade: string): string {
  return String(grade || "").trim().toLowerCase();
}

/** Shared inventory avatar / detail cover for a material grade (lowest parent id wins ties). */
export function pickGradeCoverImage(
  rows: Array<{ id?: number; parentId?: number; itemImage?: string | null }>
): string | null {
  const ordered = [...rows].sort(
    (a, b) => (a.id ?? a.parentId ?? 0) - (b.id ?? b.parentId ?? 0)
  );
  for (const row of ordered) {
    const img = String(row.itemImage ?? "").trim();
    if (img) return img;
  }
  return null;
}

export function gradeMediaAnchorParentId(parentIds: number[]): number | null {
  if (!parentIds.length) return null;
  return [...parentIds].sort((a, b) => a - b)[0] ?? null;
}

function mergeInventory(rows: CatalogItem[]): ItemInventorySnapshot | undefined {
  const withInv = rows.filter((r) => r.inventory);
  if (!withInv.length) return rows[0]?.inventory;
  let quantityOnHand = 0;
  let quantityAvailable = 0;
  let quantityReserved = 0;
  let totalPieces = 0;
  let warehousePieces = 0;
  let freeIssuePieces = 0;
  for (const row of withInv) {
    const inv = row.inventory!;
    quantityOnHand += Number(inv.quantityOnHand ?? 0);
    quantityAvailable += Number(inv.quantityAvailable ?? 0);
    quantityReserved += Number(inv.quantityReserved ?? 0);
    totalPieces += Number(inv.totalPieces ?? inv.quantityOnHand ?? 0);
    warehousePieces += Number(inv.warehousePieces ?? 0);
    freeIssuePieces += Number(inv.freeIssuePieces ?? 0);
  }
  const base = withInv[0].inventory!;
  return {
    ...base,
    quantityOnHand,
    quantityAvailable,
    quantityReserved,
    totalPieces,
    warehousePieces,
    freeIssuePieces,
  };
}

/**
 * Inventory 2 list: one catalog row per raw-material grade (EN8), not per material form.
 */
export function aggregateInventoryV2CatalogByGrade(items: CatalogItem[]): CatalogItem[] {
  const rawParents = items.filter(isInventoryV2RawMaterialGroupParent);
  if (!rawParents.length) return items;

  const byGrade = new Map<string, CatalogItem[]>();
  for (const row of rawParents) {
    const grade = String(row.material_grade || row.itemName || "").trim();
    if (!grade) continue;
    const key = normGradeKey(grade);
    const bucket = byGrade.get(key) ?? [];
    bucket.push(row);
    byGrade.set(key, bucket);
  }

  if (!byGrade.size) return items;

  const consumedIds = new Set<number>();
  const aggregated: CatalogItem[] = [];

  for (const [, group] of byGrade) {
    if (group.length === 1) {
      const lone = group[0];
      const grade = String(lone.material_grade || lone.itemName || "").trim();
      const cover = pickGradeCoverImage([lone]);
      aggregated.push({
        ...lone,
        ...(grade
          ? {
              itemName: grade,
              material_grade: grade,
              itemImage: cover ?? lone.itemImage,
            }
          : { itemImage: cover ?? lone.itemImage }),
      });
      consumedIds.add(lone.id);
      continue;
    }

    const sorted = [...group].sort((a, b) => a.id - b.id);
    const anchor = sorted[0];
    const grade = String(anchor.material_grade || anchor.itemName || "").trim();
    const forms = sorted
      .map((p) => String(p.material_form || "").trim())
      .filter(Boolean)
      .sort();
    const parentsByForm: Record<string, number> = {};
    for (const p of sorted) {
      const form = String(p.material_form || "").trim();
      if (form) parentsByForm[form] = p.id;
    }
    const formLabels = forms.map((f) => rawMaterialFormCatalogLabel(f) || f);
    const subtitle = formLabels.join(" · ");

    const gradeCover = pickGradeCoverImage(sorted);

    aggregated.push({
      ...anchor,
      id: anchor.id,
      itemName: grade,
      material_grade: grade,
      material_form: undefined,
      itemSubtitle: subtitle,
      itemImage: gradeCover ?? anchor.itemImage,
      inventory: mergeInventory(sorted),
      v2GradeHub: {
        materialGrade: grade,
        parentIds: sorted.map((p) => p.id),
        materialForms: forms,
        parentsByForm,
        gradeCoverImage: gradeCover,
      },
    });
    for (const p of sorted) consumedIds.add(p.id);
  }

  const rest = items.filter((i) => !consumedIds.has(i.id));
  return [...aggregated, ...rest].sort((a, b) => a.id - b.id);
}
