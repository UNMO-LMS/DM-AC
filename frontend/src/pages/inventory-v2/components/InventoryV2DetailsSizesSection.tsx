import React, { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import sizesIcon from "../../../assets/inventory/sizes.svg";
import { inventoryV2GroupService } from "../../../api/inventoryV2GroupService";
import { itemService } from "../../../api/itemService";
import { TOOLING_CATEGORY, type CatalogItem } from "../../../types/item.types";
import { CreateItemModalV2 } from "../../../components/items/CreateItemModalV2";
import { InventoryV2SectionCard } from "./InventoryV2SectionCard";
import {
  InventoryV2GradeMaterialFormControls,
  type GradeMaterialFormControlsProps,
} from "./InventoryV2GradeMaterialBar";
import {
  inv2FieldInputClass,
  inv2PrimaryButtonClass,
  inv2TableActionButtonClass,
} from "../inventoryV2Ui";
import {
  InventoryV2PurchaseOrdersGrnsModal,
  type InventoryV2GrnLink,
  type InventoryV2PoLink,
} from "./InventoryV2PurchaseOrdersGrnsModal";

type GrnLink = InventoryV2GrnLink;
type PoLink = InventoryV2PoLink;

type SizeRow = {
  id: number;
  itemId: string;
  outerDiameter: number | null;
  innerDiameter: number | null;
  stockLength: number | null;
  thickness: string | null;
  width: string | null;
  length: string | null;
  height: string | null;
  toolingLength: number | null;
  toolingDiameter: number | null;
  toolingRadius: number | null;
  materialForm: string | null;
  sectionProfile: string | null;
  onHand: number;
  grnLinks: GrnLink[];
  poLinks: PoLink[];
  jobId: number | null;
};

type ReceivingModalState = {
  sizeLabel: string;
  grnLinks: GrnLink[];
  poLinks: PoLink[];
} | null;

function isOpenPoStatus(status: string): boolean {
  const s = String(status || "").toLowerCase();
  return s !== "received" && s !== "cancelled" && s !== "canceled";
}

type Props = {
  item: CatalogItem;
  onSizesChanged?: () => void;
  /** After the whole material/tooling group is deleted (parent + sizes). */
  onGroupDeleted?: () => void;
  /** Grade hub: material form select beside Add size. */
  gradeMaterialForm?: GradeMaterialFormControlsProps | null;
  /** Grade hub: load sizes for this group parent without changing the detail route. */
  sizesParentItemId?: number | null;
};

/** UI guard: received stock (GRN) blocks remove (server also checks BOM, SO, jobs). */
export function sizeRowUiDeletable(row: Pick<SizeRow, "grnLinks" | "poLinks">): boolean {
  return row.grnLinks.length === 0;
}

function formatDim(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "";
  return String(value);
}

export const InventoryV2DetailsSizesSection: React.FC<Props> = ({
  item,
  onSizesChanged,
  onGroupDeleted,
  gradeMaterialForm = null,
  sizesParentItemId = null,
}) => {
  const contextItemId = sizesParentItemId ?? item.id;
  const [rows, setRows] = useState<SizeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [parentId, setParentId] = useState<number | null>(null);
  const [, setParentDims] = useState<{
    outerDiameter: number | null;
    innerDiameter: number | null;
    thickness: string | null;
  }>({
    outerDiameter: null,
    innerDiameter: null,
    thickness: null,
  });
  const [addOpen, setAddOpen] = useState(false);
  const [receivingModal, setReceivingModal] = useState<ReceivingModalState>(null);
  const [savingSizeId, setSavingSizeId] = useState<number | null>(null);
  const [deletingSizeId, setDeletingSizeId] = useState<number | null>(null);
  const [deletingGroup, setDeletingGroup] = useState(false);

  const isTooling = String(item.inventory_category || "").trim() === TOOLING_CATEGORY;
  const materialForm =
    gradeMaterialForm?.activeMaterialForm ||
    rows[0]?.materialForm ||
    item.material_form ||
    "";
  const isRoundBar = !isTooling && materialForm === "Round Bar";
  const isHollowBar = !isTooling && materialForm === "Hollow Bar";
  const isSheet = !isTooling && materialForm === "Sheet";
  const isBlock = !isTooling && materialForm === "Block";
  const isHex = !isTooling && materialForm === "Hex";

  const loadSizes = useCallback(async () => {
    setLoading(true);
    try {
      const ctx = await inventoryV2GroupService.getGroupContext(contextItemId);
      const pid = ctx.parent?.id ?? (item.isGroup || item.is_group ? contextItemId : null);
      setParentId(pid);
      let parentOd: number | null = null;
      let parentIdDim: number | null = null;
      let parentThickness: string | null = null;
      if (pid) {
        const parent = await itemService.getById(pid).catch(() => null);
        if (parent?.outer_diameter != null) parentOd = Number(parent.outer_diameter);
        if (parent?.inner_diameter != null) parentIdDim = Number(parent.inner_diameter);
        if (parent?.thickness != null && String(parent.thickness).trim() !== "") {
          parentThickness = String(parent.thickness);
        }
      }
      setParentDims({ outerDiameter: parentOd, innerDiameter: parentIdDim, thickness: parentThickness });

      const sizes = ctx.sizes || [];
      const invBySizeId = new Map<number, { onHand: number }>();
      if (pid) {
        try {
          const withInv = await inventoryV2GroupService.listGroupSizesWithInventory(pid);
          withInv.forEach((row) => invBySizeId.set(row.id, { onHand: Number(row.onHand ?? 0) }));
        } catch {
          /* inventory optional */
        }
      }
      const withInv = await Promise.all(
        sizes.map(async (s) => {
          const full = await itemService.getById(s.id).catch(() => null);
          let grnLinks: GrnLink[] = [];
          let poLinks: PoLink[] = [];
          let jobId: number | null = null;
          try {
            const hist = await itemService.getHistory(s.id);
            grnLinks = (hist?.grnTable || [])
              .filter((g: { grnId?: number }) => g?.grnId)
              .map((g: any) => ({
                grnId: Number(g.grnId),
                grnNumber: String(g.grnNumber || `GRN #${g.grnId}`),
                poNumber: String(g.poNumber || ""),
                status: String(g.status || "Received"),
                acceptedQty: Number(g.acceptedQty ?? g.receivedQty ?? 0),
              }));
            poLinks = (hist?.sourceTable || [])
              .filter((r: { type?: string; sourceId?: number }) => r.type === "PO" && r.sourceId)
              .map((r: any) => ({
                poId: Number(r.sourceId),
                poNumber: String(r.source || `PO#${r.sourceId}`),
                status: String(r.status || ""),
                qty: Number(r.change ?? 0),
              }));
            const jobRow = (hist?.sourceTable || []).find(
              (r: { type?: string; sourceId?: number }) => r.type === "Job" && r.sourceId
            );
            if (jobRow?.sourceId) jobId = Number(jobRow.sourceId);
          } catch {
            /* history optional */
          }
          const invSnap = invBySizeId.get(s.id);
          return {
            id: s.id,
            itemId: s.itemId,
            outerDiameter:
              full?.outer_diameter != null ? Number(full.outer_diameter) : null,
            innerDiameter:
              full?.inner_diameter != null ? Number(full.inner_diameter) : null,
            stockLength:
              full?.stock_length != null ? Number(full.stock_length) : null,
            thickness:
              full?.thickness != null && String(full.thickness).trim() !== ""
                ? String(full.thickness)
                : null,
            sectionProfile:
              full?.section_profile != null ? String(full.section_profile) : null,
            width:
              full?.width != null && String(full.width).trim() !== "" ? String(full.width) : null,
            length:
              full?.length != null && String(full.length).trim() !== "" ? String(full.length) : null,
            height:
              full?.height != null && String(full.height).trim() !== "" ? String(full.height) : null,
            toolingLength:
              full?.tooling_length != null ? Number(full.tooling_length) : null,
            toolingDiameter:
              full?.tooling_diameter != null ? Number(full.tooling_diameter) : null,
            toolingRadius:
              full?.tooling_radius != null ? Number(full.tooling_radius) : null,
            materialForm: full?.material_form ?? null,
            onHand: invSnap?.onHand ?? Number(full?.inventory?.quantityOnHand ?? 0),
            grnLinks,
            poLinks,
            jobId,
          };
        })
      );
      setRows(withInv);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [contextItemId, item.isGroup, item.is_group]);

  useEffect(() => {
    loadSizes();
  }, [loadSizes]);

  const addLabel = "Add size";

  const patchRow = (id: number, patch: Partial<SizeRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const buildDimBody = (r: SizeRow): Record<string, string | number> => {
    if (r.materialForm === "Round Bar") {
      return { outer_diameter: r.outerDiameter ?? "", stock_length: r.stockLength ?? "" };
    }
    if (r.materialForm === "Hollow Bar") {
      return {
        outer_diameter: r.outerDiameter ?? "",
        inner_diameter: r.innerDiameter ?? "",
        stock_length: r.stockLength ?? "",
      };
    }
    if (r.materialForm === "Hex") {
      return { section_profile: r.sectionProfile ?? "", stock_length: r.stockLength ?? "" };
    }
    if (r.materialForm === "Sheet") {
      return {
        thickness: r.thickness ?? "",
        width: r.width ?? "",
        length: r.length ?? "",
      };
    }
    if (r.materialForm === "Block") {
      return { length: r.length ?? "", width: r.width ?? "", height: r.height ?? "" };
    }
    return {};
  };

  const saveDimensions = async (r: SizeRow) => {
    setSavingSizeId(r.id);
    try {
      await inventoryV2GroupService.updateSizeDimensions(r.id, buildDimBody(r));
      toast.success("Size dimensions updated");
      await loadSizes();
      onSizesChanged?.();
    } catch (err: any) {
      const data = err?.response?.data;
      const msg = data?.message || "Failed to update size dimensions";
      const conflictId = data?.itemId;
      toast.error(conflictId ? `${msg} — see size #${conflictId}` : msg);
    } finally {
      setSavingSizeId(null);
    }
  };

  const allSizesUiDeletable = rows.every(sizeRowUiDeletable);
  const canDeleteWholeGroup = Boolean(parentId) && allSizesUiDeletable;

  const removeSize = async (r: SizeRow) => {
    if (!sizeRowUiDeletable(r)) {
      toast.error("This size has goods receipt history and cannot be removed.");
      return;
    }
    const label = r.itemId || `size #${r.id}`;
    if (!window.confirm(`Remove size "${label}"? This cannot be undone.`)) return;
    setDeletingSizeId(r.id);
    try {
      await inventoryV2GroupService.deleteSize(r.id);
      toast.success("Size removed");
      const pid = parentId;
      if (pid) {
        const ctx = await inventoryV2GroupService.getGroupContext(pid);
        const remaining = ctx.sizes?.length ?? 0;
        if (remaining === 0) {
          await inventoryV2GroupService.deleteGroup(pid);
          toast.success("Material group removed (no sizes left)");
          onGroupDeleted?.();
          return;
        }
      }
      await loadSizes();
      onSizesChanged?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to remove size");
    } finally {
      setDeletingSizeId(null);
    }
  };

  const removeGroup = async () => {
    if (!parentId || !canDeleteWholeGroup) {
      toast.error("Remove sizes that have goods receipts first (or delete sizes one by one).");
      return;
    }
    const name = item.itemName || item.itemId || "this group";
    if (
      !window.confirm(
        `Delete "${name}" and all ${rows.length} size row(s)? This cannot be undone.`
      )
    ) {
      return;
    }
    setDeletingGroup(true);
    try {
      await inventoryV2GroupService.deleteGroup(parentId);
      toast.success("Material group deleted");
      onGroupDeleted?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete group");
    } finally {
      setDeletingGroup(false);
    }
  };

  const headerActions =
    parentId && !loading ? (
      <div className="flex flex-wrap items-center justify-end gap-2">
        {gradeMaterialForm ? <InventoryV2GradeMaterialFormControls {...gradeMaterialForm} /> : null}
        {canDeleteWholeGroup && (
          <button
            type="button"
            onClick={removeGroup}
            disabled={deletingGroup}
            className="h-[39px] px-4 text-sm font-semibold rounded-full border border-red-200 text-red-700 bg-white hover:bg-red-50 inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {deletingGroup ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            Delete group
          </button>
        )}
        <button type="button" onClick={() => setAddOpen(true)} className={inv2PrimaryButtonClass}>
          <Plus className="w-4 h-4" strokeWidth={2.5} />
          {addLabel}
        </button>
      </div>
    ) : null;

  const openGrn = (grnId: number) => {
    window.open(`/goods-received/edit/${grnId}`, "_blank", "noopener,noreferrer");
  };

  const openPo = (poId: number) => {
    window.open(`/purchase-orders/edit/${poId}`, "_blank", "noopener,noreferrer");
  };

  const openReceivingForRow = (row: SizeRow) => {
    const openPos = row.poLinks.filter((p) => isOpenPoStatus(p.status));
    const label = row.itemId || `IT # ${row.id}`;
    setReceivingModal({
      sizeLabel: label,
      grnLinks: row.grnLinks,
      poLinks: openPos.length ? openPos : row.poLinks,
    });
  };

  const openJob = (jobId: number | null) => {
    if (!jobId) return;
    window.open(`/jobs/edit/${jobId}`, "_blank", "noopener,noreferrer");
  };

  return (
    <>
      <InventoryV2SectionCard
        iconSrc={sizesIcon}
        title="Sizes"
        subtitle="Add available sizes, stock quantity and dimensions to this item"
        headerRight={headerActions}
      >
        {loading ? (
          <div className="flex items-center justify-center py-10 text-gray-400">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        ) : !rows.length ? (
          <div className="rounded-xl border border-dashed border-[#E8E8E8] bg-[#FAFAFA] px-4 py-10 text-center text-sm text-[#6B7280]">
            <p>No sizes yet.</p>
            {parentId && (
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className={`mt-4 ${inv2PrimaryButtonClass}`}
              >
                <Plus className="w-4 h-4" strokeWidth={2.5} />
                {addLabel}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto -mx-1">
            <div className="min-w-[720px] border border-[#E8E8E8] rounded-xl overflow-hidden bg-white">
              <table
                className="w-full text-sm border-collapse [&_th:not(:last-child)]:border-r [&_td:not(:last-child)]:border-r [&_th:not(:last-child)]:border-[#E8E8E8] [&_td:not(:last-child)]:border-[#E8E8E8]"
              >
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
                    <th className="px-4 py-3 font-semibold min-w-[240px]">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, idx) => (
                    <tr key={r.id} className="border-b border-[#F0F0F0] last:border-b-0">
                      <td className="px-4 py-3 text-[#1F192F] font-medium align-middle">{idx + 1}</td>
                      {isTooling ? (
                        <>
                          <td className="px-4 py-3 align-middle">
                            <input
                              type="text"
                              readOnly
                              value={formatDim(r.toolingLength)}
                              className={inv2FieldInputClass}
                              aria-label={`Length row ${idx + 1}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              type="text"
                              readOnly
                              value={formatDim(r.toolingDiameter)}
                              className={inv2FieldInputClass}
                              aria-label={`Diameter row ${idx + 1}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              type="text"
                              readOnly
                              value={formatDim(r.toolingRadius)}
                              className={inv2FieldInputClass}
                              aria-label={`Radius row ${idx + 1}`}
                            />
                          </td>
                        </>
                      ) : isHollowBar ? (
                        <>
                          <td className="px-4 py-3 align-middle">
                            <input
                              type="text"
                              value={formatDim(r.outerDiameter)}
                              onChange={(e) => patchRow(r.id, { outerDiameter: Number(e.target.value) || null })}
                              className={inv2FieldInputClass}
                              aria-label={`Outer diameter row ${idx + 1}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              type="text"
                              value={formatDim(r.innerDiameter)}
                              onChange={(e) => patchRow(r.id, { innerDiameter: Number(e.target.value) || null })}
                              className={inv2FieldInputClass}
                              aria-label={`Inner diameter row ${idx + 1}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              type="text"
                              value={formatDim(r.stockLength)}
                              onChange={(e) => patchRow(r.id, { stockLength: Number(e.target.value) || null })}
                              className={inv2FieldInputClass}
                              aria-label={`Stock length row ${idx + 1}`}
                            />
                          </td>
                        </>
                      ) : isSheet ? (
                        <>
                          <td className="px-4 py-3 align-middle">
                            <input
                              type="text"
                              value={r.thickness ?? ""}
                              onChange={(e) => patchRow(r.id, { thickness: e.target.value })}
                              className={inv2FieldInputClass}
                              aria-label={`Thickness row ${idx + 1}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              type="text"
                              value={r.width ?? ""}
                              onChange={(e) => patchRow(r.id, { width: e.target.value })}
                              className={inv2FieldInputClass}
                              aria-label={`Width row ${idx + 1}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              type="text"
                              value={r.length ?? ""}
                              onChange={(e) => patchRow(r.id, { length: e.target.value })}
                              className={inv2FieldInputClass}
                              aria-label={`Length row ${idx + 1}`}
                            />
                          </td>
                        </>
                      ) : isBlock ? (
                        <>
                          <td className="px-4 py-3 align-middle">
                            <input
                              type="text"
                              readOnly
                              value={r.length ?? ""}
                              className={inv2FieldInputClass}
                              aria-label={`Length row ${idx + 1}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              type="text"
                              readOnly
                              value={r.width ?? ""}
                              className={inv2FieldInputClass}
                              aria-label={`Width row ${idx + 1}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <input
                              type="text"
                              readOnly
                              value={r.height ?? ""}
                              className={inv2FieldInputClass}
                              aria-label={`Height row ${idx + 1}`}
                            />
                          </td>
                        </>
                      ) : isHex ? (
                        <td className="px-4 py-3 align-middle">
                          <input
                            type="text"
                            value={formatDim(r.stockLength)}
                            onChange={(e) => patchRow(r.id, { stockLength: Number(e.target.value) || null })}
                            className={inv2FieldInputClass}
                            aria-label={`Stock length row ${idx + 1}`}
                          />
                        </td>
                      ) : (
                        <td className="px-4 py-3 align-middle">
                          <input
                            type="text"
                            value={formatDim(r.stockLength)}
                            onChange={(e) => patchRow(r.id, { stockLength: Number(e.target.value) || null })}
                            className={inv2FieldInputClass}
                            aria-label={`Length row ${idx + 1}`}
                          />
                        </td>
                      )}
                      <td className="px-4 py-3 align-middle">
                        <input
                          type="text"
                          readOnly
                          value={String(r.onHand)}
                          className={`${inv2FieldInputClass} max-w-[120px]`}
                          aria-label={`On hand row ${idx + 1}`}
                        />
                      </td>
                      {isRoundBar && (
                        <td className="px-4 py-3 align-middle">
                          <input
                            type="text"
                            value={formatDim(r.outerDiameter)}
                            onChange={(e) => patchRow(r.id, { outerDiameter: Number(e.target.value) || null })}
                            className={inv2FieldInputClass}
                            aria-label={`Outer diameter row ${idx + 1}`}
                          />
                        </td>
                      )}
                      <td className="px-4 py-3 align-middle">
                        <div className="flex flex-wrap items-center gap-2">
                          {!isTooling && (
                            <button
                              type="button"
                              className={inv2TableActionButtonClass(true)}
                              disabled={savingSizeId === r.id}
                              onClick={() => saveDimensions(r)}
                            >
                              {savingSizeId === r.id ? "Saving…" : "Save dims"}
                            </button>
                          )}
                          <button
                            type="button"
                            className={inv2TableActionButtonClass(sizeRowUiDeletable(r))}
                            disabled={!sizeRowUiDeletable(r) || deletingSizeId === r.id}
                            title={
                              sizeRowUiDeletable(r)
                                ? "Remove this size"
                                : "Cannot remove: this size has goods receipt history"
                            }
                            onClick={() => removeSize(r)}
                          >
                            {deletingSizeId === r.id ? "Removing…" : "Remove"}
                          </button>
                          <button
                            type="button"
                            className={inv2TableActionButtonClass(
                              r.grnLinks.length > 0 || r.poLinks.some((p) => isOpenPoStatus(p.status))
                            )}
                            disabled={
                              r.grnLinks.length === 0 &&
                              !r.poLinks.some((p) => isOpenPoStatus(p.status))
                            }
                            onClick={() => openReceivingForRow(r)}
                          >
                            View GRN
                          </button>
                          <button
                            type="button"
                            className={inv2TableActionButtonClass(Boolean(r.jobId))}
                            disabled={!r.jobId}
                            onClick={() => openJob(r.jobId)}
                          >
                            View Job
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </InventoryV2SectionCard>

      <InventoryV2PurchaseOrdersGrnsModal
        open={receivingModal != null}
        onClose={() => setReceivingModal(null)}
        itemLabel={receivingModal?.sizeLabel ?? ""}
        grnLinks={receivingModal?.grnLinks ?? []}
        poLinks={receivingModal?.poLinks ?? []}
        onGrnClick={(grnId) => {
          openGrn(grnId);
          setReceivingModal(null);
        }}
        onPoClick={(poId) => {
          openPo(poId);
          setReceivingModal(null);
        }}
      />

      {parentId && (
        <CreateItemModalV2
          open={addOpen}
          mode="inventory-v2"
          addSizeParentId={parentId}
          onClose={() => setAddOpen(false)}
          onCreated={() => {
            setAddOpen(false);
            loadSizes();
            onSizesChanged?.();
          }}
        />
      )}
    </>
  );
};
