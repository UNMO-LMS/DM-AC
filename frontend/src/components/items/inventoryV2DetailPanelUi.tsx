import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import React from "react";
import { RAW_MATERIAL_CATEGORY, type CatalogItem } from "../../types/item.types";
import { resolveInventoryCategoryLabel } from "../../lib/itemFilters";
import {
  inventoryV2CategoryPillWithDot,
  inventoryV2MaterialFormPill,
  inventoryV2MaterialFormsForItem,
} from "../../lib/inventoryV2ListUi";
import { getItemImageSrc, type ItemSummaryPreview } from "../../lib/itemDetailUtils";
import { PdfThumbnail } from "../shared/PdfThumbnail";

export const inv2DetailPoppins = "font-[Poppins,Inter,sans-serif]";

export function InventoryV2DetailHeaderMeta({ item }: { item: CatalogItem }) {
  const category = resolveInventoryCategoryLabel(item) || "";
  if (!category) return null;

  const materialForms =
    category === RAW_MATERIAL_CATEGORY ? inventoryV2MaterialFormsForItem(item) : [];

  return (
    <div className={`flex flex-wrap items-center gap-2 mt-2 ${inv2DetailPoppins}`}>
      {inventoryV2CategoryPillWithDot(category)}
      {materialForms.map((form) => (
        <React.Fragment key={form}>{inventoryV2MaterialFormPill(form)}</React.Fragment>
      ))}
    </div>
  );
}

const supplyTableHeadClass = `${inv2DetailPoppins} text-[11px] font-semibold uppercase tracking-wide text-[#858585]`;

export function CatalogV2SupplyTableHead({
  columns,
  sort,
  onSort,
}: {
  sort?: { key: string; dir: "asc" | "desc" } | null;
  onSort?: (key: string) => void;
  columns: { key: string; label: string; className?: string }[];
}) {
  return (
    <thead className="sticky top-0 z-10">
      <tr
        className="h-[30px] bg-[#F7F7F7] border border-[#E8E8E8] rounded-t-[10px] overflow-hidden"
      >
        {columns.map((col, idx) => (
          <th
            key={col.key}
            className={`${supplyTableHeadClass} text-left px-3 py-1.5 border-b border-[#E8E8E8] ${
              col.className || ""
            } ${idx === 0 ? "rounded-tl-[10px]" : ""} ${
              idx === columns.length - 1 ? "rounded-tr-[10px]" : ""
            }`}
          >
            {onSort ? (
              <button type="button" className="th-sort" onClick={() => onSort(col.key)}>
                {col.label}
                {sort?.key !== col.key ? (
                  <ArrowUpDown size={11} className="opacity-40" />
                ) : sort.dir === "asc" ? (
                  <ArrowUp size={12} />
                ) : (
                  <ArrowDown size={12} />
                )}
              </button>
            ) : (
              col.label
            )}
          </th>
        ))}
      </tr>
    </thead>
  );
}

export function CatalogV2SupplyEmptyState({
  iconSrc,
  message,
}: {
  iconSrc: string;
  message: string;
}) {
  return (
    <div className={`flex flex-col items-center justify-center py-10 px-4 ${inv2DetailPoppins}`}>
      <img src={iconSrc} alt="" className="w-[31px] h-[31px] mb-3 opacity-80" />
      <p className="text-[12px] font-medium leading-snug text-center text-[#858585] max-w-[280px]">
        {message}
      </p>
    </div>
  );
}

type TabDef = { id: string; label: string };

export function CatalogV2DetailTabBar({
  tabs,
  activeId,
  onChange,
}: {
  tabs: TabDef[];
  activeId: string;
  onChange: (id: string) => void;
}) {
  return (
    <div
      className={`flex h-9 w-full items-stretch rounded-[10px] border border-[#D8D8D8] bg-[#F1F1F1] p-0.5 gap-0.5 ${inv2DetailPoppins}`}
      role="tablist"
    >
      {tabs.map((t) => {
        const active = t.id === activeId;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={`flex-1 min-w-0 rounded-[8px] text-[14px] font-medium leading-none text-center transition-colors ${
              active
                ? "bg-[#A00000] text-white shadow-[inset_0_0_13px_3px_#EE0505]"
                : "text-[#858585] bg-transparent hover:text-[#6B6B6B]"
            }`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

type InfoRow = { label: string; value: React.ReactNode };

export function CatalogV2DetailInfoCard({
  title,
  icon,
  rows,
}: {
  title: string;
  icon: React.ReactNode;
  rows: InfoRow[];
}) {
  return (
    <div data-info-card className={`w-full ${inv2DetailPoppins}`}>
      <div
        className="flex items-center gap-3 min-h-[60px] px-4 py-3 bg-white border border-[#DADADA] border-b-0 border-t-[#A00000] rounded-t-[11px]"
      >
        <div
          className="flex h-[35px] w-[37px] shrink-0 items-center justify-center rounded-[10px] bg-[#FFEAEA] text-[#363636]"
        >
          {icon}
        </div>
        <span className="text-[14px] font-semibold leading-none text-[#A00000]">{title}</span>
      </div>
      <div className="rounded-b-[11px] border border-[#DADADA] border-t-0 bg-white">
        {rows.map((row) => (
          <div
            key={row.label} data-row={row.label} data-value={typeof row.value === "string" ? row.value : undefined}
            className="flex items-start justify-between gap-4 px-4 py-3 border-b border-[#DADADA]/60 last:border-b-0"
          >
            <span className="shrink-0 text-[12px] font-semibold leading-none text-[#858585]">
              {row.label}
            </span>
            <span className="text-right text-[12px] font-medium leading-none text-[#363636] min-w-0 break-words">
              {row.value ?? "—"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CatalogV2ViewDetailsButton({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`flex w-full items-center justify-center rounded-[10px] bg-[#A00000] px-4 py-2.5 text-[14px] font-semibold leading-none text-white shadow-[inset_0_0_13px_3px_#EE050540] hover:bg-[#8A0000] transition-colors ${inv2DetailPoppins}`}
    >
      View Details
    </a>
  );
}

export function CatalogV2DetailAvatar({
  label,
  imageSrc,
  preview,
  pdfUrl,
  cadThumbnailUrl,
  sizeClass = "w-12 h-12",
}: {
  label: string;
  imageSrc?: string | null;
  preview?: ItemSummaryPreview | null;
  pdfUrl?: string | null;
  cadThumbnailUrl?: string | null;
  sizeClass?: string;
}) {
  const initials = label.slice(0, 2).toUpperCase() || "—";
  const resolvedImg =
    (preview?.variant === "image" ? getItemImageSrc(preview.path) || preview.path : null) ||
    imageSrc ||
    cadThumbnailUrl;

  if (resolvedImg) {
    return (
      <img
        src={resolvedImg}
        alt=""
        className={`${sizeClass} shrink-0 rounded-lg border border-[#A00000] object-cover bg-[#F7F8FA]`}
      />
    );
  }

  const resolvedPdf = preview?.variant === "pdf" ? preview.path : pdfUrl;
  if (resolvedPdf) {
    return (
      <div
        className={`${sizeClass} shrink-0 rounded-lg border border-[#A00000] bg-[#F7F8FA] flex items-center justify-center overflow-hidden`}
      >
        <PdfThumbnail url={resolvedPdf} width={48} height={48} fit="cover" className="w-full h-full" />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} shrink-0 rounded-lg border border-[#A00000] bg-[#F7F8FA] flex items-center justify-center overflow-hidden`}
    >
      <span className="text-sm font-bold text-[#858585]">{initials}</span>
    </div>
  );
}
