import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import toast from "react-hot-toast";
import { TagGate } from "../workflow/TagGate";
import {
  QuotationAssociatedRecordsCard,
  type AssociatedRecordItem,
} from "../quotations/QuotationAssociatedRecordsCard";
import { ShipQuantitiesModal } from "./ShipQuantitiesModal";
import { CreateCertificateModal } from "./CreateCertificateModal";
import {
  certificateOfConformityService,
  type CocEligibleShipment,
} from "../../api/certificateOfConformityService";
import { salesOrderShipmentService } from "../../api/salesOrderShipmentService";
import type { Invoice } from "../../types/invoice.types";
import type { SalesOrderJobCreationGate } from "../../lib/salesOrderContractReview";
import { selectedLineCrBlocksShipment } from "./SalesOrderSelectedLineCrBanner";
import {
  buildFulfillmentAssociatedRecords,
  downloadCocPdf,
  mergeAssociatedRecords,
} from "../../lib/soFulfillmentAssociatedRecords";

type Panel = null | "dispatch" | "coc";

type Props = {
  salesOrderId: number;
  selectedSoItemId: number | null;
  records: AssociatedRecordItem[];
  refreshKey?: number;
  canCreateDispatch?: boolean;
  selectedLineCrGate?: SalesOrderJobCreationGate | null;
  onOpenDespatchNote?: (despatchNoteId: number) => void;
  onOpenInvoice?: (invoiceId: number, invoiceNumber?: string | null) => void;
  onOpenCoc?: (certificateId: number) => void;
  onShipmentSuccess: (payload: {
    despatchNoteId: number;
    shippedStatus: string;
    orderStatus?: string;
    invoice?: Invoice;
    xeroWarning?: string;
  }) => void | Promise<void>;
  onCocCreated?: () => void;
};

