import React, { useEffect, useMemo, useState } from "react";
import { Package, ChevronRight, Loader2, Plus } from "lucide-react";
import { despatchNoteService, type DespatchNoteData } from "../../api/despatchNoteService";
import { salesOrderShipmentService, type ShippableLine } from "../../api/salesOrderShipmentService";
import type { SalesOrderJobCreationGate } from "../../lib/salesOrderContractReview";
import {
  SalesOrderSelectedLineCrBanner,
  selectedLineCrBlocksShipment,
} from "./SalesOrderSelectedLineCrBanner";
import { ShipmentDocumentNumber } from "../../lib/shipmentDocumentNumber";
import { CollapsiblePanel } from "../forms/CollapsiblePanel";
import { logDispatchSidebar, logDispatchSidebarError } from "../../utils/shipmentFlowDebug";

const DISPATCH_SIDEBAR_HELP =
  "Create dispatch notes from completed, reserved jobs. Finished goods must be reserved on the job before dispatch. Legacy orders with invoices but no dispatch record can backfill from shipped history when offered.";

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

function scopeShipmentLines(
  lines: ShippableLine[],
  selectedSalesOrderItemId: number | null
): ShippableLine[] {
  if (selectedSalesOrderItemId == null) return lines;
  const scoped = lines.filter(
    (l) => Number(l.salesOrderItemId) === Number(selectedSalesOrderItemId)
  );
  if (scoped.length > 0) return scoped;
  if (lines.length === 1) return lines;
  return scoped;
}

