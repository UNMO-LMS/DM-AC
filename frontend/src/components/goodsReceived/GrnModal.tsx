import React, { useEffect, useRef, useState } from "react";
import { Package, Paperclip, Save, X } from "lucide-react";
import toast from "react-hot-toast";
import { showSuccessToast } from "../ui/CustomToast";
import { showConfirmModal } from "../ui/ConfirmModal";
import { goodsReceiptService } from "../../api/goodsReceiptService";
import { GrnFormDetailsGrid } from "./GrnFormDetailsGrid";
import { GrnItemsEditor } from "./GrnItemsEditor";
import { GrnAttachmentList } from "./GrnAttachmentList";
import { useEmployees } from "../../hooks/useEmployees";
import type { GrnItemDraft } from "../../types/goodsReceipt.types";
import {
  grnHasPendingQty,
  grnLinePendingQty,
  loadGrnModalDraft,
  resolveGrnSourceLabel,
  shouldLockGrnReceivedQty,
  validateGrnItems,
  type GrnModalMode,
} from "../../lib/grnFormUtils";

interface Props {
  open: boolean;
  poId: number;
  poNumber: string;
  poStatus: string;
  mode: GrnModalMode;
  grnId?: number | null;
  vendorName?: string | null;
  customerName?: string | null;
  poType?: string | null;
  isBlankPo?: boolean;
  onClose: () => void;
  onSaved: (result: { poStatus?: string }) => void;
}

