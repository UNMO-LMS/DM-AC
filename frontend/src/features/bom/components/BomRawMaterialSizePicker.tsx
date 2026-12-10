import React, { useEffect, useRef, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { inventoryV2GroupService } from "../../../api/inventoryV2GroupService";
import { itemService } from "../../../api/itemService";
import {
  ASSEMBLIES_COMPONENT_CATEGORY,
  CONSUMABLES_HARDWARE_CATEGORY,
  INVENTORY_CATEGORIES,
  RAW_MATERIAL_CATEGORY,
  RAW_MATERIAL_FORMS,
  TOOLING_CATEGORY,
  type CatalogItem,
  type InventoryCategory,
} from "../../../types/item.types";
import { getItemImageSrc, isImagePathNormalized } from "../../../lib/itemDetailUtils";
import { inv2FieldSelectClass } from "../../../pages/inventory-v2/inventoryV2Ui";
import { AttachmentPreview } from "../../../components/shared/AttachmentPreview";
import { rawMaterialFormOptionLabel } from "../../../components/items/createItemModalV2.logic";
import summaryIcon from "../../../assets/inventory/summary.svg";
import sizesIcon from "../../../assets/inventory/sizes.svg";
import { inv2LockedFieldClass, inv2TableActionButtonClass } from "../../../pages/inventory-v2/inventoryV2Ui";

const bomTabLabelActive = "block text-[13px] font-semibold text-[#1F192F] mb-1.5";
const bomTabLabelMuted = "block text-[13px] font-semibold text-[#9CA3AF] mb-1.5";
const bomTabChevron =
  "appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20width%3D%2220%22%20height%3D%2220%22%20viewBox%3D%220%200%2020%2020%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cpath%20d%3D%22M5%207.5L10%2012.5L15%207.5%22%20stroke%3D%22%236B7280%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E')] bg-[length:20px_20px] bg-[right_12px_center] bg-no-repeat pr-10";
const bomTabFieldShell =
  "w-full min-h-[47px] px-4 py-2.5 text-sm rounded-[12px] border border-[#E4E4E4] text-[#1F192F]";
const bomTabSelectActive = `${bomTabFieldShell} bg-white ${bomTabChevron} focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none`;
const bomTabSelectLocked = `${bomTabFieldShell} bg-[#C9C9C9] text-[#6B7280] cursor-not-allowed ${bomTabChevron}`;
const bomTabInputActive = `${bomTabFieldShell} bg-white focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none`;
const bomTabInputLocked = `${bomTabFieldShell} bg-[#C9C9C9] text-[#6B7280] cursor-not-allowed`;

type RawMaterialParentHit = Awaited<
  ReturnType<typeof inventoryV2GroupService.searchMaterialGroupParents>
>[number];

type SizeDetailRow = {
  id: number;
  onHand: number;
  outerDiameter: string;
  innerDiameter: string;
  stockLength: string;
  thickness: string;
  width: string;
  length: string;
  height: string;
  sectionProfile: string;
  toolingLength: string;
  toolingDiameter: string;
  toolingRadius: string;
};

type GroupParentHit = {
  parentId: number;
  displayName: string;
  sizeCount: number;
  secondary?: string | null;
  itemImage?: string | null;
};

function CatalogSearchHitThumb({ itemImage }: { itemImage?: string | null }) {
  const src = itemImage ? getItemImageSrc(itemImage) : null;
  return (
    <div
      className="w-10 h-10 shrink-0 rounded-md overflow-hidden bg-[#EFEFEF] border border-[#E8E8E8] flex items-center justify-center"
      aria-hidden
    >
      {src ? (
        isImagePathNormalized(itemImage) ? (
          <img src={src} alt="" className="w-full h-full object-cover" />
        ) : (
          <AttachmentPreview
            path={src}
            showName={false}
            compact
            thumbnailClassName="w-10 h-10 rounded-md"
            showHoverPreview={false}
          />
        )
      ) : (
        <div className="w-4 h-4 rounded bg-[#D1D5DB]" />
      )}
    </div>
  );
}

type DirectCatalogHit = Awaited<
  ReturnType<typeof inventoryV2GroupService.searchStandaloneCatalogItems>
>[number];

type Props = {
  onSelect: (item: CatalogItem) => void;
  disabled?: boolean;
  onInventoryCategoryChange?: (category: InventoryCategory | "") => void;
  /** Omit outer card chrome when nested inside BOM tab section. */
  embedded?: boolean;
  /** Figma BOM tab: gray panel, Select Category + Search Item row. */
  bomTabLayout?: boolean;
  /** Quotation BOM & Routing overlay drawer (single column, compact). */
  quotationDrawerLayout?: boolean;
};

function formatDim(value: unknown): string {
  if (value == null || value === "") return "";
  const n = Number(value);
  if (Number.isFinite(n)) return Number.isInteger(n) ? String(n) : String(n);
  return String(value).trim();
}

function parentSecondaryLine(form: string, p: RawMaterialParentHit): string | null {
  if (form === "Hollow Bar" && p.outer_diameter != null) {
    const id = p.inner_diameter != null ? ` · ID ${p.inner_diameter} mm` : "";
    return `Ø ${p.outer_diameter} mm${id}`;
  }
  if (form === "Hex" && p.section_profile != null) {
    return `A/F ${p.section_profile} mm`;
  }
  if (form === "Sheet" && p.thickness) {
    return `Thickness ${p.thickness} mm`;
  }
  return null;
}

function variationLabel(count: number): string {
  if (count <= 0) return "No sizes";
  if (count === 1) return "1 variation";
  return `${count} variations`;
}

function formatSizeDisplay(value: string): string {
  const t = value.trim();
  if (!t) return "";
  const n = Number(t);
  if (Number.isFinite(n)) return n.toFixed(3);
  return t;
}

const bomSizesReadOnlyField = `${inv2LockedFieldClass} min-h-[47px]`;

type BomTabSizesSectionProps = {
  parentName: string;
  rows: SizeDetailRow[];
  loading: boolean;
  isTooling: boolean;
  isRoundBar: boolean;
  isHollowBar: boolean;
  isSheet: boolean;
  isBlock: boolean;
  isHex: boolean;
  disabled?: boolean;
  selectingId: number | null;
  onPickSize: (id: number) => void;
  sizesHeading?: string;
  quotationDrawerLayout?: boolean;
};

function BomTabSizesSection({
  parentName,
  rows,
  loading,
  isTooling,
  isRoundBar,
  isHollowBar,
  isSheet,
  isBlock,
  isHex,
  disabled,
  selectingId,
  onPickSize,
  sizesHeading = "Sizes",
  quotationDrawerLayout = false,
}: BomTabSizesSectionProps) {
  const tableClass =
    "w-full text-sm border-collapse [&_th:not(:last-child)]:border-r [&_td:not(:last-child)]:border-r [&_th:not(:last-child)]:border-[#E8E8E8] [&_td:not(:last-child)]:border-[#E8E8E8]";

  if (quotationDrawerLayout) {
    const formatQty = (n: number) => {
      const v = Math.max(0, Number(n) || 0);
      return `${v.toFixed(3)} pcs`;
    };

    return (
      <div className="q-bom-routing-overlay__bom-sizes-card">
        <h4 className="q-bom-routing-overlay__bom-sizes-card-title">{sizesHeading}</h4>
        {loading ? (
          <p className="q-bom-routing-overlay__bom-sizes-status">
            <Loader2 className="inline h-3.5 w-3.5 animate-spin mr-1" />
            Loading sizes…
          </p>
        ) : !rows.length ? (
          <p className="q-bom-routing-overlay__bom-sizes-status">
            No size variations yet. Add sizes in Inventory, then return here.
          </p>
        ) : (
          <div className="q-bom-routing-overlay__bom-sizes-scroll">
            <table className="q-bom-routing-overlay__bom-sizes-table">
              <thead>
                <tr>
                  <th>#</th>
                  {isTooling ? (
                    <>
                      <th>
                        Length (mm)<span className="q-bom-routing-overlay__req">*</span>
                      </th>
                      <th>
                        Diameter (mm)<span className="q-bom-routing-overlay__req">*</span>
                      </th>
                      <th>
                        Radius (mm)<span className="q-bom-routing-overlay__req">*</span>
                      </th>
                    </>
                  ) : (
                    <th>
                      Length / Size (mm)<span className="q-bom-routing-overlay__req">*</span>
                    </th>
                  )}
                  <th>
                    On Hand<span className="q-bom-routing-overlay__req">*</span>
                  </th>
                  {isRoundBar && !isTooling ? <th>Outer Dia.</th> : null}
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => (
                  <tr key={row.id}>
                    <td>{idx + 1}</td>
                    {isTooling ? (
                      <>
                        <td>
                          <input
                            readOnly
                            className="q-bom-routing-overlay__bom-size-input"
                            value={formatSizeDisplay(row.toolingLength)}
                            aria-label={`Length row ${idx + 1}`}
                          />
                        </td>
                        <td>
                          <input
                            readOnly
                            className="q-bom-routing-overlay__bom-size-input"
                            value={formatSizeDisplay(row.toolingDiameter)}
                            aria-label={`Diameter row ${idx + 1}`}
                          />
                        </td>
                        <td>
                          <input
                            readOnly
                            className="q-bom-routing-overlay__bom-size-input"
                            value={formatSizeDisplay(row.toolingRadius)}
                            aria-label={`Radius row ${idx + 1}`}
                          />
                        </td>
                      </>
                    ) : (
                      <td>
                        <input
                          readOnly
                          className="q-bom-routing-overlay__bom-size-input"
                          value={formatSizeDisplay(row.stockLength)}
                          aria-label={`Length row ${idx + 1}`}
                        />
                      </td>
                    )}
                    <td>
                      <span className="q-bom-routing-overlay__bom-on-hand">{formatQty(row.onHand)}</span>
                    </td>
                    {isRoundBar && !isTooling ? (
                      <td>
                        <span className="q-bom-routing-overlay__bom-dim-text">
                          {formatSizeDisplay(row.outerDiameter)
                            ? `${formatSizeDisplay(row.outerDiameter)}mm`
                            : "—"}
                        </span>
                      </td>
                    ) : null}
                    <td>
                      <button
                        type="button"
                        className="q-bom-routing-overlay__bom-size-add"
                        disabled={disabled || selectingId === row.id}
                        onClick={() => onPickSize(row.id)}
                        aria-label={`Add size ${idx + 1} to BOM`}
                      >
                        {selectingId === row.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="rounded-[12px] border border-[#E4E4E4] bg-white overflow-hidden">
      <header className="px-4 sm:px-5 py-4 border-b border-[#F0F0F0] flex items-start gap-3">
        <div
          className="w-10 h-10 rounded-full bg-[#F4D5D5] flex items-center justify-center shrink-0"
          aria-hidden
        >
          <img src={sizesIcon} alt="" className="w-[22px] h-[22px]" />
        </div>
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold text-[#1F192F] leading-tight">{sizesHeading}</h3>
          <p className="text-[12px] text-[#6B7280] mt-0.5">
            {sizesHeading === "Sizes" ? `Available sizes for ${parentName}` : parentName}
          </p>
        </div>
      </header>
      <div className="p-4 sm:p-5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-[#6B7280]">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading sizes…
          </div>
        ) : !rows.length ? (
          <p className="text-sm text-amber-800 font-medium py-4">
            This group has no size variations yet. Add sizes in Inventory 2, then return here.
          </p>
        ) : (
          <div className="overflow-x-auto -mx-1">
            <div className="min-w-[720px] border border-[#E8E8E8] rounded-xl overflow-hidden bg-white">
              <table className={tableClass}>
                <thead>
                  <tr className="bg-[#FAFAFA] border-b border-[#E8E8E8] text-left text-[#6B7280] text-[13px]">
                    <th className="px-4 py-3 font-semibold w-12">#</th>
                    {isTooling ? (
                      <>
                        <th className="px-4 py-3 font-semibold min-w-[120px]">
                          Length (mm)<span className="text-[#A00000]">*</span>
                        </th>
                        <th className="px-4 py-3 font-semibold min-w-[120px]">
                          Diameter (mm)<span className="text-[#A00000]">*</span>
                        </th>
                        <th className="px-4 py-3 font-semibold min-w-[120px]">
                          Radius (mm)<span className="text-[#A00000]">*</span>
                        </th>
                      </>
                    ) : isHollowBar ? (
                      <>
                        <th className="px-4 py-3 font-semibold min-w-[120px]">
                          Outer Diameter (mm)<span className="text-[#A00000]">*</span>
                        </th>
                        <th className="px-4 py-3 font-semibold min-w-[120px]">
                          Inner Diameter (mm)<span className="text-[#A00000]">*</span>
                        </th>
                        <th className="px-4 py-3 font-semibold min-w-[120px]">
                          Stock Length (mm)<span className="text-[#A00000]">*</span>
                        </th>
                      </>
                    ) : isSheet ? (
                      <>
                        <th className="px-4 py-3 font-semibold min-w-[120px]">
                          Thickness (mm)<span className="text-[#A00000]">*</span>
                        </th>
                        <th className="px-4 py-3 font-semibold min-w-[120px]">
                          Width (mm)<span className="text-[#A00000]">*</span>
                        </th>
                        <th className="px-4 py-3 font-semibold min-w-[120px]">
                          Length (mm)<span className="text-[#A00000]">*</span>
                        </th>
                      </>
                    ) : isBlock ? (
                      <>
                        <th className="px-4 py-3 font-semibold min-w-[120px]">
                          Length (mm)<span className="text-[#A00000]">*</span>
                        </th>
                        <th className="px-4 py-3 font-semibold min-w-[120px]">
                          Width (mm)<span className="text-[#A00000]">*</span>
                        </th>
                        <th className="px-4 py-3 font-semibold min-w-[120px]">
                          Height (mm)<span className="text-[#A00000]">*</span>
                        </th>
                      </>
                    ) : isHex ? (
                      <th className="px-4 py-3 font-semibold min-w-[160px]">
                        Stock Length (mm)<span className="text-[#A00000]">*</span>
                      </th>
                    ) : (
                      <th className="px-4 py-3 font-semibold min-w-[160px]">
                        Length / Size (mm)<span className="text-[#A00000]">*</span>
                      </th>
                    )}
                    <th className="px-4 py-3 font-semibold w-[120px]">
                      On Hand<span className="text-[#A00000]">*</span>
                    </th>
                    {isRoundBar && (
                      <th className="px-4 py-3 font-semibold min-w-[160px]">Outer Diameter (mm)</th>
                    )}
                    <th className="px-4 py-3 font-semibold min-w-[140px]">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => (
                    <tr key={row.id} className="border-b border-[#F0F0F0] last:border-b-0">
                      <td className="px-4 py-3 text-[#1F192F] font-medium align-middle tabular-nums">
                        {idx + 1}
                      </td>
                      {isTooling ? (
                        <>
                          <td className="px-4 py-3 align-middle">
                            <input
                              readOnly
                              value={formatSizeDisplay(row.toolingLength)}
                              className={bomSizesReadOnlyField}
                              aria-label={`Length row ${idx + 1}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              readOnly
                              value={formatSizeDisplay(row.toolingDiameter)}
                              className={bomSizesReadOnlyField}
                              aria-label={`Diameter row ${idx + 1}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              readOnly
                              value={formatSizeDisplay(row.toolingRadius)}
                              className={bomSizesReadOnlyField}
                              aria-label={`Radius row ${idx + 1}`}
                            />
                          </td>
                        </>
                      ) : isHollowBar ? (
                        <>
                          <td className="px-4 py-3 align-middle">
                            <input
                              readOnly
                              value={formatSizeDisplay(row.outerDiameter)}
                              className={bomSizesReadOnlyField}
                              aria-label={`Outer diameter row ${idx + 1}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              readOnly
                              value={formatSizeDisplay(row.innerDiameter)}
                              className={bomSizesReadOnlyField}
                              aria-label={`Inner diameter row ${idx + 1}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              readOnly
                              value={formatSizeDisplay(row.stockLength)}
                              className={bomSizesReadOnlyField}
                              aria-label={`Stock length row ${idx + 1}`}
                            />
                          </td>
                        </>
                      ) : isSheet ? (
                        <>
                          <td className="px-4 py-3 align-middle">
                            <input
                              readOnly
                              value={formatSizeDisplay(row.thickness)}
                              className={bomSizesReadOnlyField}
                              aria-label={`Thickness row ${idx + 1}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              readOnly
                              value={formatSizeDisplay(row.width)}
                              className={bomSizesReadOnlyField}
                              aria-label={`Width row ${idx + 1}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              readOnly
                              value={formatSizeDisplay(row.length)}
                              className={bomSizesReadOnlyField}
                              aria-label={`Length row ${idx + 1}`}
                            />
                          </td>
                        </>
                      ) : isBlock ? (
                        <>
                          <td className="px-4 py-3 align-middle">
                            <input
                              readOnly
                              value={formatSizeDisplay(row.length)}
                              className={bomSizesReadOnlyField}
                              aria-label={`Length row ${idx + 1}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              readOnly
                              value={formatSizeDisplay(row.width)}
                              className={bomSizesReadOnlyField}
                              aria-label={`Width row ${idx + 1}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              readOnly
                              value={formatSizeDisplay(row.height)}
                              className={bomSizesReadOnlyField}
                              aria-label={`Height row ${idx + 1}`}
                            />
                          </td>
                        </>
                      ) : isHex ? (
                        <td className="px-4 py-3 align-middle">
                          <input
                            readOnly
                            value={formatSizeDisplay(row.stockLength)}
                            className={bomSizesReadOnlyField}
                            aria-label={`Stock length row ${idx + 1}`}
                          />
                        </td>
                      ) : (
                        <td className="px-4 py-3 align-middle">
                          <input
                            readOnly
                            value={formatSizeDisplay(row.stockLength)}
                            className={bomSizesReadOnlyField}
                            aria-label={`Length row ${idx + 1}`}
                          />
                        </td>
                      )}
                      <td className="px-4 py-3 align-middle">
                        <input
                          readOnly
                          value={formatSizeDisplay(String(row.onHand))}
                          className={`${bomSizesReadOnlyField} max-w-[120px]`}
                          aria-label={`On hand row ${idx + 1}`}
                        />
                      </td>
                      {isRoundBar && (
                        <td className="px-4 py-3 align-middle">
                          <input
                            readOnly
                            value={formatSizeDisplay(row.outerDiameter)}
                            className={bomSizesReadOnlyField}
                            aria-label={`Outer diameter row ${idx + 1}`}
                          />
                        </td>
                      )}
                      <td className="px-4 py-3 align-middle">
                        <button
                          type="button"
                          disabled={disabled || selectingId === row.id}
                          onClick={() => onPickSize(row.id)}
                          className={inv2TableActionButtonClass(!disabled && selectingId !== row.id)}
                        >
                          {selectingId === row.id ? "Adding…" : "Add to BOM"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export const BomRawMaterialSizePicker: React.FC<Props> = ({
  onSelect,
  disabled,
  onInventoryCategoryChange,
  embedded = false,
  bomTabLayout = false,
  quotationDrawerLayout = false,
}) => {
  const [inventoryCategory, setInventoryCategory] = useState<InventoryCategory | "">("");
  const [materialForm, setMaterialForm] = useState("");
  const [parentQuery, setParentQuery] = useState("");
  const [groupParentHits, setGroupParentHits] = useState<GroupParentHit[]>([]);
  const [directHits, setDirectHits] = useState<DirectCatalogHit[]>([]);
  const [parentSearchOpen, setParentSearchOpen] = useState(false);
  const [selectedParent, setSelectedParent] = useState<GroupParentHit | null>(null);
  const [sizeRows, setSizeRows] = useState<SizeDetailRow[]>([]);
  const [loadingParents, setLoadingParents] = useState(false);
  const [loadingSizes, setLoadingSizes] = useState(false);
  const [selectingId, setSelectingId] = useState<number | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const isRawMaterial = inventoryCategory === RAW_MATERIAL_CATEGORY;
  const isTooling = inventoryCategory === TOOLING_CATEGORY;
  const isDirectCatalog =
    inventoryCategory === CONSUMABLES_HARDWARE_CATEGORY ||
    inventoryCategory === ASSEMBLIES_COMPONENT_CATEGORY;
  const usesGroupVariations = isRawMaterial || isTooling;

  const showSearch =
    (isRawMaterial && Boolean(materialForm)) || isTooling || isDirectCatalog;

  const searchReady =
    Boolean(inventoryCategory) &&
    ((isRawMaterial && Boolean(materialForm)) || isTooling || isDirectCatalog);

  const resetBelowForm = () => {
    setParentQuery("");
    setGroupParentHits([]);
    setDirectHits([]);
    setSelectedParent(null);
    setSizeRows([]);
  };

  const setCategory = (next: InventoryCategory | "") => {
    setInventoryCategory(next);
    onInventoryCategoryChange?.(next);
  };

  useEffect(() => {
    if (!isRawMaterial || !materialForm) {
      if (!isTooling) setGroupParentHits([]);
      return;
    }
    const t = window.setTimeout(() => {
      setLoadingParents(true);
      inventoryV2GroupService
        .searchMaterialGroupParents(materialForm, parentQuery.trim())
        .then((rows) =>
          setGroupParentHits(
            rows.map((hit) => ({
              parentId: hit.parentId,
              displayName: hit.displayName,
              sizeCount: hit.sizeCount,
              secondary: parentSecondaryLine(materialForm, hit),
              itemImage: hit.itemImage ?? null,
            }))
          )
        )
        .catch(() => setGroupParentHits([]))
        .finally(() => setLoadingParents(false));
    }, 220);
    return () => window.clearTimeout(t);
  }, [isRawMaterial, materialForm, parentQuery]);

  useEffect(() => {
    if (!isTooling) return;
    const t = window.setTimeout(() => {
      setLoadingParents(true);
      inventoryV2GroupService
        .searchToolingGroupParents(parentQuery.trim())
        .then((rows) =>
          setGroupParentHits(
            rows.map((hit) => ({
              parentId: hit.parentId,
              displayName: hit.displayName,
              sizeCount: hit.sizeCount,
              secondary: [hit.tool_id, hit.tooling_subtype].filter(Boolean).join(" · ") || null,
              itemImage: hit.itemImage ?? null,
            }))
          )
        )
        .catch(() => setGroupParentHits([]))
        .finally(() => setLoadingParents(false));
    }, 220);
    return () => window.clearTimeout(t);
  }, [isTooling, parentQuery]);

  useEffect(() => {
    if (!isDirectCatalog || !inventoryCategory) {
      setDirectHits([]);
      return;
    }
    const t = window.setTimeout(() => {
      setLoadingParents(true);
      inventoryV2GroupService
        .searchStandaloneCatalogItems(inventoryCategory, parentQuery.trim())
        .then((rows) => setDirectHits(rows))
        .catch(() => setDirectHits([]))
        .finally(() => setLoadingParents(false));
    }, 220);
    return () => window.clearTimeout(t);
  }, [isDirectCatalog, inventoryCategory, parentQuery]);

  useEffect(() => {
    if (!selectedParent?.parentId) {
      setSizeRows([]);
      return;
    }
    let cancelled = false;
    setLoadingSizes(true);
    (async () => {
      try {
        const parent = await itemService.getById(selectedParent.parentId);
        const invRows = await inventoryV2GroupService.listGroupSizesWithInventory(selectedParent.parentId);
        const details = await Promise.all(
          invRows.map(async (s) => {
            const full = await itemService.getById(s.id).catch(() => null);
            const parentOd = parent?.outer_diameter != null ? Number(parent.outer_diameter) : null;
            const parentIdDim = parent?.inner_diameter != null ? Number(parent.inner_diameter) : null;
            const parentThk =
              parent?.thickness != null && String(parent.thickness).trim() !== ""
                ? String(parent.thickness)
                : "";
            const parentAf =
              parent?.section_profile != null ? String(parent.section_profile) : "";
            return {
              id: s.id,
              onHand: Number(s.onHand ?? 0),
              outerDiameter: formatDim(full?.outer_diameter ?? parentOd),
              innerDiameter: formatDim(full?.inner_diameter ?? parentIdDim),
              stockLength: formatDim(full?.stock_length),
              thickness: formatDim(full?.thickness ?? parentThk),
              width: formatDim(full?.width),
              length: formatDim(full?.length),
              height: formatDim(full?.height),
              sectionProfile: formatDim(full?.section_profile ?? parentAf),
              toolingLength: formatDim(full?.tooling_length),
              toolingDiameter: formatDim(full?.tooling_diameter),
              toolingRadius: formatDim(full?.tooling_radius),
            };
          })
        );
        if (!cancelled) setSizeRows(details);
      } catch {
        if (!cancelled) setSizeRows([]);
      } finally {
        if (!cancelled) setLoadingSizes(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedParent?.parentId]);

  const pickParent = (hit: GroupParentHit) => {
    setSelectedParent(hit);
    setParentQuery(hit.displayName);
    setParentSearchOpen(false);
  };

  const pickDirectItem = async (hit: DirectCatalogHit) => {
    if (disabled) return;
    setSelectingId(hit.id);
    setParentSearchOpen(false);
    try {
      const item = await itemService.getById(hit.id);
      onSelect(item as CatalogItem);
    } finally {
      setSelectingId(null);
    }
  };

  const handlePickSize = async (sizeId: number) => {
    if (disabled) return;
    setSelectingId(sizeId);
    try {
      const item = await itemService.getById(sizeId);
      onSelect(item as CatalogItem);
    } finally {
      setSelectingId(null);
    }
  };

  const isRoundBar = materialForm === "Round Bar";
  const isHollowBar = materialForm === "Hollow Bar";
  const isSheet = materialForm === "Sheet";
  const isBlock = materialForm === "Block";
  const isHex = materialForm === "Hex";

  const hitListClass = quotationDrawerLayout
    ? "q-bom-routing-overlay__bom-hit-list"
    : "absolute z-[120] mt-1 w-full max-h-52 overflow-auto rounded-xl border border-gray-200 bg-white shadow-lg text-sm";
  const hitBadgeClass = quotationDrawerLayout
    ? "q-bom-routing-overlay__bom-hit-badge"
    : "shrink-0 rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[10px] font-semibold text-[#6B7280] border border-[#E5E7EB]";
  const hitTitleClass = quotationDrawerLayout
    ? "q-bom-routing-overlay__search-title"
    : "font-semibold text-gray-900 leading-snug";
  const hitMetaClass = quotationDrawerLayout
    ? "q-bom-routing-overlay__search-meta"
    : "text-xs text-gray-500 mt-0.5";

  const searchDropdowns = (
    <>
            {loadingParents && searchReady && (
              <Loader2
                className={
                  quotationDrawerLayout
                    ? "q-bom-routing-overlay__bom-search-spinner"
                    : "absolute right-3 top-[38px] w-4 h-4 text-gray-400 animate-spin"
                }
              />
            )}
            {parentSearchOpen && searchReady && usesGroupVariations && groupParentHits.length > 0 && (
              <ul className={hitListClass} role="listbox">
                {groupParentHits.map((hit) => (
                  <li key={hit.parentId}>
                    <button
                      type="button"
                      className={
                        quotationDrawerLayout
                          ? ""
                          : "w-full text-left px-3 py-2.5 hover:bg-gray-50 border-b border-gray-50 last:border-0 flex items-start gap-2.5"
                      }
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pickParent(hit)}
                    >
                      <span className={quotationDrawerLayout ? "q-bom-routing-overlay__bom-hit-thumb" : undefined}>
                        <CatalogSearchHitThumb itemImage={hit.itemImage} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className={hitTitleClass}>{hit.displayName}</div>
                        {hit.secondary ? <div className={hitMetaClass}>{hit.secondary}</div> : null}
                      </div>
                      <span className={hitBadgeClass}>{variationLabel(hit.sizeCount)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {parentSearchOpen && searchReady && isDirectCatalog && directHits.length > 0 && (
              <ul className={hitListClass} role="listbox">
                {directHits.map((hit) => (
                  <li key={hit.id}>
                    <button
                      type="button"
                      className={
                        quotationDrawerLayout
                          ? ""
                          : "w-full text-left px-3 py-2.5 hover:bg-gray-50 border-b border-gray-50 last:border-0 flex items-start gap-2.5"
                      }
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pickDirectItem(hit)}
                      disabled={selectingId === hit.id}
                    >
                      <span className={quotationDrawerLayout ? "q-bom-routing-overlay__bom-hit-thumb" : undefined}>
                        <CatalogSearchHitThumb itemImage={hit.itemImage} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className={hitTitleClass}>{hit.itemName}</div>
                        {hit.itemSubtitle ? (
                          <div className={quotationDrawerLayout ? "q-bom-routing-overlay__search-meta" : "text-xs text-[#A00000] mt-0.5"}>
                            {hit.itemSubtitle}
                          </div>
                        ) : null}
                      </div>
                      <span className={hitBadgeClass}>{hit.onHand} on hand</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {parentSearchOpen &&
              searchReady &&
              !loadingParents &&
              parentQuery.trim() &&
              usesGroupVariations &&
              groupParentHits.length === 0 && (
                <p className="text-[11px] text-gray-500 mt-1">
                  No groups found. Create the item in Inventory 2 first.
                </p>
              )}
            {parentSearchOpen &&
              searchReady &&
              !loadingParents &&
              parentQuery.trim() &&
              isDirectCatalog &&
              directHits.length === 0 && (
                <p className="text-[11px] text-gray-500 mt-1">No catalog items found.</p>
              )}
    </>
  );

  const searchPlaceholder = !inventoryCategory
    ? "Select category first"
    : isRawMaterial && !materialForm
      ? "Select material form first"
      : isTooling
        ? "e.g. tool ID or name…"
        : isDirectCatalog
          ? "Search by name…"
          : "e.g. EN8 Round Bar…";

  if (bomTabLayout && quotationDrawerLayout) {
    const sizesHeading = "Sizes & Available Variations";
    const materialFormUnlocked = isRawMaterial && Boolean(inventoryCategory);

    return (
      <div className="q-bom-routing-overlay__bom-drawer-picker">
        <div
          className={
            isRawMaterial
              ? "q-bom-routing-overlay__bom-drawer-fields-duo"
              : "q-bom-routing-overlay__bom-selection-fields"
          }
        >
          <label className="q-bom-routing-overlay__bom-selection-field">
            <span className="q-bom-routing-overlay__bom-selection-field-label">
              Select Category <span className="q-bom-routing-overlay__req">*</span>
            </span>
            <div className="q-bom-routing-overlay__bom-selection-select-wrap">
              <select
                className="q-bom-routing-overlay__bom-selection-select"
                value={inventoryCategory}
                disabled={disabled}
                onChange={(e) => {
                  const next = e.target.value as InventoryCategory | "";
                  setCategory(next);
                  setMaterialForm("");
                  resetBelowForm();
                }}
              >
                <option value="">Select a category</option>
                {INVENTORY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </label>

          {isRawMaterial ? (
            <label className="q-bom-routing-overlay__bom-selection-field">
              <span className="q-bom-routing-overlay__bom-selection-field-label">
                Material Form <span className="q-bom-routing-overlay__req">*</span>
              </span>
              <div className="q-bom-routing-overlay__bom-selection-select-wrap">
                <select
                  className={`q-bom-routing-overlay__bom-selection-select${
                    materialFormUnlocked ? "" : " is-locked"
                  }`}
                  value={materialForm}
                  disabled={disabled || !materialFormUnlocked}
                  onChange={(e) => {
                    setMaterialForm(e.target.value);
                    resetBelowForm();
                  }}
                >
                  <option value="">Select form…</option>
                  {RAW_MATERIAL_FORMS.map((f) => (
                    <option key={f} value={f}>
                      {rawMaterialFormOptionLabel(f, true)}
                    </option>
                  ))}
                </select>
              </div>
            </label>
          ) : null}
        </div>

        <label className="q-bom-routing-overlay__bom-selection-field q-bom-routing-overlay__bom-selection-field--search">
          <span className="q-bom-routing-overlay__bom-selection-field-label">
            Search Item <span className="q-bom-routing-overlay__req">*</span>
          </span>
          <div className="q-bom-routing-overlay__bom-search-wrap" ref={searchBoxRef}>
            <input
              className={`q-bom-routing-overlay__bom-selection-search${
                searchReady ? "" : " is-locked"
              }`}
              value={searchReady ? parentQuery : ""}
              disabled={disabled || !searchReady}
              readOnly={!searchReady}
              placeholder={searchPlaceholder}
              onChange={(e) => {
                setParentQuery(e.target.value);
                if (usesGroupVariations) {
                  setSelectedParent(null);
                  setSizeRows([]);
                }
                setParentSearchOpen(true);
              }}
              onFocus={() => searchReady && setParentSearchOpen(true)}
              onBlur={() => window.setTimeout(() => setParentSearchOpen(false), 160)}
              autoComplete="off"
            />
            {searchDropdowns}
          </div>
        </label>

        {!inventoryCategory ? (
          <p className="q-bom-routing-overlay__bom-drawer-hint">
            <span className="q-bom-routing-overlay__bom-drawer-hint-icon" aria-hidden>
              <img src={summaryIcon} alt="" width={10} height={10} />
            </span>
            Select a category first
          </p>
        ) : null}

        {usesGroupVariations && selectedParent ? (
          <BomTabSizesSection
            parentName={selectedParent.displayName}
            rows={sizeRows}
            loading={loadingSizes}
            isTooling={isTooling}
            isRoundBar={isRoundBar}
            isHollowBar={isHollowBar}
            isSheet={isSheet}
            isBlock={isBlock}
            isHex={isHex}
            disabled={disabled}
            selectingId={selectingId}
            onPickSize={handlePickSize}
            sizesHeading={sizesHeading}
            quotationDrawerLayout
          />
        ) : null}
      </div>
    );
  }

  if (bomTabLayout) {
    /** Raw material uses Material Form; other categories skip that column. */
    const showMaterialFormColumn = !inventoryCategory || isRawMaterial;
    const materialFormUnlocked = isRawMaterial && Boolean(inventoryCategory);
    const materialFormLabelClass = materialFormUnlocked ? bomTabLabelActive : bomTabLabelMuted;

    const sizesHeading = "Sizes";

    return (
      <div className={embedded ? "" : "space-y-4 mb-6 p-5 bg-white rounded-xl border border-gray-200 shadow-sm"}>
        <div className="rounded-[12px] bg-[#EBEBEB] border border-[#E4E4E4] p-4 sm:p-5 space-y-4 overflow-visible">
          <div
            className={`grid grid-cols-1 gap-4 ${showMaterialFormColumn ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}
          >
            <div className="min-w-0">
              <label className={bomTabLabelActive}>
                Select Category<span className="text-[#A00000]">*</span>
              </label>
              <select
                value={inventoryCategory}
                disabled={disabled}
                onChange={(e) => {
                  const next = e.target.value as InventoryCategory | "";
                  setCategory(next);
                  setMaterialForm("");
                  resetBelowForm();
                }}
                className={bomTabSelectActive}
              >
                <option value="">Select a category</option>
                {INVENTORY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            {showMaterialFormColumn ? (
              <div className="min-w-0">
                <label className={materialFormLabelClass}>
                  Material Form<span className={materialFormUnlocked ? "text-[#A00000]" : "text-[#9CA3AF]"}>*</span>
                </label>
                {materialFormUnlocked ? (
                  <select
                    value={materialForm}
                    disabled={disabled}
                    onChange={(e) => {
                      setMaterialForm(e.target.value);
                      resetBelowForm();
                    }}
                    className={bomTabSelectActive}
                  >
                    <option value="">Select form…</option>
                    {RAW_MATERIAL_FORMS.map((f) => (
                      <option key={f} value={f}>{rawMaterialFormOptionLabel(f, true)}</option>
                    ))}
                  </select>
                ) : (
                  <select disabled value="" className={bomTabSelectLocked} aria-disabled>
                    <option value="">Select form…</option>
                  </select>
                )}
              </div>
            ) : null}

            <div className={`relative min-w-0 ${showMaterialFormColumn ? "" : "lg:col-span-1"}`} ref={searchBoxRef}>
              <label className={searchReady ? bomTabLabelActive : bomTabLabelMuted}>
                Search Item<span className={searchReady ? "text-[#A00000]" : "text-[#9CA3AF]"}>*</span>
              </label>
              {searchReady ? (
                <input
                  value={parentQuery}
                  disabled={disabled}
                  onChange={(e) => {
                    setParentQuery(e.target.value);
                    if (usesGroupVariations) {
                      setSelectedParent(null);
                      setSizeRows([]);
                    }
                    setParentSearchOpen(true);
                  }}
                  onFocus={() => setParentSearchOpen(true)}
                  onBlur={() => window.setTimeout(() => setParentSearchOpen(false), 160)}
                  placeholder={searchPlaceholder}
                  className={bomTabInputActive}
                  autoComplete="off"
                />
              ) : (
                <input
                  disabled
                  value=""
                  readOnly
                  placeholder={searchPlaceholder}
                  className={bomTabInputLocked}
                  aria-disabled
                />
              )}
              {searchDropdowns}
            </div>
          </div>

          {!inventoryCategory ? (
            <p className="flex items-center gap-2 text-xs font-medium text-[#A00000] pt-1">
              <span
                className="w-5 h-5 rounded-full bg-[#F4D5D5] flex items-center justify-center shrink-0"
                aria-hidden
              >
                <img src={summaryIcon} alt="" className="w-3 h-3" />
              </span>
              Select a category first
            </p>
          ) : null}

          {usesGroupVariations && selectedParent ? (
            <BomTabSizesSection
              parentName={selectedParent.displayName}
              rows={sizeRows}
              loading={loadingSizes}
              isTooling={isTooling}
              isRoundBar={isRoundBar}
              isHollowBar={isHollowBar}
              isSheet={isSheet}
              isBlock={isBlock}
              isHex={isHex}
              disabled={disabled}
              selectingId={selectingId}
              onPickSize={handlePickSize}
              sizesHeading={sizesHeading}
            />
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        embedded
          ? "space-y-4"
          : "space-y-4 mb-6 p-5 bg-white rounded-xl border border-gray-200 shadow-sm"
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1.5">Category *</label>
          <select
            value={inventoryCategory}
            disabled={disabled}
            onChange={(e) => {
              const next = e.target.value as InventoryCategory | "";
              setCategory(next);
              setMaterialForm("");
              resetBelowForm();
            }}
            className={inv2FieldSelectClass}
          >
            <option value="">Select category…</option>
            {INVENTORY_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {isRawMaterial && (
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1.5">Material form *</label>
            <select
              value={materialForm}
              disabled={disabled}
              onChange={(e) => {
                setMaterialForm(e.target.value);
                resetBelowForm();
              }}
              className={inv2FieldSelectClass}
            >
              <option value="">Select form…</option>
              {RAW_MATERIAL_FORMS.map((f) => (
                <option key={f} value={f}>{rawMaterialFormOptionLabel(f, true)}</option>
              ))}
            </select>
          </div>
        )}

        {showSearch && (
          <div
            className={`relative ${isRawMaterial ? "sm:col-span-2 lg:col-span-1" : "sm:col-span-2 lg:col-span-2"}`}
            ref={searchBoxRef}
          >
            <label className="block text-xs font-semibold text-gray-500 mb-1.5">
              {isDirectCatalog ? "Search item *" : isTooling ? "Search tooling *" : "Search material *"}
            </label>
            <input
              value={parentQuery}
              disabled={disabled}
              onChange={(e) => {
                setParentQuery(e.target.value);
                if (usesGroupVariations) {
                  setSelectedParent(null);
                  setSizeRows([]);
                }
                setParentSearchOpen(true);
              }}
              onFocus={() => setParentSearchOpen(true)}
              onBlur={() => window.setTimeout(() => setParentSearchOpen(false), 160)}
              placeholder={
                isTooling
                  ? "e.g. tool ID or name…"
                  : isDirectCatalog
                    ? "Search by name…"
                    : "e.g. EN8 Round Bar…"
              }
              className="w-full min-h-[47px] px-4 py-2.5 text-sm border border-[#E4E4E4] rounded-[12px] bg-white focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none"
              autoComplete="off"
            />
            {searchDropdowns}
          </div>
        )}
      </div>

      {usesGroupVariations && selectedParent ? (
        <BomTabSizesSection
          parentName={selectedParent.displayName}
          rows={sizeRows}
          loading={loadingSizes}
          isTooling={isTooling}
          isRoundBar={isRoundBar}
          isHollowBar={isHollowBar}
          isSheet={isSheet}
          isBlock={isBlock}
          isHex={isHex}
          disabled={disabled}
          selectingId={selectingId}
          onPickSize={handlePickSize}
        />
      ) : null}
    </div>
  );
};
