import { useEffect, useMemo, useState } from "react";
import { FileText, Loader2, Plus } from "lucide-react";
import toast from "react-hot-toast";
import {
  certificateOfConformityService,
  type CertificateOfConformityDto,
  type CocEligibleShipment,
} from "../../api/certificateOfConformityService";
import { salesOrderShipmentService } from "../../api/salesOrderShipmentService";
import type { SalesOrderJobCreationGate } from "../../lib/salesOrderContractReview";
import {
  SalesOrderSelectedLineCrBanner,
  selectedLineCrBlocksShipment,
} from "./SalesOrderSelectedLineCrBanner";
import { CreateCertificateModal } from "./CreateCertificateModal";
import { ShipmentDocumentNumber } from "../../lib/shipmentDocumentNumber";
import { CollapsiblePanel } from "../forms/CollapsiblePanel";

const COC_SIDEBAR_HELP =
  "Generate and manage certificates of conformity for each dispatch note and invoice. One certificate per dispatch note is typical.";

async function openCertificatePdf(salesOrderId: number, certId: number, cocNumber: string) {
  const blob = await certificateOfConformityService.downloadPdf(salesOrderId, certId);
  const url = URL.createObjectURL(blob);
  const opened = window.open(url, "_blank", "noopener,noreferrer");
  if (!opened) {
    const a = document.createElement("a");
    a.href = url;
    a.download = `${cocNumber}.pdf`;
    a.click();
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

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

export function SalesOrderCocSidebar({
  salesOrderId,
  salesOrderNumber,
  selectedSalesOrderItemId = null,
  selectedLineCrGate = null,
  refreshKey = 0,
}: {
  salesOrderId: number;
  salesOrderNumber?: string;
  selectedSalesOrderItemId?: number | null;
  selectedLineCrGate?: SalesOrderJobCreationGate | null;
  refreshKey?: number;
}) {
  const [loading, setLoading] = useState(true);
  const [certificates, setCertificates] = useState<CertificateOfConformityDto[]>([]);
  const [eligible, setEligible] = useState<CocEligibleShipment[]>([]);
  const [despatchNoteLineItems, setDespatchNoteLineItems] = useState<Record<number, number[]>>({});
  const [approver, setApprover] = useState({ name: "", role: "" });
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [data, ctx] = await Promise.all([
        certificateOfConformityService.list(salesOrderId),
        salesOrderShipmentService.getContext(salesOrderId),
      ]);
      setCertificates(data.certificates);
      setEligible(data.eligible);
      setApprover(data.approver);
      setDespatchNoteLineItems(ctx?.despatchNoteLineItems || {});
    } catch {
      setCertificates([]);
      setEligible([]);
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

  const visibleCertificates = useMemo(() => {
    if (!scopedNoteIds) return certificates;
    return certificates.filter((cert) => scopedNoteIds.has(Number(cert.despatchNoteId)));
  }, [certificates, scopedNoteIds]);

  const visibleEligible = useMemo(() => {
    if (!scopedNoteIds) return eligible;
    return eligible.filter((row) => scopedNoteIds.has(Number(row.despatchNoteId)));
  }, [eligible, scopedNoteIds]);

  const crBlocksLine = selectedLineCrBlocksShipment(selectedLineCrGate);
  const showCreateCoc =
    !crBlocksLine &&
    (scopedNoteIds ? visibleEligible.length > 0 : eligible.length > 0);

  const hasLineDespatch = scopedNoteIds ? scopedNoteIds.size > 0 : (certificates.length > 0 || eligible.length > 0);
  const hasLineCoc = visibleCertificates.length > 0;

  if (selectedSalesOrderItemId != null) {
    if (!hasLineDespatch && !hasLineCoc) {
      return null;
    }
  } else {
    if (certificates.length === 0 && eligible.length === 0) {
      return null;
    }
  }

  return (
    <>
    <CollapsiblePanel
      id="sosec-coc"
      defaultCollapsed
      icon={<FileText className="w-4 h-4 text-[#A00000]" />}
      title="Certificate of Conformity"
      sectionHelp={COC_SIDEBAR_HELP}
      collapsedSubtitle={
        salesOrderNumber
          ? `SO ${salesOrderNumber} · ${visibleCertificates.length} issued`
          : `${visibleCertificates.length} certificate${visibleCertificates.length === 1 ? "" : "s"}`
      }
      bodyClassName="mt-2"
    >
      {selectedSalesOrderItemId != null && (
        <SalesOrderSelectedLineCrBanner gate={selectedLineCrGate} />
      )}

      {showCreateCoc && (
        <button
          type="button"
          disabled={loading}
          onClick={() => setOpen(true)}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 mb-3 rounded-full bg-[#9F1239] text-white text-[12px] font-bold hover:bg-[#8A0E1A] transition-colors disabled:opacity-40"
        >
          <Plus className="w-4 h-4" />
          Create COC
        </button>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-[12px] text-gray-500 py-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading…
        </div>
      ) : visibleCertificates.length === 0 ? (
        <p className="text-[11px] text-gray-500 m-0">
          {showCreateCoc
            ? "No certificate yet. Creating one is optional."
            : selectedSalesOrderItemId != null
              ? "No certificate for this line yet."
              : "Optional. A certificate can be created for each dispatch note after its invoice is generated."}
        </p>
      ) : (
        <ul className="space-y-2 m-0 p-0 list-none">
          {visibleCertificates.map((cert) => (
            <li key={cert.id}>
              <button
                type="button"
                onClick={() => {
                  void openCertificatePdf(salesOrderId, cert.id, cert.cocNumber).catch(() => {
                    toast.error("Could not open the certificate.");
                  });
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-gray-200 hover:border-[#A00000]/30 hover:bg-[#A00000]/5 text-left"
              >
                <div className="min-w-0">
                  <ShipmentDocumentNumber
                    value={cert.cocNumber || ""}
                    className="text-[12px] font-bold block truncate"
                  />
                  <span className="text-[10px] text-gray-500 flex flex-wrap items-center gap-x-1">
                    {cert.despatchNumber ? (
                      <>
                        <ShipmentDocumentNumber
                          value={cert.despatchNumber}
                          baseClassName="text-gray-500"
                          suffixClassName="text-[#A00000] font-semibold"
                        />
                      </>
                    ) : null}
                    {cert.despatchNumber && cert.invoiceNumber ? <span>·</span> : null}
                    {cert.invoiceNumber ? (
                      <ShipmentDocumentNumber
                        value={cert.invoiceNumber}
                        baseClassName="text-gray-500"
                        suffixClassName="text-[#A00000] font-semibold"
                      />
                    ) : null}
                  </span>
                </div>
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-[#9F1239] bg-rose-50 border border-rose-100 rounded-full px-2 py-0.5">
                  Issued
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

    </CollapsiblePanel>

      <CreateCertificateModal
        open={open}
        eligible={scopedNoteIds ? visibleEligible : eligible}
        approverName={approver.name}
        approverRole={approver.role}
        saving={saving}
        onClose={() => setOpen(false)}
        onComplete={(payload) => {
          setSaving(true);
          void certificateOfConformityService
            .create(salesOrderId, payload)
            .then(async (created) => {
              toast.success(`${created.cocNumber} issued`);
              setOpen(false);
              await load();
              await openCertificatePdf(salesOrderId, created.id, created.cocNumber);
            })
            .catch((err: any) => {
              toast.error(err?.response?.data?.message || err?.message || "Failed to create certificate");
            })
            .finally(() => setSaving(false));
        }}
      />
    </>
  );
}