function shipmentContextErrorMessage(err: unknown): string {
  if (err && typeof err === "object" && "response" in err) {
    const data = (err as { response?: { data?: { message?: string } } }).response?.data;
    if (data?.message) return data.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return "Could not load shipment status from the server.";
}

interface Props {
  salesOrderId: number;
  salesOrderNumber?: string;
  /** When set, only despatch notes that include this SO line are listed. */
  selectedSalesOrderItemId?: number | null;
  selectedLineCrGate?: SalesOrderJobCreationGate | null;
  /** At least one job line is completed, reserved, and ready to ship. */
  canCreateDispatch?: boolean;
  /** From evaluatePartialShipReadiness when dispatch is still blocked. */
  dispatchBlockers?: string[];
  /** Invoice exists on the SO but no dispatch note was ever recorded (legacy data). */
  legacyInvoiceWithoutDispatchNote?: boolean;
  onCreateDispatch: () => void;
  onOpenFull: (despatchNoteId?: number) => void;
  onShipMore: () => void;
  onBackfillComplete?: () => void;
  refreshKey?: number;
}

export const SalesOrderDespatchSidebar: React.FC<Props> = ({
  salesOrderId,
  salesOrderNumber,
  selectedSalesOrderItemId = null,
  selectedLineCrGate = null,
  canCreateDispatch = false,
  dispatchBlockers = [],
  legacyInvoiceWithoutDispatchNote = false,
  onCreateDispatch,
  onOpenFull,
  onShipMore,
  onBackfillComplete,
  refreshKey = 0,
}) => {
  const [loading, setLoading] = useState(true);
  const [backfilling, setBackfilling] = useState(false);
  const [backfillError, setBackfillError] = useState<string | null>(null);
  const [notes, setNotes] = useState<DespatchNoteData[]>([]);
  const [hasRemaining, setHasRemaining] = useState(false);
  const [canBackfillLegacy, setCanBackfillLegacy] = useState(false);
  const [scopedShipLines, setScopedShipLines] = useState<ShippableLine[]>([]);
  const [despatchNoteLineItems, setDespatchNoteLineItems] = useState<Record<number, number[]>>({});
  const [contextLoadError, setContextLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setContextLoadError(null);
      try {
        const [listRes, ctx] = await Promise.all([
          despatchNoteService.listDespatchNotes(salesOrderId),
          salesOrderShipmentService.getContext(salesOrderId),
        ]);
        if (cancelled) return;
        if (ctx?.ok === false) {
          throw new Error(ctx?.message || "Failed to load shipment context");
        }
        setNotes(listRes?.despatchNotes || []);
        setDespatchNoteLineItems(ctx?.despatchNoteLineItems || {});
        setCanBackfillLegacy(Boolean(ctx?.canBackfillLegacyDespatch));
        setBackfillError(null);
        const lines = ctx?.lines || [];
        const scopedLines = scopeShipmentLines(lines, selectedSalesOrderItemId);
        const canShipMore = scopedLines.some((l) => l.remainingQty > 0 && l.canShipLine === true);
        setHasRemaining(canShipMore);
        setScopedShipLines(scopedLines);
        logDispatchSidebar("shipment_context_loaded", {
          salesOrderId,
          salesOrderNumber,
          selectedSalesOrderItemId,
          serverFlowVersion: ctx?.shipmentFlowVersion ?? null,
          contextHasRemaining: ctx?.hasRemaining ?? null,
          allLines: lines.map((l) => ({
            salesOrderItemId: l.salesOrderItemId,
            jobId: l.jobId,
            remainingQty: l.remainingQty,
            orderRemainingQty: l.orderRemainingQty,
            producedQty: l.producedQty,
            canShipLine: l.canShipLine,
            reserved: l.reserved,
            shipBlockReason: l.shipBlockReason,
          })),
          scopedLineCount: scopedLines.length,
          scopedLines: scopedLines.map((l) => ({
            salesOrderItemId: l.salesOrderItemId,
            remainingQty: l.remainingQty,
            canShipLine: l.canShipLine,
            reserved: l.reserved,
            shipBlockReason: l.shipBlockReason,
          })),
          usedSingleLineFallback:
            selectedSalesOrderItemId != null &&
            lines.length === 1 &&
            scopedLines.length === 1 &&
            Number(lines[0]?.salesOrderItemId) !== Number(selectedSalesOrderItemId),
        });
      } catch (err) {
        if (!cancelled) {
          setNotes([]);
          setDespatchNoteLineItems({});
          setHasRemaining(false);
          setScopedShipLines([]);
          const message = shipmentContextErrorMessage(err);
          setContextLoadError(message);
          logDispatchSidebarError("shipment_context_failed", {
            salesOrderId,
            selectedSalesOrderItemId,
            message,
            httpStatus:
              err && typeof err === "object" && "response" in err
                ? (err as { response?: { status?: number } }).response?.status
                : undefined,
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [salesOrderId, refreshKey, selectedSalesOrderItemId]);

  const scopedNoteIds = useMemo(() => {
    if (selectedSalesOrderItemId == null) return null;
    return despatchNoteIdsForSoItem(despatchNoteLineItems, selectedSalesOrderItemId);
  }, [selectedSalesOrderItemId, despatchNoteLineItems]);

  const visibleNotes = useMemo(() => {
    if (!scopedNoteIds) return notes;
    return notes.filter((dn) => dn.id != null && scopedNoteIds.has(dn.id));
  }, [notes, scopedNoteIds]);

  const crBlocksLine = selectedLineCrBlocksShipment(selectedLineCrGate);
  const shipBlockReason =
    scopedShipLines.find((l) => l.remainingQty > 0 && l.canShipLine !== true && l.shipBlockReason)
      ?.shipBlockReason ||
    scopedShipLines.find(
      (l) =>
        (l.orderRemainingQty ?? 0) > 0 &&
        l.canShipLine !== true &&
        l.shipBlockReason
    )?.shipBlockReason ||
    dispatchBlockers[0] ||
    null;
  const lineReadyToShip = scopedShipLines.some((l) => l.remainingQty > 0 && l.canShipLine === true);
  const showCreateDispatch = (lineReadyToShip || (canCreateDispatch && hasRemaining)) && !crBlocksLine;
  const serverBlocksReadyLine =
    !loading &&
    !contextLoadError &&
    canCreateDispatch &&
    !lineReadyToShip &&
    !hasRemaining &&
    scopedShipLines.some((l) => (l.orderRemainingQty ?? l.remainingQty) > 0);
  const reserveBlocked =
    scopedShipLines.some((l) => l.remainingQty > 0 && !l.reserved) ||
    /reserv/i.test(shipBlockReason || "");
  const lineFullyDispatched =
    scopedShipLines.length > 0 && scopedShipLines.every((l) => l.remainingQty <= 0);

  useEffect(() => {
    if (loading) return;
    logDispatchSidebar("create_button_gate", {
      salesOrderId,
      selectedSalesOrderItemId,
      canCreateDispatch,
      dispatchBlockers,
      hasRemaining,
      lineReadyToShip,
      showCreateDispatch,
      crBlocksLine,
      reserveBlocked,
      serverBlocksReadyLine,
      lineFullyDispatched,
      contextLoadError,
      shipBlockReason,
      uiMessage:
        showCreateDispatch
          ? "create_button_visible"
          : contextLoadError
            ? "context_load_error"
            : serverBlocksReadyLine
              ? "server_api_stale_or_mismatch"
              : reserveBlocked
                ? "awaiting_fg_reserve"
                : lineFullyDispatched
                  ? "fully_dispatched"
                  : shipBlockReason
                    ? "ship_block_reason"
                    : "generic_complete_and_reserve",
    });
  }, [
    loading,
    salesOrderId,
    selectedSalesOrderItemId,
    canCreateDispatch,
    dispatchBlockers,
    hasRemaining,
    lineReadyToShip,
    showCreateDispatch,
    crBlocksLine,
    reserveBlocked,
    serverBlocksReadyLine,
    lineFullyDispatched,
    contextLoadError,
    shipBlockReason,
  ]);

  const handleBackfillLegacy = async () => {
    setBackfilling(true);
    setBackfillError(null);
    try {
      const res = await salesOrderShipmentService.backfillLegacyDespatch(salesOrderId);
      if (!res.ok) {
        setBackfillError(res.message || "Could not create dispatch note.");
        return;
      }
      onBackfillComplete?.();
    } catch (e: unknown) {
      const msg =
        e && typeof e === "object" && "response" in e
          ? (e as { response?: { data?: { message?: string } } }).response?.data?.message
          : null;
      setBackfillError(msg || "Could not create dispatch note from history.");
    } finally {
      setBackfilling(false);
    }
  };

  const collapsedSubtitle =
    selectedSalesOrderItemId != null
      ? visibleNotes.length
        ? `${visibleNotes.length} dispatch note${visibleNotes.length === 1 ? "" : "s"}`
        : "Selected line"
      : salesOrderNumber
        ? `SO ${salesOrderNumber}${visibleNotes.length ? ` · ${visibleNotes.length} DN` : ""}`
        : visibleNotes.length
          ? `${visibleNotes.length} dispatch note${visibleNotes.length === 1 ? "" : "s"}`
          : "No dispatch notes yet";

  return (
    <CollapsiblePanel
      id="sosec-despatch"
      dataTutorial="sosec-despatch"
      defaultCollapsed
      icon={<Package className="w-4 h-4 text-[#A00000]" />}
      title="Dispatch notes"
      sectionHelp={DISPATCH_SIDEBAR_HELP}
      collapsedSubtitle={collapsedSubtitle}
      bodyClassName="mt-2"
    >
      {selectedSalesOrderItemId != null && (
        <SalesOrderSelectedLineCrBanner gate={selectedLineCrGate} />
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-[12px] text-gray-500 py-3">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading…
        </div>
      ) : (
        <>
          {showCreateDispatch ? (
            <button
              type="button"
              onClick={onCreateDispatch}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 mb-3 rounded-xl bg-[#A00000] text-white text-[12px] font-bold hover:bg-[#8A0E1A] transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Create dispatch note
            </button>
          ) : reserveBlocked && !showCreateDispatch ? (
            <p className="text-[12px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mb-3 leading-relaxed">
              {shipBlockReason ||
                "Finished goods for this line are not reserved for the sales order yet (they may be in general warehouse stock). Open the job for this line and use Reserve resources before creating a dispatch note."}
            </p>
          ) : legacyInvoiceWithoutDispatchNote && visibleNotes.length === 0 && !showCreateDispatch ? (
            <div className="mb-3 space-y-2">
              <p className="text-[12px] text-sky-900 bg-sky-50 border border-sky-200 rounded-xl px-3 py-2 leading-relaxed m-0">
                This order has invoice(s) on file but no dispatch note record (older data). Text such as{" "}
                <span className="font-mono text-[11px]">DN …</span> under an invoice is only a reference, not
                a dispatch note in AmpraCore. If quantity is still open to ship, use{" "}
                <span className="font-bold">Create dispatch note</span> when it appears — the invoice links
                automatically.
              </p>
              {canBackfillLegacy && selectedSalesOrderItemId == null ? (
                <>
                  <button
                    type="button"
                    disabled={backfilling}
                    onClick={() => void handleBackfillLegacy()}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[#A00000] text-white text-[12px] font-bold hover:bg-[#8A0E1A] disabled:opacity-60 transition-colors shadow-sm"
                  >
                    {backfilling ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                    Create dispatch note from shipped history
                  </button>
                  <p className="text-[11px] text-gray-500 m-0 leading-relaxed">
                    For orders already fully shipped: creates the dispatch note and links your existing
                    invoice. Stock levels are not changed.
                  </p>
                </>
              ) : null}
              {backfillError ? (
                <p className="text-[12px] text-red-800 bg-red-50 border border-red-200 rounded-xl px-3 py-2 m-0">
                  {backfillError}
                </p>
              ) : null}
            </div>
          ) : lineFullyDispatched ? (
            <p className="text-[12px] text-emerald-800 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2 mb-3">
              All shippable quantities for completed jobs have been dispatched.
            </p>
          ) : crBlocksLine ? null : contextLoadError ? (
            <p className="text-[12px] text-red-800 bg-red-50 border border-red-200 rounded-xl px-3 py-2 mb-3 leading-relaxed">
              {contextLoadError} Dispatch cannot be created until shipment status loads. On the live
              server, run a backend build and restart the API after pulling the latest code.
            </p>
          ) : serverBlocksReadyLine ? (
            <p className="text-[12px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mb-3 leading-relaxed">
              This job looks ready here, but the server has not confirmed shippable quantity (often an
              older API build on production). Pull latest <span className="font-mono text-[11px]">main</span>
              , run <span className="font-mono text-[11px]">npm run build</span> in the backend folder, and
              restart the Node process — then hard-refresh this page.
            </p>
          ) : shipBlockReason ? (
            <p className="text-[12px] text-gray-600 mb-3 leading-relaxed">{shipBlockReason}</p>
          ) : (
            <p className="text-[12px] text-gray-600 mb-3 leading-relaxed">
              Complete and reserve at least one job to enable dispatch. Only completed job lines appear when
              you create a dispatch note.
            </p>
          )}

          {visibleNotes.length === 0 ? (
            !showCreateDispatch ? (
              selectedSalesOrderItemId != null ? (
                <p className="text-[11px] text-gray-500 mb-0">
                  No dispatch note for this line yet.
                </p>
              ) : null
            ) : (
              <p className="text-[11px] text-gray-500 mb-0">
                You will enter an invoice number, select quantities, then the system creates the dispatch note
                and invoice automatically.
              </p>
            )
          ) : (
            <ul className="space-y-2 mb-3">
              {visibleNotes.map((dn) => (
                <li key={dn.id}>
                  <button
                    type="button"
                    onClick={() => onOpenFull(dn.id)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-gray-200 hover:border-[#A00000]/30 hover:bg-[#A00000]/5 text-left transition-colors"
                  >
                    <ShipmentDocumentNumber
                      value={dn.despatchNumber || ""}
                      className="text-[12px] font-bold"
                    />
                    <ChevronRight className="w-4 h-4 text-[#A00000] shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {hasRemaining && visibleNotes.length > 0 && (
            <button
              type="button"
              onClick={onShipMore}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 mb-2 rounded-xl border border-dashed border-[#A00000]/40 text-[12px] font-bold text-[#A00000] hover:bg-[#A00000]/5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Ship remaining / new dispatch note
            </button>
          )}

          {visibleNotes.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenFull(visibleNotes[visibleNotes.length - 1]?.id)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[#A00000]/20 bg-[#A00000]/5 text-[12px] font-bold text-[#A00000] hover:bg-[#A00000]/10 transition-colors"
            >
              Open latest dispatch note
              <ChevronRight className="w-4 h-4 shrink-0" />
            </button>
          )}
        </>
      )}
    </CollapsiblePanel>
  );
};
