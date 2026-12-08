import React, { useState, useMemo } from "react";
import {
  X,
  Layers,
  Tag,
  Wrench,
  Settings,
  AlertCircle,
  FileText,
  ArrowRight,
  Loader2,
  PackagePlus,
  PackageCheck,
} from "lucide-react";
import toast from "react-hot-toast";
import { api } from "../../../lib/api";
import type { JobComponentBreakdown } from "../../../types/job.types";

interface Props {
  salesOrderItemId: number;
  itemTitle?: string | null;
  orderedQty: number;
  jobNumber?: string | null;
  components?: JobComponentBreakdown[];
  isAlreadyReceived?: boolean;
  onClose: () => void;
  onSuccess: (result?: any) => void;
}

export const ReceiveFreeIssueModal: React.FC<Props> = ({
  salesOrderItemId,
  itemTitle,
  orderedQty,
  jobNumber,
  components = [],
  isAlreadyReceived: propIsAlreadyReceived,
  onClose,
  onSuccess,
}) => {
  const freeIssueComponents = useMemo(() => {
    return components.filter((c) => c.availabilitySource !== "warehouse");
  }, [components]);

  const hasBomComponents = freeIssueComponents.length > 0;

  const isAlreadyReceived =
    propIsAlreadyReceived ??
    (hasBomComponents &&
      freeIssueComponents.every((c) => Number(c.freeIssueGrnReceivedQty ?? 0) >= Number(c.requiredQuantity || 1)));

  const [parentQuantity, setParentQuantity] = useState<number>(orderedQty || 1);
  const [componentQuantities, setComponentQuantities] = useState<Record<number, number>>(() => {
    const map: Record<number, number> = {};
    for (const c of freeIssueComponents) {
      const received = Number(c.freeIssueGrnReceivedQty ?? 0);
      const required = Number(c.requiredQuantity || orderedQty || 1);
      map[c.componentItemId] = isAlreadyReceived ? received : Math.max(0, required - received);
    }
    return map;
  });

  const formattedJobNumber = jobNumber
    ? (jobNumber.toLowerCase().startsWith("job") ? jobNumber : `Job ${jobNumber}`)
    : "";

  const [notes, setNotes] = useState<string>(`Received directly inside ${formattedJobNumber || "Job"}`);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isAlreadyReceived) {
      onClose();
      return;
    }

    const totalStillNeeded = Object.values(componentQuantities).reduce((s, q) => s + Number(q || 0), 0);
    if (hasBomComponents && totalStillNeeded <= 0) {
      toast.error(
        "Customer material is already fully received for this job. Receive replacements through the linked Blank PO instead."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post("/api/goods-receipts/free-issue", {
        salesOrderItemId,
        quantity: parentQuantity,
        componentQuantities: hasBomComponents ? componentQuantities : undefined,
        notes: notes.trim() || undefined,
      });

      if (res.data?.ok) {
        toast.success("Free Issue materials received & allocated to Job!");
        onSuccess(res.data);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to receive Free Issue material");
    } finally {
      setSubmitting(false);
    }
  };

  const primaryColor = isAlreadyReceived ? "#0D6E38" : "#990000";

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-[fadeIn_150ms_ease]">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl overflow-hidden border border-gray-100 animate-[scaleUp_150ms_ease]">
        {/* Header: Red when receiving, Green when already received */}
        <div
          className="px-7 py-5 text-white flex items-center justify-between"
          style={{ backgroundColor: primaryColor }}
        >
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center shadow-xs shrink-0">
              {isAlreadyReceived ? (
                <PackageCheck className="w-6 h-6 text-[#0D6E38]" />
              ) : (
                <PackagePlus className="w-6 h-6 text-[#990000]" />
              )}
            </div>
            <div>
              <h3 className="font-bold text-xl leading-tight">
                {isAlreadyReceived ? "Received Free Issue" : "Receive Free Issue"}
              </h3>
              <p className="text-xs text-white/85 mt-0.5 font-normal">Customer supplied material receipt</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Form */}
        <form onSubmit={handleSubmit} className="p-7 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Target Item Card */}
          <div
            className={`rounded-2xl p-4 flex items-center justify-between border ${
              isAlreadyReceived
                ? "bg-emerald-50/40 border-emerald-100"
                : "bg-[#FFF8F8] border-red-100/70"
            }`}
          >
            <div className="flex items-center gap-3">
              <Tag className="w-5 h-5" style={{ color: primaryColor }} />
              <div>
                <span className="text-gray-500 block text-xs font-medium">Target Item</span>
                <span className="font-bold text-base text-gray-900">{itemTitle || "ABC-1234589"}</span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-gray-500 block text-xs font-medium">
                {isAlreadyReceived ? "Received Quantity" : "Ordered Quantity"}
              </span>
              <span className="font-bold text-sm" style={{ color: primaryColor }}>
                {orderedQty} Units
              </span>
            </div>
          </div>

          {/* BOM Components Section */}
          {hasBomComponents ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-gray-900">
                <Layers className="w-5 h-5" style={{ color: primaryColor }} />
                <span>BOM Components Material Quantities</span>
              </div>
              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {freeIssueComponents.map((comp, idx) => {
                  const required = Number(comp.requiredQuantity || 0);
                  const alreadyReceived = Number(comp.freeIssueGrnReceivedQty ?? 0);
                  const remaining = Math.max(0, required - alreadyReceived);
                  const val = componentQuantities[comp.componentItemId] ?? remaining;
                  const IconComponent = idx % 2 === 0 ? Wrench : Settings;
                  return (
                    <div
                      key={comp.componentItemId}
                      className="p-4 bg-white rounded-xl border border-gray-200 flex items-center justify-between gap-4 shadow-2xs hover:border-gray-300 transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center text-gray-700 shrink-0">
                          <IconComponent className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-gray-900 truncate">{comp.componentItemName}</p>
                          {isAlreadyReceived ? (
                            <p className="text-xs text-emerald-700 font-medium">
                              Received {alreadyReceived} of {required}
                            </p>
                          ) : alreadyReceived > 0 ? (
                            <p className="text-xs text-gray-500 font-medium">
                              Required {required} · Received {alreadyReceived} ·{" "}
                              <span className="text-[#990000] font-semibold">Pending {remaining}</span>
                            </p>
                          ) : (
                            <p className="text-xs text-gray-500 font-medium">Required: {required}</p>
                          )}
                        </div>
                      </div>
                      <div className="w-28 shrink-0">
                        <input
                          type="number"
                          min={0}
                          value={val}
                          readOnly={isAlreadyReceived}
                          onChange={(e) =>
                            setComponentQuantities((prev) => ({
                              ...prev,
                              [comp.componentItemId]: Number(e.target.value),
                            }))
                          }
                          className={`w-full px-3 py-2 rounded-lg border border-gray-300 text-sm font-bold text-center text-gray-900 focus:outline-none ${
                            isAlreadyReceived
                              ? "bg-gray-50 cursor-default"
                              : "focus:border-[#990000] focus:ring-1 focus:ring-[#990000]"
                          }`}
                          title={
                            alreadyReceived > 0 && !isAlreadyReceived
                              ? `Enter qty to receive now (pending ${remaining})`
                              : undefined
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-950 leading-relaxed">
                No BOM components are linked to this item yet. Free Issue receives the customer-supplied component
                materials. Add a BOM on the finished-good item to receive line by line.
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wide">
                  Received Quantity <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  value={parentQuantity}
                  readOnly={isAlreadyReceived}
                  onChange={(e) => setParentQuantity(Number(e.target.value))}
                  required
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-gray-900 focus:outline-none"
                  placeholder="e.g. 1"
                />
              </div>
            </div>
          )}

          {/* Notes Banner (shown in receive mode) */}
          {!isAlreadyReceived && (
            <div className="bg-[#FFF5F5] border border-red-100 rounded-xl p-3.5 flex items-start gap-2.5 text-xs">
              <AlertCircle className="w-4 h-4 text-[#990000] shrink-0 mt-0.5" />
              <p className="text-gray-700 leading-relaxed">
                <strong className="text-[#990000] font-bold">Notes: </strong>
                Receiving more than the required quantity (scrap / overage allowance is supported and recorded on the
                GRNA
              </p>
            </div>
          )}

          {/* Receipt Notes / Delivery Slip # */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-gray-900">
              <FileText className="w-5 h-5" style={{ color: primaryColor }} />
              <span>Receipt Notes / Delivery Slip #</span>
            </div>
            <textarea
              rows={2}
              value={notes}
              readOnly={isAlreadyReceived}
              onChange={(e) => setNotes(e.target.value)}
              className={`w-full px-4 py-3 rounded-xl border border-gray-200 text-xs text-gray-800 placeholder:text-gray-400 focus:outline-none transition-all resize-none ${
                isAlreadyReceived ? "bg-gray-50 cursor-default" : "focus:border-[#990000] focus:ring-1 focus:ring-[#990000]"
              }`}
              placeholder={`Received directly inside ${formattedJobNumber || "Job"}`}
            />
          </div>

          {/* Action Footer */}
          <div className="pt-4 flex items-center justify-end gap-3 border-t border-gray-100">
            {isAlreadyReceived ? (
              <button
                type="button"
                onClick={onClose}
                className="px-8 py-2.5 bg-[#0D6E38] hover:bg-[#0A562C] text-white font-bold text-sm rounded-xl shadow-xs transition-colors"
              >
                Received Resources
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 text-sm font-semibold text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-7 py-2.5 bg-[#990000] hover:bg-[#800000] text-white font-bold text-sm rounded-xl shadow-xs transition-colors flex items-center gap-2 disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Receiving...</span>
                    </>
                  ) : (
                    <>
                      <span>Receive and Allocate Resources</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
