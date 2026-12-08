import React, { useState, useEffect, useMemo } from "react";
import { AlertTriangle, X, Save, Loader2, Package, Warehouse } from "lucide-react";
import { jobService } from "../../api/jobService";
import toast from "react-hot-toast";

const ON_HAND_KEY = "on-hand";

type StockCategory = "blank_po" | "customer_grn" | "warehouse";

interface GrnOption {
  key: string;
  finishedGoodsLotId?: number | null;
  grnItemId: number | null;
  grnId: number | null;
  lotNumber: string;
  grnNumber: string;
  stockCategory: StockCategory;
  isBlankPoReplacement: boolean;
  batchRemaining: number;
  selectedForJob: number;
  poNumber: string;
  receivedDate: string;
}

interface Props {
  jobId: number | string;
  itemId: number | string;
  itemName: string;
  requiredQty: number;
  /** Sum of quantityDestroyed on this job for the component (counts toward required). */
  destroyedQty?: number;
  /** Open shop-floor tool-breakage halt qty for this BOM line. */
  shopFloorBrokenQty?: number;
  /** Usable qty already assigned on the job (quantityAllocated), before edits in this dialog. */
  usableAssignedQty?: number;
  /** Free-issue jobs show customer / Blank PO sections separately from warehouse. */
  isFreeIssueJob?: boolean;
  onClose: () => void;
  onSuccess: () => void;
  /** When true, renders as a centered dialog instead of bare content. */
  variant?: "dialog" | "embedded";
}

function poIdField(po: Record<string, unknown> | undefined, camel: string, snake: string): unknown {
  if (!po) return undefined;
  return po[camel] ?? po[snake];
}

function resolveStockCategory(
  b: Record<string, unknown>,
  goodsReceipt: Record<string, unknown> | undefined,
  purchaseOrder: Record<string, unknown> | undefined,
  isFreeIssueJob: boolean
): StockCategory {
  const fromApi = b.stockCategory as StockCategory | undefined;
  if (fromApi === "blank_po" || fromApi === "customer_grn" || fromApi === "warehouse") {
    return fromApi;
  }
  if (!isFreeIssueJob) return "warehouse";
  const grnNumber = String(goodsReceipt?.grnNumber ?? "");
  const ownership = String(b.ownershipSource ?? b.ownership_source ?? "");
  const poCustomerId = Number(poIdField(purchaseOrder, "customerId", "customer_id") || 0);
  const poVendorId = Number(poIdField(purchaseOrder, "vendorId", "vendor_id") || 0);
  const hasVendorPo = poVendorId > 0;
  const isBlankPoBatch =
    ownership === "blank_po_replacement" || (poCustomerId > 0 && !hasVendorPo);
  const isCustomerFreeGrn =
    grnNumber.startsWith("GRN-FREE-") ||
    (ownership === "customer_free_issue" && !hasVendorPo && !isBlankPoBatch);
  if (isBlankPoBatch) return "blank_po";
  if (isCustomerFreeGrn) return "customer_grn";
  return "warehouse";
}

function categoryBadge(opt: GrnOption) {
  if (opt.stockCategory === "blank_po") {
    return (
      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-200">
        Blank PO
      </span>
    );
  }
  if (opt.stockCategory === "customer_grn") {
    return (
      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
        Customer GRN
      </span>
    );
  }
  return (
    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
      Warehouse
    </span>
  );
}

