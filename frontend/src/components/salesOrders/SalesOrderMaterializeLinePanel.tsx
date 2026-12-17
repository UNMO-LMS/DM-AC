import React, { useState } from "react";
import { Loader2, X } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "antd"; /* change52 */
import { salesOrderService } from "../../api/salesOrderService";
import { itemDetailHref } from "../../lib/itemDetailUtils";
import { appendSalesOrderLineNote } from "../../lib/manualCatalogItemFlow";

export const PERMANENT_MATERIALIZE_NOTE =
  "Promoted from temporary line to a permanent catalog item.";
export const TEMPORARY_MATERIALIZE_NOTE = "Left as temporary catalog item for this sales order.";

type Props = {
  orderId: number;
  lineId: number;
  itemTitle: string;
  onMaterialized: (result: { itemId: number; pricingMode: string }) => void | Promise<void>;
  onKeptTemporary: () => void | Promise<void>;
  onDismiss?: () => void;
  /** Renders inside Lines without jobs — no extra card chrome. */
  embedded?: boolean;
};

export const SalesOrderMaterializeLinePanel: React.FC<Props> = ({
  orderId,
  lineId,
  itemTitle,
  onMaterialized,
  onKeptTemporary,
  onDismiss,
  embedded = false,
}) => {
  const [busy, setBusy] = useState(false);
  const label = itemTitle.trim() || "this item";

  const handleYes = async () => {
    setBusy(true);
    try {
      const res = await salesOrderService.materializeManualItem(orderId, lineId);
      const targetId = res.itemId;
      await appendSalesOrderLineNote(orderId, lineId, PERMANENT_MATERIALIZE_NOTE);
      toast.success("Line promoted to a permanent catalog item.");
      if (targetId) {
        window.open(
          res.itemPath || itemDetailHref(targetId, { tab: "bom" }),
          "_blank",
          "noopener,noreferrer"
        );
      }
      await onMaterialized({
        itemId: targetId,
        pricingMode: res.pricingMode || "manual",
      });
    } catch (err: unknown) {
      const msg =
        err &&
        typeof err === "object" &&
        "response" in err &&
        (err as { response?: { data?: { message?: string } } }).response?.data?.message;
      toast.error(
        (typeof msg === "string" && msg) || (err instanceof Error ? err.message : "Failed to promote item.")
      );
    } finally {
      setBusy(false);
    }
  };

  const handleNo = async () => {
    setBusy(true);
    try {
      await appendSalesOrderLineNote(orderId, lineId, TEMPORARY_MATERIALIZE_NOTE);
      toast("Continuing with temporary item.");
      await onKeptTemporary();
    } finally {
      setBusy(false);
    }
  };

  if (embedded) {
    return (
      <div
        className="so-add-line-jobs__fulfill"
        role="group"
        aria-label={`Permanent catalog choice for ${label}`}
      >
        <div className="so-add-line-jobs__fulfill-head">
          <div className="min-w-0">
            <p className="so-add-line-jobs__fulfill-title m-0">Make &ldquo;{label}&rdquo; permanent?</p>
            <p className="so-add-line-jobs__fulfill-meta m-0">
              <strong>Yes</strong> promotes this line to a <strong>permanent catalog item</strong> with a linked catalog
              record (BOM/routing opens in a new tab). Complete BOM and routing there, then create the job.{" "}
              <strong>No</strong> keeps it temporary and continues. A note is saved on the line.
            </p>
          </div>
          {onDismiss ? (
            <Button
              type="text"
              size="small"
              onClick={onDismiss}
              disabled={busy}
              aria-label="Dismiss"
              icon={<X className="w-3.5 h-3.5" />}
            />
          ) : null}
        </div>
        <div className="so-add-line-jobs__fulfill-actions">
          <Button disabled={busy} onClick={() => void handleNo()}>
            No, keep temporary
          </Button>
          <Button type="primary" loading={busy} onClick={() => void handleYes()}>
            Yes, make permanent
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="so-inline-production-panel q-quotation-card q-quotation-card--flush mb-4">
      <div className="so-inline-production-panel__header border-b border-gray-100">
        <h3 className="q-card-title-lg m-0">Make “{label}” permanent?</h3>
        {onDismiss ? (
          <button type="button" className="so-inline-form__close" onClick={onDismiss} aria-label="Dismiss">
            <X className="w-4 h-4" />
          </button>
        ) : null}
      </div>
      <div className="so-inline-production-panel__body">
        <p className="text-sm text-gray-700 m-0 leading-relaxed">
          <strong>Yes</strong> promotes this line to a <strong>permanent catalog item</strong> with a linked catalog record
          (BOM/routing opens in a new tab). Complete BOM and routing there, then create the job.{" "}
          <strong>No</strong> keeps it temporary and continues. A note is saved on the line.
        </p>
      </div>
      <div className="so-inline-production-panel__footer">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleNo()}
          className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100"
        >
          No, keep temporary
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleYes()}
          className="px-5 py-2 rounded-xl bg-[#A00000] text-white text-xs font-bold hover:bg-[#8A0000] disabled:opacity-50 inline-flex items-center gap-2"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
          Yes, make permanent
        </button>
      </div>
    </div>
  );
};