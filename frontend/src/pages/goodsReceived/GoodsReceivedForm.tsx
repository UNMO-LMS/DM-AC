import { PageSkeleton } from "@/components/ui/PageSkeleton";
import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { FileText, Package, Paperclip, Save } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { UnsavedChangesGuard } from "../../components/ui/UnsavedChangesGuard";
import { FormInput } from "../../components/forms/FormInput";
import { FormTextarea } from "../../components/forms/FormTextarea";
import { FormSection } from "../../components/forms/FormSection";
import { FormHeroShell } from "../../components/forms/FormHeroShell";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { goodsReceiptService } from "../../api/goodsReceiptService";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import { GrnItemsEditor } from "../../components/goodsReceived/GrnItemsEditor";
import { GrnAttachmentList } from "../../components/goodsReceived/GrnAttachmentList";
import { SearchableEmployeeSelect } from "../../components/shared/SearchableEmployeeSelect";
import { useEmployees } from "../../hooks/useEmployees";
import { FormFieldLabel } from "../../components/forms/FormFieldLabel";
import { GrnSelectField, GRN_FIELD_CLASS } from "../../components/goodsReceived/GrnSelectField";
import { loadGrnModalDraft, resolveGrnItemLabel, resolveGrnSourceLabel, validateGrnItems, isReceivedPoStatus, grnHasPendingQty } from "../../lib/grnFormUtils";
import type { GrnItemDraft } from "../../types/goodsReceipt.types";
import type { PurchaseOrder } from "../../types/purchaseOrder.types";

const GRN_STATUSES = ["Partially Received", "Received"];

const localYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export const GoodsReceivedForm: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(id);
  const { employees, loading: employeesLoading } = useEmployees();
  const [isDirty, setIsDirty] = useState(false);
  const isDirtyRef = useRef(false);
  const allowDirtyRef = useRef(true);

  const [initialLoading, setInitialLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [poId, setPoId] = useState<number | null>(null);
  const [poNumber, setPoNumber] = useState("");
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);

  const [grnId, setGrnId] = useState<number | null>(null);
  const [grnNumber, setGrnNumber] = useState("");
  const [lotNumber, setLotNumber] = useState("");
  const [receivedDate, setReceivedDate] = useState(localYmd());
  const [receivedBy, setReceivedBy] = useState("");
  const [status, setStatus] = useState("Received");
  const [notes, setNotes] = useState("");
  const [attachments, setAttachments] = useState<string[]>([]);
  const [items, setItems] = useState<GrnItemDraft[]>([]);
  const [uploading, setUploading] = useState(false);
  const [isFreeIssue, setIsFreeIssue] = useState(false);
  const [vendorName, setVendorName] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [poType, setPoType] = useState<string | null>(null);
  const [isBlankPo, setIsBlankPo] = useState(false);
  const [sourceOwnership, setSourceOwnership] = useState<string | null>(null);
  const [poFullyReceived, setPoFullyReceived] = useState(false);
  // Customer free-issue (no PO) stays read-only; Blank PO replacements remain editable.
  const formLocked = (isFreeIssue && !isBlankPo) || poFullyReceived;

  useEffect(() => {
    if (formLocked || initialLoading || items.length === 0) return;
    setStatus(grnHasPendingQty(items) ? "Partially Received" : "Received");
  }, [formLocked, initialLoading, items]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setInitialLoading(true);
      try {
        const pos = await purchaseOrderService.getAll();
        if (cancelled) return;
        setPurchaseOrders(pos);

        const queryPoId = searchParams.get("poId");
        if (isEdit && id) {
          const grn = await goodsReceiptService.getById(id);
          if (!grn) throw new Error("Goods receipt not found");
          if (cancelled) return;

          let enriched = grn;
          if (grn.poId) {
            const enrichedList = await goodsReceiptService.listByPurchaseOrder(grn.poId);
            enriched = enrichedList.find((g) => g.id === grn.id) || grn;
          }

          const po =
            enriched.purchaseOrder ||
            grn.purchaseOrder ||
            (enriched.poId ? pos.find((p) => p.id === enriched.poId) : undefined);
          const firstOwnershipPreview =
            (enriched.items || []).find((it: any) => it.ownershipSource)?.ownershipSource ||
            (enriched.items || []).find((it: any) => it.ownership_source)?.ownership_source ||
            null;
          const blank =
            !!(enriched as any).isBlankPoReplacement ||
            !!(po as any)?.is_blank_po ||
            String(firstOwnershipPreview || "").toLowerCase() === "blank_po_replacement" ||
            (!!po?.customerId && !po?.vendorId && !po?.vendor);
          // Do not treat Blank PO GRN-FREE-* receipts as customer free-issue.
          const freeIssue =
            !blank &&
            (!!(enriched as any).isFreeIssue ||
              !enriched.poId ||
              (!enriched.poId &&
                String(enriched.grnNumber || "").toUpperCase().startsWith("GRN-FREE")));

          setIsFreeIssue(freeIssue);
          setGrnId(enriched.id);
          setPoId(enriched.poId || null);
          setPoNumber(
            freeIssue && !blank
              ? ""
              : po?.poNumber ||
                enriched.purchaseOrder?.poNumber ||
                grn.purchaseOrder?.poNumber ||
                (enriched.poId ? `PO-${enriched.poId}` : "")
          );
          setVendorName(
            freeIssue || blank
              ? ""
              : po?.vendor?.vendorName ||
                (po as any)?.vendorName ||
                ""
          );
          setCustomerName(
            freeIssue || blank
              ? (enriched as any).customerName ||
                (po as any)?.customer?.customerName ||
                (po as any)?.customer_name ||
                ""
              : ""
          );
          setPoType(po?.poType || null);
          setIsBlankPo(blank);
          setPoFullyReceived(isReceivedPoStatus(String(po?.status || "")));
          const firstOwnership =
            (enriched.items || []).find((it: any) => it.ownershipSource)?.ownershipSource ||
            (enriched.items || []).find((it: any) => it.ownership_source)?.ownership_source ||
            null;
          setSourceOwnership(firstOwnership ? String(firstOwnership) : null);
          setNotes(enriched.notes || "");
          setAttachments(Array.isArray(enriched.attachments) ? enriched.attachments : []);

          if (!freeIssue && enriched.poId) {
            const draft = await loadGrnModalDraft(
              enriched.poId,
              String(po?.status || enriched.status || "Received"),
              "edit",
              enriched.id
            );
            if (cancelled) return;
            setGrnNumber(draft.grnNumber || enriched.grnNumber || "");
            setLotNumber(draft.lotNumber || enriched.lotNumber || "");
            setReceivedDate(draft.receivedDate);
            setReceivedBy(draft.receivedBy || "");
            setStatus(draft.status || enriched.status || "Received");
            setNotes(draft.notes || "");
            setAttachments(draft.attachments);
            setItems(draft.items);
          } else {
            setGrnNumber(enriched.grnNumber || "");
            setLotNumber(enriched.lotNumber || "");
            setReceivedDate((enriched.receivedDate || localYmd()).toString().slice(0, 10));
            setReceivedBy(enriched.receivedBy || "");
            setStatus(enriched.status || "Received");
            setItems(
              (enriched.items || []).map((it) => ({
                id: it.id,
                poItemId: it.poItemId ?? null,
                itemId: it.itemId ?? null,
                itemLabel: resolveGrnItemLabel(
                  (it as any).itemLabel || (it.itemId ? `Catalog #${it.itemId}` : null)
                ),
                orderedQty: Number(it.orderedQty) || 0,
                receivedQty: Number(it.receivedQty) || 0,
                acceptedQty: Number(it.acceptedQty) || 0,
                rejectedQty: Number(it.rejectedQty) || 0,
                qualityStatus: it.qualityStatus || "Good",
                issueNotes: it.issueNotes || "",
                expectedRemainingDate: it.expectedRemainingDate
                  ? String(it.expectedRemainingDate).slice(0, 10)
                  : "",
                attachments: Array.isArray(it.attachments) ? it.attachments : [],
              }))
            );
          }
        } else if (queryPoId) {
          setIsFreeIssue(false);
          const mode = searchParams.get("mode") === "new" ? "new" : "first";
          const po = pos.find((p) => p.id === Number(queryPoId));
          const draft = await loadGrnModalDraft(Number(queryPoId), po?.status || "Received", mode);
          if (cancelled) return;
          setPoId(Number(queryPoId));
          setPoNumber(po?.poNumber || `PO-${queryPoId}`);
          setVendorName(po?.vendor?.vendorName || (po as any)?.vendorName || "");
          setPoType(po?.poType || null);
          setIsBlankPo(
            !!(po as any)?.is_blank_po || (!!po?.customerId && !po?.vendorId && !po?.vendor)
          );
          setPoFullyReceived(isReceivedPoStatus(String(po?.status || "")));
          setSourceOwnership(null);
          setGrnNumber(draft.grnNumber);
          setLotNumber(draft.lotNumber);
          setReceivedDate(draft.receivedDate);
          setReceivedBy(draft.receivedBy || "");
          setStatus(draft.status);
          setItems(draft.items);
        }
      } catch (err: any) {
        toast.error(err?.message || "Failed to load goods receipt form");
      } finally {
        if (!cancelled) setInitialLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, isEdit, searchParams]);

  const loadPendingForPo = async (selectedPoId: number, pos?: PurchaseOrder[]) => {
    const poList = pos ?? purchaseOrders;
    const po = poList.find((p) => p.id === selectedPoId);
    const poStatus = po?.status || "Received";

    try {
      const draft = await loadGrnModalDraft(
        selectedPoId,
        poStatus,
        searchParams.get("mode") === "new" ? "new" : "first"
      );
      setPoId(selectedPoId);
      setPoNumber(po?.poNumber || `PO-${selectedPoId}`);
      setVendorName(po?.vendor?.vendorName || (po as any)?.vendorName || "");
      setPoType(po?.poType || null);
      setIsBlankPo(
        !!(po as any)?.is_blank_po || (!!po?.customerId && !po?.vendorId && !po?.vendor)
      );
      setPoFullyReceived(isReceivedPoStatus(String(poStatus)));
      setSourceOwnership(null);
      setGrnNumber(draft.grnNumber);
      setLotNumber(draft.lotNumber);
      setReceivedDate(draft.receivedDate);
      setStatus(draft.status);
      setItems(draft.items);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load pending PO items");
      setItems([]);
    }
  };

  const handlePoChange = async (value: string) => {
    const selected = Number(value);
    if (!selected) {
      setPoId(null);
      setItems([]);
      setPoFullyReceived(false);
      return;
    }
    const po = purchaseOrders.find((p) => p.id === selected);
    if (po && isReceivedPoStatus(String(po.status || ""))) {
      toast.error("This purchase order is fully received and locked. No further GRNs can be created.");
      return;
    }
    try {
      await loadPendingForPo(selected);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load PO items");
    }
  };

  const markDirty = () => {
    if (!allowDirtyRef.current) return;
    isDirtyRef.current = true;
    setIsDirty(true);
  };

  const clearDirtyState = () => {
    allowDirtyRef.current = false;
    isDirtyRef.current = false;
    setIsDirty(false);
    window.setTimeout(() => {
      allowDirtyRef.current = true;
    }, 150);
  };

  const handleAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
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

  const handleRemoveAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
    markDirty();
  };

  const buildPayloadItems = (): GrnItemDraft[] => items;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formLocked) {
      toast.error(
        isFreeIssue
          ? "Free Issue receipts are managed from the Job. Use Receive Free Issue Material there."
          : "This purchase order is fully received and locked. No further changes are allowed."
      );
      return;
    }
    if (!poId) {
      toast.error("Please select a purchase order");
      return;
    }
    if (items.length === 0) {
      toast.error("No line items to save");
      return;
    }

    const hasPending = grnHasPendingQty(items);
    const normalizedStatus = hasPending ? "Partially Received" : "Received";

    const validationError = validateGrnItems(items, normalizedStatus);
    if (validationError) {
      toast.error(validationError);
      return;
    }

    const totalReceived = items.reduce((sum, item) => sum + Math.max(0, item.receivedQty), 0);

    if (totalReceived === 0 && normalizedStatus === "Received") {
      toast.error("Receive at least one item before marking as Received, or choose Partially Received.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        grnNumber,
        lotNumber,
        receivedDate,
        receivedBy: receivedBy || undefined,
        status: normalizedStatus,
        notes: notes || null,
        attachments,
        items: buildPayloadItems(),
        ...(normalizedStatus === "Received" && !hasPending ? { forceReceived: true } : {}),
      };

      if (isEdit && grnId) {
        await goodsReceiptService.update(poId, { ...payload, grnId });
        clearDirtyState();
        showSuccessToast("Goods receipt updated");
      } else {
        await goodsReceiptService.create(poId, payload);
        clearDirtyState();
        showSuccessToast("Goods receipt saved");
      }
      setTimeout(() => navigate("/goods-received"), 0);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save goods receipt");
    } finally {
      setSaving(false);
    }
  };

  if (initialLoading) {
    return (
      <DashboardLayout hideHeader>
        <PageSkeleton />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout hideHeader>
      <UnsavedChangesGuard isDirty={isDirty} isDirtyRef={isDirtyRef} />
      <FormHeroShell
        breadcrumbs={[
          { label: "DASHBOARD", href: "/customers" },
          { label: "GOODS RECEIVED", href: "/goods-received" },
        ]}
        title={isEdit ? grnNumber || "Edit Goods Receipt" : "Log Goods Receipt"}
        subtitle={
          isFreeIssue
            ? "Customer free-issue material receipt (not linked to a purchase order)"
            : poFullyReceived
              ? `View only · PO fully received · ${poNumber}`
              : isEdit
                ? `Editing receipt · ${poNumber}`
                : "Record inbound items against a purchase order"
        }
        historyEntityType={isEdit ? "goods_receipt" : undefined}
        historyEntityId={isEdit && id ? Number(id) : undefined}
      >
        <TagGatedSection entityType="goods_receipt" sectionKey="grn_details" entityId={id ? Number(id) : null}>
        <form onSubmit={handleSubmit} className="space-y-6" onChangeCapture={markDirty}>
          {poFullyReceived ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 font-medium">
              This purchase order is fully received and locked. Viewing is allowed; no further edits.
            </div>
          ) : null}
          <FormSection
            icon={<FileText className="w-5 h-5 text-gray-600" />}
            title="Receipt Details"
            subtitle={isFreeIssue ? "Free Issue GRN header" : "GRN header information"}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 [&_input:read-only]:bg-gray-50 [&_textarea:disabled]:bg-gray-50">
              {!isEdit && !isFreeIssue && (
                <div className="sm:col-span-2 lg:col-span-4">
                  <div className="flex flex-col gap-1.5">
                    <FormFieldLabel label="Purchase Order" required />
                    <GrnSelectField
                      value={poId ? String(poId) : ""}
                      disabled={formLocked}
                      placeholder="Select purchase order..."
                      options={purchaseOrders
                        .filter((po) => !isReceivedPoStatus(String(po.status || "")))
                        .map((po) => ({
                          value: String(po.id),
                          label: `${po.poNumber || `PO-${po.id}`} - ${po.vendor?.vendorName || "No vendor"}`,
                        }))}
                      onChange={(v) => {
                        handlePoChange(v);
                        markDirty();
                      }}
                    />
                  </div>
                </div>
              )}
              <FormInput
                label={isFreeIssue || isBlankPo ? "Customer Name" : "Vendor Name"}
                value={
                  isFreeIssue || isBlankPo
                    ? customerName || "—"
                    : vendorName || "—"
                }
                readOnly
              />
              {(isEdit || isFreeIssue || isBlankPo) && (
                <FormInput
                  label="Purchase Order"
                  value={isFreeIssue && !isBlankPo ? "—" : poNumber || "—"}
                  readOnly
                />
              )}
              <FormInput
                label="Source"
                value={resolveGrnSourceLabel({
                  isFreeIssue: isFreeIssue && !isBlankPo,
                  grnNumber,
                  poId,
                  poType,
                  isBlankPo,
                  ownershipSource: sourceOwnership,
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
              <div className="flex flex-col gap-1.5">
                <FormFieldLabel label="Received By" />
                <SearchableEmployeeSelect
                  employees={employees}
                  loading={employeesLoading}
                  value={receivedBy}
                  disabled={formLocked}
                  dropdownPortal
                  triggerClassName={GRN_FIELD_CLASS}
                  onChange={(name) => {
                    setReceivedBy(name);
                    markDirty();
                  }}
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
              <div className="flex flex-col gap-1.5">
                <FormFieldLabel label="Status" />
                <GrnSelectField
                  value={String(status || "").toLowerCase().includes("partial") ? "Partially Received" : "Received"}
                  disabled={formLocked}
                  options={GRN_STATUSES.map((s) => ({ value: s, label: s }))}
                  onChange={(v) => {
                    setStatus(v);
                    markDirty();
                  }}
                />
              </div>
              <FormInput
                label="LOT Number"
                value={lotNumber}
                onChange={(e) => setLotNumber(e.target.value)}
                disabled={formLocked}
              />
              <div className="sm:col-span-2 lg:col-span-4">
                <FormTextarea
                  label="Notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  disabled={formLocked}
                />
              </div>
            </div>
          </FormSection>

          <div className="bg-white rounded-xl border-2 border-gray-300 shadow-md overflow-hidden">
            <div className="px-3.5 py-2.5 min-h-[57px] flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)]">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5 text-[#A00000]" />
                <div>
                  <h3 className="text-[16px] leading-6 font-semibold text-[#0F172A]">Items Received</h3>
                  <p className="text-xs text-gray-500">
                    {isFreeIssue ? "Customer-supplied BOM / material lines for this job" : "Line-level quantities and quality"}
                  </p>
                </div>
              </div>
              <span className="text-sm font-semibold text-[#0F172A]">Total: {items.length}</span>
            </div>
            <GrnItemsEditor
              items={items}
              onChange={(next) => {
                setItems(next);
                markDirty();
              }}
              ledger
              readOnly={formLocked}
              lockReceivedQty={false}
            />
            {isFreeIssue && items.length === 0 && (
              <p className="m-3 text-sm text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
                No material lines on this Free Issue GRN. Receive again from the Job after a BOM is set on the catalog item so components are listed.
              </p>
            )}
          </div>

          <FormSection
            icon={<Paperclip className="w-5 h-5 text-gray-600" />}
            title="Attachments"
            subtitle="Supporting documents"
          >
            <div className="flex flex-wrap items-center gap-3">
              {!formLocked ? (
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 cursor-pointer hover:bg-gray-50">
                  <input
                    type="file"
                    className="hidden"
                    disabled={uploading}
                    onChange={handleAttachmentUpload}
                  />
                  {uploading ? "Uploading..." : "+ Add Attachment"}
                </label>
              ) : null}
              {isFreeIssue ? (
                <p className="text-xs text-gray-500">Attachments for Free Issue receipts are managed from the Job receive flow.</p>
              ) : null}
              {attachments.length > 0 && (
                <span className="text-sm text-gray-500">{attachments.length} file(s) attached</span>
              )}
            </div>
            <GrnAttachmentList
              attachments={attachments}
              poId={poId}
              readOnly={formLocked}
              onRemove={handleRemoveAttachment}
            />
          </FormSection>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate("/goods-received")}
              className="px-5 py-2.5 rounded-full border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              {formLocked ? "Close" : "Cancel"}
            </button>
            {!formLocked && (
              <button
                type="submit"
                disabled={saving || !poId}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#A00000] text-white text-sm font-semibold hover:bg-[#8A0E1A] disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {saving ? "Saving..." : isEdit ? "Update Receipt" : "Save Goods Receive"}
              </button>
            )}
          </div>
        </form>
        </TagGatedSection>
      </FormHeroShell>
    </DashboardLayout>
  );
};
