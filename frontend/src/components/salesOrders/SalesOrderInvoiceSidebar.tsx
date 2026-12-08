import React, { useEffect, useMemo, useState } from "react";
import { FileText, ChevronRight, Loader2, Link2, Unlink } from "lucide-react";
import toast from "react-hot-toast";
import { salesOrderShipmentService } from "../../api/salesOrderShipmentService";
import { invoiceService } from "../../api/invoiceService";
import type { DespatchNoteData } from "../../api/despatchNoteService";
import type { Invoice } from "../../types/invoice.types";
import { LinkInvoiceToSalesOrderModal } from "./LinkInvoiceToSalesOrderModal";
import { showConfirmModal } from "../ui/ConfirmModal";
import type { SalesOrderJobCreationGate } from "../../lib/salesOrderContractReview";
import { SalesOrderSelectedLineCrBanner } from "./SalesOrderSelectedLineCrBanner";
import { ShipmentDocumentNumber } from "../../lib/shipmentDocumentNumber";
import { CollapsiblePanel } from "../forms/CollapsiblePanel";

const INVOICE_SIDEBAR_HELP =
  "Invoices link to dispatch notes or Xero. Create a dispatch note to generate an invoice automatically, or link an existing Xero invoice to this sales order.";

function despatchNoteIdsForSoItem(
  map: Record<number, number[]> | undefined,
  salesOrderItemId: number
): Set<number> {
  const ids = new Set<number>();
  if (!map) return ids;
  for (const [noteId, lineIds] of Object.entries(map)) {
    if (lineIds.some((id) => Number(id) === salesOrderItemId)) {
      ids.add(Number(noteId));
    }
  }
  return ids;
}

interface Props {
  salesOrderId: number;
  salesOrderNumber?: string;
  selectedSalesOrderItemId?: number | null;
  selectedLineCrGate?: SalesOrderJobCreationGate | null;
  onOpenInvoice: (invoiceId: number, invoiceNumber?: string | null) => void;
  /** Opens shipping/cert confirm step (same as after a new shipment). */
  onOpenInvoiceCharges?: (despatchNoteId: number) => void;
  refreshKey?: number;
  onInvoicesChanged?: () => void;
}