export const GrnModal: React.FC<Props> = ({
  open,
  poId,
  poNumber,
  poStatus,
  mode,
  grnId,
  vendorName = "",
  customerName = "",
  poType = null,
  isBlankPo = false,
  onClose,
  onSaved,
}) => {
  const readOnly = mode === "view";
  const lockReceivedQty = shouldLockGrnReceivedQty(mode, poStatus);
  const { employees, loading: employeesLoading } = useEmployees();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [editGrnId, setEditGrnId] = useState<number | null>(null);
  const [grnNumber, setGrnNumber] = useState("");
  const [lotNumber, setLotNumber] = useState("");
  const [receivedDate, setReceivedDate] = useState("");
  const [receivedBy, setReceivedBy] = useState("");
  const [status, setStatus] = useState("Received");
  const [notes, setNotes] = useState("");
  const [attachments, setAttachments] = useState<string[]>([]);
  const [items, setItems] = useState<GrnItemDraft[]>([]);
  const formLocked = readOnly;
  const canEditExpectedDates =
    readOnly && items.some((it) => it.id != null && grnLinePendingQty(it) > 0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open || formLocked || loading || items.length === 0) return;
    // Status follows the quantities. A short line stays Partially Received so the PO is not closed.
    setStatus(grnHasPendingQty(items) ? "Partially Received" : "Received");
  }, [open, formLocked, loading, items]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    (async () => {
      setLoading(true);
      try {
        const draft = await loadGrnModalDraft(poId, poStatus, mode, grnId);
        if (cancelled) return;
        setEditGrnId(draft.editGrnId);
        setGrnNumber(draft.grnNumber);
        setLotNumber(draft.lotNumber);
        setReceivedDate(draft.receivedDate);
        setReceivedBy(draft.receivedBy);
        setStatus(draft.status);
        setNotes(draft.notes);
        setAttachments(draft.attachments);
        setItems(draft.items);
      } catch (err: any) {
        if (!cancelled) {
          toast.error(err?.message || "Failed to load goods receipt form");
          onCloseRef.current();
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, poId, poStatus, mode, grnId]);

  const handleAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || formLocked) return;
    setUploading(true);
    try {
      const res = await goodsReceiptService.uploadAttachment(poId, file);
      if (res.filePath) {
        setAttachments((prev) => [...prev, res.filePath!]);
        toast.success("Attachment uploaded");
      }
    } catch {
      toast.error("Failed to upload attachment");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const submitGrn = async (forceReceived = false) => {
    if (formLocked) {
      toast.error("This goods receipt is view-only.");
      return;
    }
    const validationError = validateGrnItems(items, poStatus);
    if (validationError) {
      toast.error(validationError);
      return;
    }

    setSaving(true);
    try {
      const hasPending = grnHasPendingQty(items);
      const normalizedStatus = forceReceived || !hasPending ? "Received" : "Partially Received";
      const payload = {
        grnNumber,
        lotNumber,
        receivedDate,
        receivedBy: receivedBy || undefined,
        status: normalizedStatus,
        notes: notes || null,
        attachments,
        items,
        ...(forceReceived ? { forceReceived: true } : {}),
      };

      let response: any;
      if (editGrnId) {
        response = await goodsReceiptService.update(poId, { ...payload, grnId: editGrnId });
      } else {
        response = await goodsReceiptService.create(poId, payload);
      }

      showSuccessToast(editGrnId ? "Goods receipt updated" : "Goods receipt saved");
      onSaved({ poStatus: response?.poStatus });
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save goods receipt");
    } finally {
      setSaving(false);
    }
  };

  const saveExpectedDatesOnly = async () => {
    if (!editGrnId) {
      toast.error("Cannot save dates for this goods receipt.");
      return;
    }
    const lines = items.filter((it) => it.id != null && grnLinePendingQty(it) > 0);
    if (lines.length === 0) return;
    const missing = lines.some(
      (it) => !String(it.expectedRemainingDate || "").match(/^\d{4}-\d{2}-\d{2}$/)
    );
    if (missing) {
      toast.error("Select an Expected By date for each line with pending quantity.");
      return;
    }
    setSaving(true);
    try {
      await Promise.all(
        lines.map((it) =>
          goodsReceiptService.patchItemExpectedDate(
            poId,
            editGrnId,
            Number(it.id),
            String(it.expectedRemainingDate).slice(0, 10)
          )
        )
      );
      showSuccessToast("Expected By dates saved");
      onSaved({});
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save Expected By dates");
    } finally {
      setSaving(false);
    }
  };

  const handleSave = () => {
    const hasPending = grnHasPendingQty(items);
    const choseReceived = !String(status || "").toLowerCase().includes("partial");
    if (choseReceived && hasPending) {
      showConfirmModal({
        title: "Incomplete acceptance on this PO",
        message:
          "Some ordered quantity is not yet accepted. The purchase order will stay Partially Received until all lines are fully accepted. Continue?",
        confirmText: "Save GRN",
        cancelText: "Cancel",
        type: "warning",
        onConfirm: () => submitGrn(false),
      });
      return;
    }
    submitGrn(choseReceived && !hasPending);
  };

  if (!open) return null;

  const title =
    mode === "view"
      ? "View Goods Receive"
      : mode === "edit"
        ? "Edit Goods Receive"
        : mode === "new"
          ? "Create New GRN"
          : "Goods Receive";

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div data-grn-modal className="relative bg-[#F8FAFC] rounded-3xl shadow-2xl w-full max-w-6xl max-h-[92vh] overflow-hidden flex flex-col">
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-gray-200 bg-white">
          <div>
            <div className="flex items-center gap-2 text-[#A00000] font-bold text-xs uppercase tracking-wide">
              <Package className="w-4 h-4" />
              Goods Receive
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mt-1">{title}</h2>
            <p className="text-sm text-gray-500 mt-0.5">
              {poNumber} · PO status: {poStatus}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-gray-50 border border-gray-200 text-gray-500 hover:text-gray-800 flex items-center justify-center"
          >
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-6 space-y-5">
          {loading ? (
            <div className="flex justify-center py-16">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
            </div>
          ) : (
            <>
              <GrnFormDetailsGrid
                isBlankPo={isBlankPo}
                vendorName={vendorName}
                customerName={customerName}
                poNumber={poNumber}
                sourceLabel={resolveGrnSourceLabel({
                  poId,
                  poType,
                  isBlankPo,
                  grnNumber,
                })}
                grnNumber={grnNumber}
                onGrnNumberChange={setGrnNumber}
                receivedBy={receivedBy}
                onReceivedByChange={(name) => setReceivedBy(name)}
                employees={employees}
                employeesLoading={employeesLoading}
                receivedDate={receivedDate}
                onReceivedDateChange={setReceivedDate}
                status={status}
                onStatusChange={setStatus}
                lotNumber={lotNumber}
                onLotNumberChange={setLotNumber}
                notes={notes}
                onNotesChange={setNotes}
                formLocked={formLocked}
              />

              <div className="q-quotation-card q-quotation-card--flush">
                <div className="q-quotation-card__body">
                  <h3 className="q-card-title mb-3">Items Received</h3>
                  <GrnItemsEditor
                    items={items}
                    onChange={setItems}
                    readOnly={formLocked}
                    allowExpectedDateEdit={canEditExpectedDates}
                    lockReceivedQty={lockReceivedQty}
                  />
                </div>
              </div>

              <div className="q-quotation-card q-quotation-card--flush">
                <div className="q-quotation-card__body">
                  <h3 className="q-card-title mb-3">Attachments</h3>
                {!formLocked ? (
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 cursor-pointer hover:bg-gray-50">
                    <Paperclip className="w-4 h-4" />
                    <input type="file" className="hidden" disabled={uploading} onChange={handleAttachmentUpload} />
                    {uploading ? "Uploading..." : "Add Attachment"}
                  </label>
                ) : null}
                  <GrnAttachmentList
                    attachments={attachments}
                    poId={poId}
                    readOnly={formLocked}
                    onRemove={(idx) => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                  />
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-200 bg-white">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-full border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            {formLocked ? "Close" : "Cancel"}
          </button>
          {!formLocked ? (
            <button
              type="button"
              disabled={saving || loading || items.length === 0}
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#A00000] text-white text-sm font-semibold hover:bg-[#8A0E1A] disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : editGrnId ? "Update Goods Receive" : "Save Goods Receive"}
            </button>
          ) : canEditExpectedDates ? (
            <button
              type="button"
              disabled={saving || loading}
              onClick={saveExpectedDatesOnly}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#A00000] text-white text-sm font-semibold hover:bg-[#8A0E1A] disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : "Save Expected By dates"}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};
