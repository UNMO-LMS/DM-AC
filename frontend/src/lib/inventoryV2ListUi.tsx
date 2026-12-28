import React from "react";
import type { CatalogItem } from "../types/item.types";
import { resolveInventoryCategoryLabel } from "./itemFilters";
import { rawMaterialFormCatalogLabel } from "./rawMaterialCatalogName";

const poppins = "font-[Poppins,Inter,sans-serif]";

const pillBase =
  "inline-flex items-center justify-center h-5 px-2.5 rounded-[23px] leading-none text-center align-middle";

const materialFormPillBase =
  "inline-flex items-center justify-center min-h-[23px] px-2.5 rounded-[19px] text-[8px] font-medium leading-[17px] text-center align-middle";

export function getInventoryV2CategoryPillStyle(categoryLabel?: string): { bg: string; color: string } {
  const label = String(categoryLabel || "").trim();
  if (!label) {
    return { bg: "#EFEFEF", color: "#1F192F" };
  }
  return { bg: "#FFE4E4", color: "#A00000" };
}

/** Category pill used in list columns, with a leading dot (detail panel header). */
export function inventoryV2CategoryPillWithDot(categoryLabel: string | null | undefined): React.ReactNode {
  const label = String(categoryLabel || "").trim();
  if (!label) return null;
  const { bg, color } = getInventoryV2CategoryPillStyle(label);
  return (
    <span
      className={`inv-cat-pill ${pillBase} ${poppins} font-medium text-[9px] gap-1`}
      style={{ backgroundColor: bg, color }}
    >
      <span
        className="inline-block shrink-0 rounded-full"
        style={{ width: 4.8, height: 5, backgroundColor: color }}
        aria-hidden
      />
      {label}
    </span>
  );
}

/** All material forms for a catalog row (grade hub lists every form on the group). */
export function inventoryV2MaterialFormsForItem(item: CatalogItem): string[] {
  const forms: string[] = [];
  const seen = new Set<string>();

  const add = (raw: string) => {
    const trimmed = String(raw || "").trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    forms.push(trimmed);
  };

  if (item.v2GradeHub?.materialForms?.length) {
    for (const form of item.v2GradeHub.materialForms) {
      add(String(form));
    }
  }
  add(String(item.material_form || ""));
  return forms;
}

export function inventoryV2MaterialFormPill(materialForm: string | null | undefined): React.ReactNode {
  const raw = String(materialForm || "").trim();
  if (!raw) return null;
  const label = rawMaterialFormCatalogLabel(raw) || raw;

  let bg = "#DEFFEC";
  let color = "#27AE60";
  const key = raw.toLowerCase();
  if (key === "hollow bar") {
    bg = "#FFF3D6";
    color = "#795500";
  } else if (key === "block" || label === "Billet") {
    bg = "#F7E1FD";
    color = "#5C1B6F";
  } else if (key === "sheet") {
    bg = "#FDE1E2";
    color = "#CF2727";
  } else if (key === "hex") {
    bg = "#FFDBF2";
    color = "#9A2D72";
  }

  const minW = label === "Billet" || label === "Hex" ? "min-w-[45px]" : "min-w-[67px]";

  return (
    <span
      className={`${materialFormPillBase} ${poppins} ${minW}`}
      style={{ backgroundColor: bg, color }}
    >
      {label}
    </span>
  );
}

export function inventoryV2TypePill(itemType: string | null | undefined): React.ReactNode {
  const t = String(itemType || "").trim() || "—";
  if (t === "—") return <span className="text-gray-400">—</span>;

  let bg = "#EFEFEF";
  let color = "#1F192F";
  if (t === "Make Sell" || t === "Make") {
    bg = "#FED2D3";
    color = "#A00000";
  } else if (t === "Make Only") {
    bg = "#FFD8FE";
    color = "#730871";
  } else if (t === "Buy Sell" || t === "Buy Only" || t === "Buy Lot Tracked") {
    bg = "#DAECFF";
    color = "#0E57A4";
  }

  return (
    <span
      className={`item-type-pill ${pillBase} ${poppins} font-medium text-[11px]`}
      style={{ backgroundColor: bg, color }}
    >
      {t}
    </span>
  );
}

export function inventoryV2CategoryPill(categoryLabel: string | null | undefined): React.ReactNode {
  const label = String(categoryLabel || "").trim();
  if (!label) return <span className="text-gray-400">—</span>;

  const { bg, color } = getInventoryV2CategoryPillStyle(label);

  return (
    <span
      className={`inv-cat-pill ${pillBase} ${poppins} font-medium text-[9px]`}
      style={{ backgroundColor: bg, color }}
    >
      {label}
    </span>
  );
}

export function inventoryV2CategoryPillForItem(item: CatalogItem): React.ReactNode {
  return inventoryV2CategoryPill(resolveInventoryCategoryLabel(item));
}

type InventoryQtyProps = {
  onHand: number;
  reserved: number;
  available: number;
  unit: string;
  showLow?: boolean;
  minStock?: number;
};

export function InventoryV2QuantityCell({
  onHand,
  reserved,
  available,
  unit,
  showLow,
  minStock,
}: InventoryQtyProps) {
  const uom = unit || "Pieces";
  return (
    <div className={`flex flex-col items-center justify-center text-center ${poppins}`}>
      <span className="font-medium text-[13px] text-black leading-none">
        {onHand}{" "}
        <span className="font-medium text-[10px] text-black">{/^(piece|meter)s?$/i.test(uom) ? uom.replace(/s$/i, "") + (Number(onHand) === 1 ? "" : "s") : uom}</span>
      </span>
      <div className="flex items-center justify-center gap-1 mt-0.5 font-medium text-[9px] leading-none text-[#27AE60]">
        <span title="Reserved for active Sales Orders">Res: {reserved}</span>
        <span className="text-[#27AE60]/40">·</span>
        <span title="Available uncommitted stock">Avail: {available}</span>
      </div>
      {showLow && (
        <span
          className="text-[9px] font-bold text-red-500 mt-0.5"
          title={`Available ${available} is below minimum ${minStock ?? 0}`}
        >
          ⚠ Low
        </span>
      )}
    </div>
  );
}

/** Total pieces for catalog display: reserved + available (matches Items list), with legacy fallbacks. */
export function catalogItemOnHandTotal(item: CatalogItem): number {
  const inv = item.inventory;
  if (!inv) return 0;
  const reserved = Number(inv.quantityReserved ?? 0);
  const available = Number(inv.quantityAvailable ?? 0);
  const fromResAvail = reserved + available;
  if (fromResAvail > 0) return fromResAvail;
  return Number(inv.totalPieces ?? inv.quantityOnHand ?? 0);
}

export function inventoryV2AvailableValue(
  item: CatalogItem,
  piecesView: "all" | "warehouse" | "free_issue"
): number {
  if (piecesView === "warehouse") return item.inventory?.warehousePieces ?? 0;
  if (piecesView === "free_issue") return item.inventory?.freeIssuePieces ?? 0;
  const inv = item.inventory;
  if (inv?.quantityAvailable != null && inv.quantityAvailable !== undefined) {
    return Number(inv.quantityAvailable) || 0;
  }
  return catalogItemOnHandTotal(item);
}

export function inventoryV2OnHandValue(
  item: CatalogItem,
  piecesView: "all" | "warehouse" | "free_issue"
): number {
  if (piecesView === "warehouse") return item.inventory?.warehousePieces ?? 0;
  if (piecesView === "free_issue") return item.inventory?.freeIssuePieces ?? 0;
  return catalogItemOnHandTotal(item);
}