export const SalesOrderInvoiceSidebar: React.FC<Props> = ({
  salesOrderId,
  salesOrderNumber,
  selectedSalesOrderItemId = null,
  selectedLineCrGate = null,
  onOpenInvoice,
  onOpenInvoiceCharges,
  refreshKey = 0,
  onInvoicesChanged,
}) => {
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [despatchNotes, setDespatchNotes] = useState<DespatchNoteData[]>([]);
  const [storedInvoiceBase, setStoredInvoiceBase] = useState("");
  const [despatchNoteLineItems, setDespatchNoteLineItems] = useState<Record<number, number[]>>({});
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [unlinkingId, setUnlinkingId] = useState<number | null>(null);
  const [invoiceBaseDraft, setInvoiceBaseDraft] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const ctx = await salesOrderShipmentService.getContext(salesOrderId);
      setInvoices(ctx.invoices || []);
      setDespatchNotes(ctx.despatchNotes || []);
      setStoredInvoiceBase(String(ctx.invoiceNumberBase || "").trim());
      setDespatchNoteLineItems(ctx.despatchNoteLineItems || {});
    } catch {
      setInvoices([]);
      setDespatchNotes([]);
      setStoredInvoiceBase("");
      setDespatchNoteLineItems({});
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [salesOrderId, refreshKey]);

  const scopedNoteIds = useMemo(() => {
    if (selectedSalesOrderItemId == null) return null;
    return despatchNoteIdsForSoItem(despatchNoteLineItems, selectedSalesOrderItemId);
  }, [selectedSalesOrderItemId, despatchNoteLineItems]);

  const visibleInvoices = useMemo(() => {
    if (!scopedNoteIds) return invoices;
    return invoices.filter(
      (inv) =>
        inv.despatch_note_id != null && scopedNoteIds.has(Number(inv.despatch_note_id))
    );
  }, [invoices, scopedNoteIds]);

  const despatchNotesWithoutInvoice = useMemo(() => {
    const linkedDnIds = new Set(
      invoices.map((inv) => inv.despatch_note_id).filter((id): id is number => id != null)
    );
    let notes = despatchNotes.filter((dn) => dn.id != null && !linkedDnIds.has(Number(dn.id)));
    if (scopedNoteIds) {
      notes = notes.filter((dn) => scopedNoteIds.has(Number(dn.id)));
    }
    return notes;
  }, [despatchNotes, invoices, scopedNoteIds]);

  const handleCreateInvoiceForDn = (dn: DespatchNoteData) => {
    const dnId = dn.id;
    if (!dnId) return;
    if (onOpenInvoiceCharges) {
      onOpenInvoiceCharges(dnId);
      return;
    }
    toast.error("Save the sales order and use Create dispatch note to add invoice charges.");
  };

  const handleUnlink = (inv: Invoice) => {
    showConfirmModal({
      title: "Unlink invoice?",
      message: `Remove the link between "${inv.invoice_number}" and this sales order? The invoice stays in Xero — you can link it to another order later.`,
      confirmText: "Unlink",
      cancelText: "Cancel",
      type: "warning",
      onConfirm: async () => {
        setUnlinkingId(inv.id);
        try {
          const result = await invoiceService.unlinkFromSalesOrder(inv.id);
          if (!result?.ok) {
            toast.error(result?.error || "Failed to unlink");
            return;
          }
          toast.success("Invoice unlinked");
          await load();
          onInvoicesChanged?.();
        } catch (err: any) {
          toast.error(err?.response?.data?.error || err?.message || "Failed to unlink");
        } finally {
          setUnlinkingId(null);
        }
      },
    });
  };

  const hasLineDespatch = scopedNoteIds ? scopedNoteIds.size > 0 : despatchNotes.length > 0;
  const hasLineInvoice = visibleInvoices.length > 0;

  if (selectedSalesOrderItemId != null) {
    if (!hasLineDespatch && !hasLineInvoice) {
      return null;
    }
  } else {
    if (!hasLineDespatch && invoices.length === 0) {
      return null;
    }
  }

  return (
    <>
      <CollapsiblePanel
        id="sosec-invoices"
        defaultCollapsed
        icon={<FileText className="w-4 h-4 text-[#A00000]" />}
        title="Invoices"
        sectionHelp={INVOICE_SIDEBAR_HELP}
        collapsedSubtitle={
          salesOrderNumber
            ? `SO ${salesOrderNumber} · ${visibleInvoices.length} invoice${visibleInvoices.length === 1 ? "" : "s"}`
            : `${visibleInvoices.length} invoice${visibleInvoices.length === 1 ? "" : "s"}`
        }
        headerActions={
          selectedSalesOrderItemId == null ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowLinkModal(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold border border-[#A00000]/30 text-[#A00000] hover:bg-[#fdf6f6] shrink-0"
            >
              <Link2 className="w-3 h-3" />
              Link
            </button>
          ) : undefined
        }
        bodyClassName="mt-2"
      >
        {selectedSalesOrderItemId != null && (
          <SalesOrderSelectedLineCrBanner gate={selectedLineCrGate} className="mb-2" />
        )}

        {loading ? (
          <div className="flex items-center gap-2 text-[12px] text-gray-500 py-3">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading…
          </div>
        ) : visibleInvoices.length === 0 && despatchNotesWithoutInvoice.length === 0 ? (
          <p className="text-[12px] text-gray-500 py-3 text-center">
            {selectedSalesOrderItemId != null
              ? "No invoice for this line yet. Create a dispatch note to generate one."
              : "No invoices linked yet. Create a dispatch note to generate one, or use Link Invoice for a Xero invoice."}
          </p>
        ) : (
          <ul className="space-y-2">
            {visibleInvoices.map((inv) => (
              <li key={inv.id} className="rounded-xl border border-gray-200 overflow-hidden">
                <div className="flex items-stretch">
                  <button
                    type="button"
                    onClick={() => onOpenInvoice(inv.id, inv.invoice_number)}
                    className="flex-1 flex items-center justify-between gap-2 px-3 py-2 hover:bg-[#A00000]/5 text-left transition-colors min-w-0"
                  >
                    <div className="min-w-0">
                      <ShipmentDocumentNumber
                        value={inv.invoice_number || ""}
                        className="text-[12px] font-bold block truncate"
                      />
                      {inv.shipment_ref ? (
                        <span className="text-[10px] text-gray-500">
                          DN{" "}
                          <ShipmentDocumentNumber
                            value={inv.shipment_ref}
                            baseClassName="text-gray-500"
                            suffixClassName="text-[#A00000] font-semibold"
                          />
                        </span>
                      ) : inv.xero_invoice_id ? (
                        <span className="text-[10px] text-gray-500">Xero · {inv.status || "—"}</span>
                      ) : null}
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#A00000] shrink-0" />
                  </button>
                  <button
                    type="button"
                    disabled={unlinkingId === inv.id}
                    onClick={() => handleUnlink(inv)}
                    className="px-2.5 border-l border-gray-200 text-[10px] font-bold text-gray-600 hover:text-[#A00000] hover:bg-gray-50 disabled:opacity-50 shrink-0"
                    title="Unlink from this sales order"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {despatchNotesWithoutInvoice.length > 0 && (
          <div
            className={
              visibleInvoices.length > 0 ? "mt-3 pt-3 border-t border-gray-100" : "mt-0"
            }
          >
            {visibleInvoices.length === 0 && (
              <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-2 leading-snug">
                Dispatch note saved — open invoice charges to add shipping or certification and create the
                invoice.
              </p>
            )}
            {!storedInvoiceBase && (
              <label className="block mb-2">
                <span className="text-[10px] font-bold text-gray-600 uppercase tracking-wide">
                  Invoice ID
                </span>
                <input
                  type="text"
                  value={invoiceBaseDraft}
                  onChange={(e) => setInvoiceBaseDraft(e.target.value)}
                  placeholder="e.g. INV-79911"
                  className="mt-1 w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-[12px]"
                />
              </label>
            )}
            <ul className="space-y-2">
              {despatchNotesWithoutInvoice.map((dn) => (
                <li
                  key={dn.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-amber-300/80 bg-amber-50/50 px-3 py-2"
                >
                  <div className="min-w-0">
                    <ShipmentDocumentNumber
                      value={dn.despatchNumber}
                      className="text-[12px] font-bold block truncate"
                    />
                    <span className="text-[10px] text-gray-500">No invoice yet</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCreateInvoiceForDn(dn)}
                    className="shrink-0 px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-[#A00000] text-white hover:bg-[#800000]"
                  >
                    Invoice charges
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CollapsiblePanel>

      {showLinkModal && (
        <LinkInvoiceToSalesOrderModal
          salesOrderId={salesOrderId}
          salesOrderNumber={salesOrderNumber}
          onClose={() => setShowLinkModal(false)}
          onLinked={() => {
            void load();
            onInvoicesChanged?.();
          }}
        />
      )}
    </>
  );
};