function StockSection({
  title,
  hint,
  options,
  emptyMessage,
  quantities,
  setQty,
  fillNeedQty,
}: {
  title: string;
  hint: string;
  options: GrnOption[];
  emptyMessage: string;
  quantities: Record<string, number>;
  setQty: (key: string, val: string, max: number) => void;
  fillNeedQty: (key: string, max: number) => number;
}) {
  return (
    <div className="rounded-xl border border-gray-200 overflow-hidden bg-gray-50/50">
      <div className="px-4 py-2.5 border-b border-gray-200 bg-white">
        <p className="text-sm font-bold text-gray-900">{title}</p>
        {hint ? <p className="text-[11px] text-gray-500 mt-0.5">{hint}</p> : null}
      </div>
      <div className="p-3 space-y-2">
        {options.length === 0 ? (
          <p className="text-xs text-gray-400 text-center py-4 px-2">{emptyMessage}</p>
        ) : (
          options.map((opt) => {
            const maxPick = Math.max(opt.batchRemaining, quantities[opt.key] || 0);
            return (
              <div
                key={opt.key}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border border-gray-200 rounded-xl bg-white"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="text-sm font-bold text-gray-900">{opt.lotNumber}</span>
                    {opt.grnNumber ? (
                      <span className="text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded-md">
                        {opt.grnNumber}
                      </span>
                    ) : null}
                    {categoryBadge(opt)}
                  </div>
                  <p className="text-xs text-gray-500">
                    PO: {opt.poNumber} · Received: {opt.receivedDate}
                  </p>
                  <p className="text-sm text-gray-600 mt-0.5">
                    Available in batch: <span className="font-semibold">{opt.batchRemaining}</span>
                    {opt.selectedForJob > 0 ? (
                      <span className="text-indigo-600 font-medium"> · On job: {opt.selectedForJob}</span>
                    ) : null}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <label className="text-sm font-medium text-gray-600">Qty</label>
                  <input
                    type="number"
                    min={0}
                    max={maxPick}
                    step={1}
                    value={quantities[opt.key] ?? ""}
                    onChange={(e) => setQty(opt.key, e.target.value, maxPick)}
                    className="w-20 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
                    placeholder="0"
                  />
                  <button
                    type="button"
                    onClick={() => setQty(opt.key, String(fillNeedQty(opt.key, maxPick)), maxPick)}
                    className="text-xs font-semibold text-[#A00000] hover:underline"
                  >
                    Fill need
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function mapGrnOptions(raw: unknown[], isFreeIssueJob: boolean): GrnOption[] {
  return (raw || []).map((row) => {
    const b = row as Record<string, unknown>;
    const goodsReceipt = b.goodsReceipt as Record<string, unknown> | undefined;
    const purchaseOrder = goodsReceipt?.purchaseOrder as Record<string, unknown> | undefined;
    const grnItemId = Number(b.id);
    const grnNumber = String(goodsReceipt?.grnNumber ?? "");
    const stockCategory = resolveStockCategory(b, goodsReceipt, purchaseOrder, isFreeIssueJob);
    const isBlankPoReplacement = stockCategory === "blank_po";
    return {
      key: String(grnItemId),
      grnItemId,
      grnId: Number(b.goodsReceiptId ?? goodsReceipt?.id ?? 0) || null,
      lotNumber: String(
        goodsReceipt?.lotNumber ?? goodsReceipt?.grnNumber ?? `GRN-${b.goodsReceiptId ?? b.id}`
      ),
      grnNumber,
      stockCategory,
      isBlankPoReplacement,
      batchRemaining: Number(b.batchRemainingQty ?? b.remainingQty ?? 0),
      selectedForJob: Number(b.selectedForJob ?? 0),
      poNumber: String(purchaseOrder?.poNumber ?? purchaseOrder?.po_number ?? "—"),
      receivedDate: goodsReceipt?.receivedDate
        ? new Date(String(goodsReceipt.receivedDate)).toLocaleDateString("en-GB")
        : "—",
    };
  });
}

export const JobAllocationModal: React.FC<Props> = ({
  jobId,
  itemId,
  itemName,
  requiredQty,
  destroyedQty = 0,
  shopFloorBrokenQty = 0,
  usableAssignedQty = 0,
  isFreeIssueJob = false,
  onClose,
  onSuccess,
  variant = "dialog",
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [options, setOptions] = useState<GrnOption[]>([]);
  const [onHandAvailable, setOnHandAvailable] = useState(0);
  const [warehouseBlocked, setWarehouseBlocked] = useState(false);
  const [preservedOnHand, setPreservedOnHand] = useState(0);
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  useEffect(() => {
    setLoading(true);
    jobService
      .getAllocationOptions(jobId, itemId)
      .then((data: Record<string, unknown>) => {
        const rows = mapGrnOptions((data.data ?? data.options ?? []) as unknown[], isFreeIssueJob);
        const fgLots = (data.finishedGoodsLots as any[]) || [];
        const fgRows: GrnOption[] = fgLots.map((lot) => ({
          key: `fglot:${lot.id}`,
          finishedGoodsLotId: lot.id,
          grnItemId: null,
          grnId: null,
          lotNumber: String(lot.id),
          grnNumber: lot.jobNumber || `Stock job ${lot.productionJobId}`,
          stockCategory: "warehouse",
          isBlankPoReplacement: false,
          batchRemaining: Number(lot.qtyAvailable || 0),
          selectedForJob: Number(lot.selectedForJob || 0),
          poNumber: "Stock job",
          receivedDate: lot.postedAt || "",
        }));
        setOptions([...rows, ...fgRows]);
        setOnHandAvailable(Number(data.unbatchedOnHand || 0));
        setWarehouseBlocked(Boolean(data.warehouseOnHandBlocked));
        setPreservedOnHand(Number(data.unbatchedSelected || 0));
        // Qty boxes are additional pieces only. Stock already on the job stays put.
        setQuantities({});
      })
      .catch((err: { response?: { data?: { message?: string } } }) =>
        toast.error(err?.response?.data?.message || "Failed to load allocation options")
      )
      .finally(() => setLoading(false));
  }, [jobId, itemId, isFreeIssueJob, usableAssignedQty]);

  /** Lots already fully on the job (remaining 0) stay in the save payload, but are not listed. */
  const assignableOptions = useMemo(
    () => options.filter((o) => o.batchRemaining > 0),
    [options]
  );
  const blankPoOptions = useMemo(
    () => assignableOptions.filter((o) => o.stockCategory === "blank_po"),
    [assignableOptions]
  );
  const customerGrnOptions = useMemo(
    () => assignableOptions.filter((o) => o.stockCategory === "customer_grn"),
    [assignableOptions]
  );
  const warehouseOptions = useMemo(
    () => assignableOptions.filter((o) => o.stockCategory === "warehouse"),
    [assignableOptions]
  );

  const destroyed = Math.max(0, Number(destroyedQty) || 0);
  const shopFloorBroken = Math.max(0, Number(shopFloorBrokenQty) || 0);
  const usableOnJob = Math.max(0, Number(usableAssignedQty) || 0);
  const bomRequired = Math.max(0, Number(requiredQty) || 0);

  /** Pieces still required on top of what is already usable on the job. */
  const shortfall = Math.max(
    Math.max(0, bomRequired - usableOnJob),
    Math.max(0, shopFloorBroken - destroyed)
  );
  const maxAdditionalAssignable = shortfall;

  const setQty = (key: string, val: string, max: number) => {
    const parsed = parseInt(val, 10);
    if (Number.isNaN(parsed) || parsed < 0) {
      setQuantities((prev) => ({ ...prev, [key]: 0 }));
      return;
    }
    const capped = Math.min(parsed, Math.floor(max));
    setQuantities((prev) => {
      if (capped <= 0) {
        return { ...prev, [key]: 0 };
      }
      const next: Record<string, number> = { ...prev, [key]: capped };
      let total = Object.values(next).reduce((sum, v) => sum + (Number(v) || 0), 0);
      if (total > maxAdditionalAssignable) {
        for (const k of Object.keys(next)) {
          if (k !== key) next[k] = 0;
        }
        next[key] = Math.min(capped, maxAdditionalAssignable);
      }
      return next;
    });
  };

  const totalSelected = useMemo(
    () => Object.values(quantities).reduce((sum, val) => sum + (Number(val) || 0), 0),
    [quantities]
  );

  const needForJob = useMemo(() => {
    return Math.max(0, shortfall - totalSelected);
  }, [shortfall, totalSelected]);

  const fillNeedQty = (key: string, max: number) => {
    const current = Number(quantities[key] || 0);
    const othersSelected = totalSelected - current;
    const room = Math.max(0, maxAdditionalAssignable - othersSelected);
    return Math.min(max, room);
  };

  const handleSave = async () => {
    if (totalSelected <= 0) {
      toast.error("Enter at least one quantity to assign to this job.");
      return;
    }
    if (totalSelected > maxAdditionalAssignable) {
      toast.error(
        `Allocate ${maxAdditionalAssignable} more. ${usableOnJob} already on the job covers part of the ${bomRequired} required.`
      );
      return;
    }
    setSaving(true);
    try {
      const payload: Array<{
        itemId: number | string;
        grnItemId: number | null;
        finishedGoodsLotId?: number | null;
        quantity: number;
      }> = [];
      for (const opt of options) {
        const extra = Number(quantities[opt.key] || 0);
        const qty = Number(opt.selectedForJob || 0) + extra;
        if (qty <= 0) continue;
        if (opt.finishedGoodsLotId != null) {
          payload.push({
            itemId,
            grnItemId: null,
            finishedGoodsLotId: opt.finishedGoodsLotId,
            quantity: qty,
          });
          continue;
        }
        if (opt.grnItemId == null) continue;
        payload.push({ itemId, grnItemId: opt.grnItemId, quantity: qty });
      }
      const onHandQty = preservedOnHand + Number(quantities[ON_HAND_KEY] || 0);
      if (onHandQty > 0) {
        payload.push({ itemId, grnItemId: null, quantity: onHandQty });
      }

      await jobService.saveManualAllocations(jobId, payload);
      toast.success(
        "Material assigned to this job. If BOM coverage was restored, the shop-floor halt is cleared — use Allocate Resources when ready."
      );
      onSuccess();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save allocations");
    } finally {
      setSaving(false);
    }
  };

  const content = (
    <>
      <div className="flex items-start justify-between gap-3 mb-5">
        <div>
          <h2 className="text-xl font-bold text-gray-900 leading-tight">{itemName}</h2>
          <p className="text-sm text-gray-500 mt-1">Assign material to job</p>
        </div>
        <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600 shrink-0 p-1">
          <X className="w-5 h-5" />
        </button>
      </div>

      {shopFloorBroken > 0 ? (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 flex gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
          <p>
            <span className="font-bold">{shopFloorBroken} unit(s) broken</span> on the shop floor.
            Assign <span className="font-bold">{shortfall}</span> replacement below to restore BOM coverage.
          </p>
        </div>
      ) : null}

      <div className="mb-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500">BOM required</p>
          <p className="text-2xl font-bold text-gray-900">{bomRequired}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600/80">On job (usable)</p>
          <p className="text-2xl font-bold text-slate-800">{usableOnJob}</p>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50/80 px-4 py-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-red-600/80">Destroyed (history)</p>
          <p className="text-2xl font-bold text-red-600">{destroyed}</p>
        </div>
        <div className="rounded-xl border border-[#f5c6c6] bg-[#fffafa] px-4 py-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#A00000]/70">Still need</p>
          <p className={`text-2xl font-bold ${needForJob <= 0 ? "text-emerald-600" : "text-[#A00000]"}`}>
            {needForJob}
          </p>
        </div>
      </div>
      {shortfall > 0 ? (
        <p className="text-xs text-gray-500 mb-4 -mt-2">
          Select up to <strong>{shortfall}</strong>.
        </p>
      ) : null}

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#A00000]" />
        </div>
      ) : (
        <div className="space-y-3 mb-6 max-h-[min(50vh,420px)] overflow-y-auto pr-1">
          {!warehouseBlocked && onHandAvailable > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-slate-200 flex items-center justify-center shrink-0">
                  <Warehouse className="w-5 h-5 text-slate-600" />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                    <p className="text-sm font-bold text-gray-900">Warehouse on-hand (no GRN batch)</p>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                      Company Warehouse Stock
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">Opening / adjusted stock not tied to a receipt</p>
                  <p className="text-sm text-gray-600 mt-1">
                    Available: <span className="font-semibold">{onHandAvailable}</span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <label className="text-sm font-medium text-gray-600">Qty</label>
                <input
                  type="number"
                  min={0}
                  max={onHandAvailable}
                  step={1}
                  value={quantities[ON_HAND_KEY] ?? ""}
                  onChange={(e) => setQty(ON_HAND_KEY, e.target.value, onHandAvailable)}
                  className="w-20 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
                  placeholder="0"
                />
                <button
                  type="button"
                  onClick={() =>
                    setQty(ON_HAND_KEY, String(fillNeedQty(ON_HAND_KEY, onHandAvailable)), onHandAvailable)
                  }
                  className="text-xs font-semibold text-[#A00000] hover:underline"
                >
                  Fill need
                </button>
              </div>
            </div>
          )}

          {assignableOptions.length === 0 && (warehouseBlocked || onHandAvailable <= 0) ? (
            <div className="text-center py-10 text-gray-500 flex flex-col items-center border border-dashed border-gray-200 rounded-xl">
              <Package className="w-10 h-10 mb-3 text-gray-300" />
              <p>No stock found for this component.</p>
              <p className="text-xs mt-1">Receive a GRN or create a purchase order first.</p>
            </div>
          ) : (
            <>
              {isFreeIssueJob ? (
                <>
                  {blankPoOptions.length > 0 ? (
                    <StockSection
                      title="Blank PO"
                      hint=""
                      options={blankPoOptions}
                      emptyMessage=""
                      quantities={quantities}
                      setQty={setQty}
                      fillNeedQty={fillNeedQty}
                    />
                  ) : null}
                  {customerGrnOptions.length > 0 ? (
                    <StockSection
                      title="Customer free-issue GRN"
                      hint=""
                      options={customerGrnOptions}
                      emptyMessage=""
                      quantities={quantities}
                      setQty={setQty}
                      fillNeedQty={fillNeedQty}
                    />
                  ) : null}
                  {warehouseOptions.length > 0 ? (
                    <StockSection
                      title="Company warehouse"
                      hint=""
                      options={warehouseOptions}
                      emptyMessage=""
                      quantities={quantities}
                      setQty={setQty}
                      fillNeedQty={fillNeedQty}
                    />
                  ) : null}
                </>
              ) : (
                <StockSection
                  title="GRN batches"
                  hint=""
                  options={assignableOptions}
                  emptyMessage="No batches available."
                  quantities={quantities}
                  setQty={setQty}
                  fillNeedQty={fillNeedQty}
                />
              )}
            </>
          )}
        </div>
      )}

      <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || loading}
          className="flex items-center gap-2 px-5 py-2 bg-[#A00000] text-white text-sm font-semibold rounded-xl hover:bg-[#8A0E1A] disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save selection
        </button>
      </div>
    </>
  );

  if (variant === "embedded") {
    return <div className="p-1">{content}</div>;
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6">
        {content}
      </div>
    </div>
  );
};
