import React, { useEffect, useState } from "react";
import { Eye, Package, Plus } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";
import toast from "react-hot-toast";
import { goodsReceiptService } from "../../api/goodsReceiptService";
import {
  grnDisplayNumber,
  grnDisplayStatus,
  grnTotalsFromItems,
  type GoodsReceipt,
} from "../../types/goodsReceipt.types";
import type { GrnModalMode } from "../../lib/grnFormUtils";

export type PoGrnPanelState =
  | { open: false }
  | { open: true; mode: GrnModalMode; grnId?: number | null };

type Props = {
  poId: number;
  poNumber: string;
  poStatus: string;
  orderedUnits?: number;
  acceptedUnits?: number;
  rejectedUnits?: number;
  pendingUnits?: number;
  canCreateGrn?: boolean;
  defaultCollapsed?: boolean;
  /** Bump to reload the GRN list. */
  refreshKey?: number;
  expandKey?: number;
  panel?: PoGrnPanelState;
  onPanelChange?: (next: PoGrnPanelState) => void;
  onCreateGrn?: () => void;
  /** Red border + callout when status requires GRN but receipt is incomplete. */
  attentionRequired?: boolean;
  deliveredPercent: number;
};

export const PurchaseOrderGoodsReceiveCard: React.FC<Props> = ({
  poId,
  poNumber,
  poStatus,
  deliveredPercent,
  orderedUnits = 0,
  acceptedUnits = 0,
  rejectedUnits = 0,
  pendingUnits = 0,
  canCreateGrn = true,
  defaultCollapsed = false,
  refreshKey = 0,
  expandKey = 0,
  panel = { open: false },
  onPanelChange,
  onCreateGrn,
  attentionRequired = false,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<GoodsReceipt[]>([]);

  useEffect(() => {
    if (attentionRequired) setCollapsed(false);
  }, [attentionRequired]);

  useEffect(() => {
    if (expandKey > 0) setCollapsed(false);
  }, [expandKey]);

  useEffect(() => {
    if (panel.open) setCollapsed(false);
  }, [panel.open]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const list = await goodsReceiptService.listByPurchaseOrder(poId);
        if (!cancelled) setRows(list);
      } catch {
        if (!cancelled) {
          toast.error("Failed to load goods receipts");
          setRows([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [poId, refreshKey]);

  const clampedPercent = Math.min(100, Math.max(0, Math.round(deliveredPercent)));

  const openCreate = () => {
    if (onCreateGrn) {
      onCreateGrn();
      return;
    }
    onPanelChange?.({
      open: true,
      mode: rows.length === 0 ? "first" : "new",
    });
  };

  const openView = (grnId: number) => {
    onPanelChange?.({ open: true, mode: "view", grnId });
  };

  const createGrnLabel = rows.length === 0 ? "Receive Goods" : "Create GRN";

  return (
    <div
      className={`q-quotation-card${attentionRequired ? " ring-2 ring-[#A00000] border-[#A00000]" : ""}`}
    >
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? "Expand Goods Receive" : "Collapse Goods Receive"}
        trailing={
          canCreateGrn ? (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1 px-3 py-1 rounded text-xs font-semibold bg-[#A00000] text-white hover:bg-[#8A0000] shadow-sm transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              {createGrnLabel}
            </button>
          ) : null
        }
      >
        <div>
          <h2 className="q-card-title">Goods Receive</h2>
          <p className="text-[11px] text-gray-500 mt-0.5 m-0">
            {poNumber || `PO#${poId}`} · PO status: {poStatus}
          </p>
        </div>
      </QuotationCollapsibleCardHeader>

      <div
        className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body space-y-3">
            {attentionRequired ? (
              <div className="rounded-lg border border-[#A00000]/30 bg-red-50 px-3 py-2.5">
                <p className="text-xs font-bold text-[#8B0000] m-0">Goods Receive required</p>
                <p className="text-[11px] text-red-900/90 mt-0.5 m-0">
                  Record what arrived so inventory and job material assignment can update.
                </p>
              </div>
            ) : null}

            <div className="rounded-lg border border-gray-100 bg-gray-50 p-3">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span
                  className={`text-[11px] font-semibold ${
                    clampedPercent >= 100 ? "text-emerald-700" : "text-[#8B0000]"
                  }`}
                >
                  {acceptedUnits} of {orderedUnits} accepted
                </span>
                <span className="text-[10px] font-semibold text-gray-500">
                  {rows.length} created
                </span>
              </div>
              <div className="h-2 rounded-full bg-gray-200 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    clampedPercent >= 100 ? "bg-emerald-600" : "bg-[#A00000]"
                  }`}
                  style={{ width: `${clampedPercent}%` }}
                />
              </div>
              <p className="text-[10px] text-gray-500 mt-2 m-0">
                {rejectedUnits} rejected · {pendingUnits} still to accept
              </p>
            </div>

            <div className="space-y-2 pt-1">
              {loading ? (
                <GrnListSpinner />
              ) : rows.length === 0 ? (
                <GrnListEmpty />
              ) : (
                <div className="space-y-2">
                  {rows.map((grn) => {
                    const nums = grnDisplayNumber(grn);
                    const status = grnDisplayStatus(grn).label;
                    const totals = grnTotalsFromItems(grn);
                    return (
                      <div
                        key={grn.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-gray-100 bg-white px-3 py-2.5 shadow-sm"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <Package className="w-4 h-4 text-[#A00000] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-gray-900 truncate m-0">{nums.grn}</p>
                            <p className="text-[10px] text-gray-500 m-0">
                              {grn.receivedDate ? String(grn.receivedDate).slice(0, 10) : "—"} · {status}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-semibold text-gray-700 text-right">
                            {totals.totalAccepted} accepted · {totals.totalRejected} rejected
                          </span>
                          <button
                            type="button"
                            onClick={() => openView(grn.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold text-[#A00000] border border-red-100 hover:bg-red-50 transition-colors"
                          >
                            <Eye className="w-3 h-3" />
                            View
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

function GrnListSpinner() {
  return (
    <div className="flex justify-center py-6">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#A00000]" />
    </div>
  );
}

function GrnListEmpty() {
  return (
    <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50 px-3 py-6 text-center">
      <p className="text-xs text-gray-500 m-0">No goods receipts yet.</p>
    </div>
  );
}