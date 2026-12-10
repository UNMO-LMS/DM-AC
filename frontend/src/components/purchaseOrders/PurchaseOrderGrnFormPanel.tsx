import React, { useEffect, useRef, useState } from "react";
import { Paperclip, Save } from "lucide-react";
import toast from "react-hot-toast";
import { FormInput } from "../forms/FormInput";
import { FormTextarea } from "../forms/FormTextarea";
import { showSuccessToast } from "../ui/CustomToast";
import { showConfirmModal } from "../ui/ConfirmModal";
import { goodsReceiptService } from "../../api/goodsReceiptService";
import { GrnItemsEditor } from "../goodsReceived/GrnItemsEditor";
import { GrnAttachmentList } from "../goodsReceived/GrnAttachmentList";
import { SearchableEmployeeSelect } from "../shared/SearchableEmployeeSelect";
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
  active: boolean;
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

export const PurchaseOrderGrnFormPanel: React.FC<Props> = ({
  active,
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
    if (!active || formLocked || loading || items.length === 0) return;
    setStatus(grnHasPendingQty(items) ? "Partially Received" : "Received");
  }, [active, formLocked, loading, items]);

  useEffect(() => {
    if (!active) return;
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
      } catch (err: unknown) {
        if (!cancelled) {
          const message =
            err && typeof err === "object" && "message" in err
              ? String((err as { message?: string }).message)
              : "Failed to load goods receipt form";
          toast.error(message);
          onCloseRef.current();
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [active, poId, poStatus, mode, grnId]);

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

      let response: { poStatus?: string } | undefined;
      if (editGrnId) {
        response = await goodsReceiptService.update(poId, { ...payload, grnId: editGrnId });
      } else {
        response = await goodsReceiptService.create(poId, payload);
      }

      showSuccessToast(editGrnId ? "Goods receipt updated" : "Goods receipt saved");
      onSaved({ poStatus: response?.poStatus });
      onClose();
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(typeof message === "string" ? message : "Failed to save goods receipt");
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
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(typeof message === "string" ? message : "Failed to save Expected By dates");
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

  if (!active) return null;

  const title = readOnly ? "View Goods Received" : "Create Goods Received";

  return (
    <div className="space-y-4" data-grn-form-panel>
      <p className="text-[11px] text-gray-500 m-0">
        {title} · {poNumber} · PO status: {poStatus}
      </p>

      <div className="space-y-4">
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#A00000]" />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white rounded-xl border border-gray-200 p-3">
              <FormInput
                label={isBlankPo ? "Customer Name" : "Vendor Name"}
                value={isBlankPo ? customerName || "—" : vendorName || "—"}
                readOnly
              />
              <FormInput label="Purchase Order" value={poNumber || "—"} readOnly />
              <FormInput
                label="Source"
                value={resolveGrnSourceLabel({
                  poId,
                  poType,
                  isBlankPo,
                  grnNumber,
                })}
                readOnly
              />
              <FormInput
                label="GRN Number"
                value={grnNumber}
                onChange={(e) => setGrnNumber(e.target.value)}
                required
                disabled={formLocked}
              />
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Received By</label>
                <SearchableEmployeeSelect
                  employees={employees}
                  loading={employeesLoading}
                  value={receivedBy}
                  onChange={(name) => setReceivedBy(name)}
                  disabled={formLocked}
                  dropdownPortal
                  placeholder="Search employee…"
                />
              </div>
              <FormInput
                label="Received Date"
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                required
                disabled={formLocked}
              />
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Status</label>
                <select
                  value={
                    String(status || "").toLowerCase().includes("partial")
                      ? "Partially Received"
                      : "Received"
                  }
                  disabled={formLocked}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full h-[42px] rounded-xl border border-gray-200 px-3 text-sm bg-white focus:border-[#A00000] focus:outline-none focus:ring-2 focus:ring-[#A00000]/10 disabled:bg-gray-50 disabled:text-gray-500 disabled:cursor-not-allowed"
                >
                  <option value="Partially Received">Partially Received</option>
                  <option value="Received">Received</option>
                </select>
              </div>
              <FormInput
                label="LOT Number"
                value={lotNumber}
                onChange={(e) => setLotNumber(e.target.value)}
                disabled={formLocked}
              />
              <div className="sm:col-span-2">
                <FormTextarea
                  label="Notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  disabled={formLocked}
                />
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-3">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-bold text-gray-900 m-0">Items Received</h4>
                <span className="text-xs font-semibold text-gray-500">
                  {items.length} {items.length === 1 ? "line" : "lines"}
                </span>
              </div>
              {!formLocked ? (
                <p className="text-[11px] text-gray-600 mb-2 m-0">
                  Short shipment: lower <span className="font-semibold">Received</span> below ordered (e.g. 7 of 10).
                  The PO stays partial until the rest is received. If anything is still outstanding, set{" "}
                  <span className="font-semibold">Expected By</span> before saving.
                </p>
              ) : null}
              <GrnItemsEditor
                items={items}
                onChange={setItems}
                readOnly={formLocked}
                allowExpectedDateEdit={canEditExpectedDates}
                lockReceivedQty={lockReceivedQty}
                layout="cards"
              />
            </div>

            {attachments.length > 0 ? (
              <div className="bg-white rounded-xl border border-gray-200 p-3">
                <h4 className="text-sm font-bold text-gray-900 mb-2">Attachments</h4>
                <GrnAttachmentList
                  attachments={attachments}
                  poId={poId}
                  readOnly={formLocked}
                  onRemove={(idx) => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                />
              </div>
            ) : null}
          </>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 px-3 py-3 border-t border-gray-100 bg-white rounded-b-md">
        {!formLocked ? (
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 cursor-pointer hover:text-gray-900 transition-colors">
            <Paperclip className="w-4 h-4 text-gray-500" />
            <input type="file" className="hidden" disabled={uploading} onChange={handleAttachmentUpload} />
            <span>{uploading ? "Uploading..." : "Add Attachment"}</span>
          </label>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
          >
            {formLocked ? "Close" : "Cancel"}
          </button>
          {!formLocked ? (
            <button
              type="button"
              disabled={saving || loading || items.length === 0}
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#8B0000] text-white text-xs font-semibold hover:bg-[#720000] transition-colors shadow-sm disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : editGrnId ? "Update Goods Receive" : "Save Goods Receive"}
            </button>
          ) : canEditExpectedDates ? (
            <button
              type="button"
              disabled={saving || loading}
              onClick={saveExpectedDatesOnly}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#8B0000] text-white text-xs font-semibold hover:bg-[#720000] transition-colors shadow-sm disabled:opacity-50"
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