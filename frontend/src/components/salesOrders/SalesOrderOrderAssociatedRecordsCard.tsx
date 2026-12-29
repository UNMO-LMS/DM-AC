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
import {
  buildFulfillmentAssociatedRecords,
  downloadCocPdf,
  mergeAssociatedRecords,
} from "../../lib/soFulfillmentAssociatedRecords";

type Panel = null | "dispatch" | "coc";

type Props = {
  salesOrderId: number;
  baseRecords: AssociatedRecordItem[];
  refreshKey?: number;
  canCreateDispatch?: boolean;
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

export const SalesOrderOrderAssociatedRecordsCard: React.FC<Props> = ({
  salesOrderId,
  baseRecords,
  refreshKey = 0,
  canCreateDispatch = false,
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
  const [fulfillmentRecords, setFulfillmentRecords] = useState<AssociatedRecordItem[]>([]);
  const [cocRefresh, setCocRefresh] = useState(0);
  const [hasShippableLines, setHasShippableLines] = useState(false);

  const loadFulfillment = useCallback(async () => {
    if (!salesOrderId) return;
    try {
      const [ctx, cocData] = await Promise.all([
        salesOrderShipmentService.getContext(salesOrderId),
        certificateOfConformityService.list(salesOrderId),
      ]);
      setCocEligible(cocData.eligible || []);
      setCocApprover(cocData.approver || { name: "", role: "" });
      const shippable = (ctx.lines || []).filter(
        (l) => l.remainingQty > 0 && l.canShipLine !== false
      );
      setHasShippableLines(shippable.length > 0);
      setFulfillmentRecords(
        buildFulfillmentAssociatedRecords({
          despatchNotes: ctx.despatchNotes,
          invoices: ctx.invoices,
          certificates: cocData.certificates,
        })
      );
    } catch {
      setFulfillmentRecords([]);
      setCocEligible([]);
      setHasShippableLines(false);
    }
  }, [salesOrderId, onOpenDespatchNote, onOpenInvoice]);

  useEffect(() => {
    void loadFulfillment();
  }, [loadFulfillment, refreshKey, cocRefresh]);

  const records = useMemo(
    () => mergeAssociatedRecords(baseRecords, fulfillmentRecords),
    [fulfillmentRecords, baseRecords]
  );

  const showCocBtn = cocEligible.length > 0;
  const showDispatchBtn = Boolean(canCreateDispatch && hasShippableLines);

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
    activePanel === "dispatch" ? (
      <ShipQuantitiesModal
        embedded
        isOpen
        createInvoice
        salesOrderId={salesOrderId}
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
        eligible={cocEligible}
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
      title="Associated Records"
      useLargeTitle
      newBadgeAllRecordTypes
      records={records}
      refreshKey={refreshKey + cocRefresh}
      defaultCollapsed={false}
      headerActions={headerActions}
      overlayContent={overlayContent}
      openRecordLinksInNewTab
      onRecordClick={handleRecordNavigate}
    />
  );
};