export const SalesOrderItemAssociatedRecordsCard: React.FC<Props> = ({
  salesOrderId,
  selectedSoItemId,
  records,
  refreshKey = 0,
  canCreateDispatch = false,
  selectedLineCrGate = null,
  onOpenDespatchNote,
  onOpenInvoice,
  onOpenCoc,
  onShipmentSuccess,
  onCocCreated,
}) => {
  const [activePanel, setActivePanel] = useState<Panel>(null);
  const [cocEligible, setCocEligible] = useState<CocEligibleShipment[]>([]);
  const [cocApprover, setCocApprover] = useState({ name: "", role: "" });
  const [cocSaving, setCocSaving] = useState(false);
  /* change56: server data ek baar rakho, line ke hisaab se filter foran */
  const [shipData, setShipData] = useState<{
    ctx: Awaited<ReturnType<typeof salesOrderShipmentService.getContext>>;
    certificates: Awaited<ReturnType<typeof certificateOfConformityService.list>>["certificates"];
  } | null>(null);
  const [despatchLineMap, setDespatchLineMap] = useState<Record<number, number[]>>({});
  const [cocRefresh, setCocRefresh] = useState(0);

  const loadFulfillment = useCallback(async () => {
    if (!salesOrderId) return;
    try {
      const [ctx, cocData] = await Promise.all([
        salesOrderShipmentService.getContext(salesOrderId),
        certificateOfConformityService.list(salesOrderId),
      ]);
      setCocEligible(cocData.eligible || []);
      setCocApprover(cocData.approver || { name: "", role: "" });
      setDespatchLineMap(ctx?.despatchNoteLineItems || {});
      setShipData({ ctx, certificates: cocData.certificates });
    } catch {
      setShipData(null);
      setCocEligible([]);
      setDespatchLineMap({});
    }
  }, [salesOrderId]);

  useEffect(() => {
    void loadFulfillment();
  }, [loadFulfillment, refreshKey, cocRefresh, selectedSoItemId, records.length]);

  const fulfillmentRecords = useMemo<AssociatedRecordItem[]>(
    () =>
      shipData
        ? buildFulfillmentAssociatedRecords({
            despatchNotes: shipData.ctx.despatchNotes,
            invoices: shipData.ctx.invoices,
            certificates: shipData.certificates,
            salesOrderItemId: selectedSoItemId,
            despatchNoteLineItems: shipData.ctx.despatchNoteLineItems || {},
          })
        : [],
    [shipData, selectedSoItemId]
  );

  const hasShippableLines = useMemo(
    () =>
      (shipData?.ctx.lines || []).some(
        (l) =>
          l.remainingQty > 0 &&
          l.canShipLine !== false &&
          (selectedSoItemId == null || Number(l.salesOrderItemId) === Number(selectedSoItemId))
      ),
    [shipData, selectedSoItemId]
  );

  const scopedNoteIds = useMemo(() => {
    if (selectedSoItemId == null) return new Set<number>();
    const ids = new Set<number>();
    for (const [noteId, lineIds] of Object.entries(despatchLineMap)) {
      if (lineIds.some((id) => Number(id) === selectedSoItemId)) {
        ids.add(Number(noteId));
      }
    }
    return ids;
  }, [selectedSoItemId, despatchLineMap]);

  const visibleCocEligible = useMemo(() => {
    if (selectedSoItemId == null) return [];
    return cocEligible.filter((row) => scopedNoteIds.has(Number(row.despatchNoteId)));
  }, [cocEligible, selectedSoItemId, scopedNoteIds]);

  const mergedRecords = useMemo(
    () => mergeAssociatedRecords(records, fulfillmentRecords),
    [records, fulfillmentRecords]
  );

  const crBlocksLine = selectedLineCrBlocksShipment(selectedLineCrGate);
  const showDispatchBtn = Boolean(
    canCreateDispatch && selectedSoItemId != null && !crBlocksLine && hasShippableLines
  );
  const showCocBtn = Boolean(
    selectedSoItemId != null && !crBlocksLine && visibleCocEligible.length > 0
  );

  useEffect(() => {
    if (activePanel === "dispatch" && !showDispatchBtn) setActivePanel(null);
    if (activePanel === "coc" && !showCocBtn) setActivePanel(null);
  }, [activePanel, showDispatchBtn, showCocBtn]);

  const headerActions =
    showDispatchBtn || showCocBtn ? (
      <div className="flex items-center gap-[5px]">
        {showCocBtn ? (
          <TagGate sectionKey="sales_order_coc" label="CoC" chipPlacement="field">
            <button
              type="button"
              className="so-associated-jobs__new-btn so-assoc-header-action"
              onClick={() => setActivePanel((p) => (p === "coc" ? null : "coc"))}
            >
              <Plus className="so-assoc-header-action__icon" aria-hidden strokeWidth={2.75} />
              <span>CoC</span>
            </button>
          </TagGate>
        ) : null}
        {showDispatchBtn ? (
          <TagGate sectionKey="sales_order_despatch" label="Despatch Notes" chipPlacement="field">
            <button
              type="button"
              className="so-associated-jobs__new-btn so-assoc-header-action"
              onClick={() => setActivePanel((p) => (p === "dispatch" ? null : "dispatch"))}
            >
              <Plus className="so-assoc-header-action__icon" aria-hidden strokeWidth={2.75} />
              <span>Dispatch Note</span>
            </button>
          </TagGate>
        ) : null}
      </div>
    ) : null;

  const overlayContent =
    activePanel === "dispatch" && selectedSoItemId != null ? (
      <ShipQuantitiesModal
        embedded
        isOpen
        createInvoice
        salesOrderId={salesOrderId}
        restrictToSalesOrderItemId={selectedSoItemId}
        onClose={() => setActivePanel(null)}
        onSuccess={async (payload) => {
          setActivePanel(null);
          setCocRefresh((k) => k + 1);
          await onShipmentSuccess(payload);
        }}
      />
    ) : activePanel === "coc" ? (
      <CreateCertificateModal
        embedded
        open
        eligible={visibleCocEligible}
        approverName={cocApprover.name}
        approverRole={cocApprover.role}
        saving={cocSaving}
        onClose={() => setActivePanel(null)}
        onComplete={(payload) => {
          setCocSaving(true);
          void certificateOfConformityService
            .create(salesOrderId, payload)
            .then(() => {
              toast.success(`${payload.cocNumber} issued`);
              setActivePanel(null);
              setCocRefresh((k) => k + 1);
              onCocCreated?.();
            })
            .catch((err: unknown) => {
              const msg =
                err &&
                typeof err === "object" &&
                "response" in err &&
                (err as { response?: { data?: { message?: string } } }).response?.data?.message;
              toast.error(
                (typeof msg === "string" && msg) ||
                  (err instanceof Error ? err.message : "Failed to create certificate")
              );
            })
            .finally(() => setCocSaving(false));
        }}
      />
    ) : null;

  const handleRecordNavigate = useCallback(
    (item: AssociatedRecordItem) => {
      const link = item.link || "";
      if (link.startsWith("__despatch__:")) {
        const dnId = Number(link.split(":")[1]);
        if (dnId && onOpenDespatchNote) onOpenDespatchNote(dnId);
        return;
      }
      if (link.startsWith("__invoice__:")) {
        const invId = Number(link.split(":")[1]);
        if (invId && onOpenInvoice) onOpenInvoice(invId, item.record);
        return;
      }
      if (link.startsWith("__coc__:")) {
        const certId = Number(link.split(":")[1]);
        if (!certId) return;
        if (onOpenCoc) {
          onOpenCoc(certId);
          return;
        }
        void downloadCocPdf(salesOrderId, certId, `${item.record || "coc"}.pdf`).catch(() => {
          toast.error("Failed to download CoC PDF");
        });
      }
    },
    [onOpenDespatchNote, onOpenInvoice, onOpenCoc, salesOrderId]
  );

  return (
    <QuotationAssociatedRecordsCard
      title="Item Associated Records"
      useLargeTitle
      newBadgeAllRecordTypes
      records={mergedRecords}
      refreshKey={refreshKey + cocRefresh}
      defaultCollapsed={false}
      headerActions={headerActions}
      overlayContent={overlayContent}
      openRecordLinksInNewTab
      onRecordClick={handleRecordNavigate}
    />
  );
};