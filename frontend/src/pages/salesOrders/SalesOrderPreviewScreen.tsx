import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Loader2, Truck, Receipt, FileText, ChevronDown, Award, ZoomIn, ZoomOut } from "lucide-react";
import toast from "react-hot-toast";
import { useSearchParams } from "react-router-dom";
import { salesOrderService } from "../../api/salesOrderService";
import { salesOrderShipmentService } from "../../api/salesOrderShipmentService";
import { certificateOfConformityService } from "../../api/certificateOfConformityService";
import { invoiceService } from "../../api/invoiceService";
import { despatchNoteService } from "../../api/despatchNoteService";
import { fetchBlobFromApi } from "../../lib/fetchBlob";
import { QuotationPdfCanvasPreview } from "../../components/quotations/QuotationPdfCanvasPreview";

export type SoPreviewDocKind = "dispatch" | "invoice" | "sales-order" | "coc";

export type SalesOrderPreviewScreenProps = {
  salesOrderId: number;
  onBack: () => void;
  salesOrderNumber?: string;
  /** When download is clicked for a dispatch note — open revision/dimensions modal. */
  onConfigureDispatchDownload?: (despatchNoteId: number) => void;
};

type DocItem = { id: number; label: string };

export const SalesOrderPreviewScreen: React.FC<SalesOrderPreviewScreenProps> = ({
  salesOrderId,
  onBack,
  salesOrderNumber,
  onConfigureDispatchDownload,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();

  const parseKind = (raw: string | null): SoPreviewDocKind => {
    const k = String(raw || "").toLowerCase();
    if (k === "invoice" || k === "sales-order" || k === "coc" || k === "dispatch") return k;
    return "dispatch";
  };

  const [docKind, setDocKind] = useState<SoPreviewDocKind>(() => parseKind(searchParams.get("doc")));
  const [selectedId, setSelectedId] = useState<number | null>(() => {
    const n = Number(searchParams.get("docId"));
    return Number.isFinite(n) && n > 0 ? n : null;
  });

  const urlDoc = searchParams.get("doc");
  const urlDocId = searchParams.get("docId");
  useEffect(() => {
    const nextKind = parseKind(urlDoc);
    const parsedId = Number(urlDocId);
    const nextId = Number.isFinite(parsedId) && parsedId > 0 ? parsedId : null;
    setDocKind((prev) => (prev !== nextKind ? nextKind : prev));
    if (nextId != null) {
      setSelectedId((prev) => (prev !== nextId ? nextId : prev));
    }
  }, [urlDoc, urlDocId]);

  const [pdfData, setPdfData] = useState<ArrayBuffer | null>(null);
  const [pdfLoading, setPdfLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [zoom, setZoom] = useState(1);

  const handleZoomIn = () => setZoom((z) => Math.min(2.5, Math.round((z + 0.15) * 100) / 100));
  const handleZoomOut = () => setZoom((z) => Math.max(0.5, Math.round((z - 0.15) * 100) / 100));
  const handleZoomReset = () => setZoom(1);

  const [dispatchNotes, setDispatchNotes] = useState<DocItem[]>([]);
  const [invoices, setInvoices] = useState<DocItem[]>([]);
  const [certificates, setCertificates] = useState<DocItem[]>([]);
  const [listsLoading, setListsLoading] = useState(true);

  const syncUrl = useCallback(
    (kind: SoPreviewDocKind, docId: number | null) => {
      setSearchParams(
        (prev) => {
          const currentDoc = prev.get("doc");
          const currentDocId = prev.get("docId");
          const targetDocId = docId != null ? String(docId) : null;
          if (currentDoc === kind && currentDocId === targetDocId) {
            return prev;
          }
          const next = new URLSearchParams(prev);
          next.set("doc", kind);
          if (targetDocId != null) next.set("docId", targetDocId);
          else next.delete("docId");
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  useEffect(() => {
    let cancelled = false;
    setListsLoading(true);
    void (async () => {
      try {
        const [ctx, cocData] = await Promise.all([
          salesOrderShipmentService.getContext(salesOrderId),
          certificateOfConformityService.list(salesOrderId),
        ]);
        if (cancelled) return;
        setDispatchNotes(
          (ctx.despatchNotes || []).map((dn) => ({
            id: Number(dn.id),
            label: dn.despatchNumber || `DN-${dn.id}`,
          })).filter((d) => d.id > 0)
        );
        setInvoices(
          (ctx.invoices || []).map((inv) => ({
            id: Number(inv.id),
            label: inv.invoice_number || `INV-${inv.id}`,
          })).filter((d) => d.id > 0)
        );
        setCertificates(
          (cocData.certificates || []).map((c) => ({
            id: Number(c.id),
            label: c.cocNumber || `COC-${c.id}`,
          })).filter((d) => d.id > 0)
        );
      } catch {
        if (!cancelled) {
          setDispatchNotes([]);
          setInvoices([]);
          setCertificates([]);
        }
      } finally {
        if (!cancelled) setListsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [salesOrderId]);

  const itemsForKind = useMemo((): DocItem[] => {
    if (docKind === "dispatch") return dispatchNotes;
    if (docKind === "invoice") return invoices;
    if (docKind === "coc") return certificates;
    return [];
  }, [docKind, dispatchNotes, invoices, certificates]);

  useEffect(() => {
    if (docKind === "sales-order") return;
    if (selectedId != null && itemsForKind.some((i) => i.id === selectedId)) return;
    const first = itemsForKind[0]?.id ?? null;
    if (first !== selectedId) {
      setSelectedId(first);
      if (first != null) syncUrl(docKind, first);
    }
  }, [docKind, itemsForKind, selectedId, syncUrl]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setPdfLoading(true);
      setPdfData(null);
      try {
        let blob: Blob | null = null;
        if (docKind === "sales-order") {
          blob = await fetchBlobFromApi(`/api/sales-orders/${salesOrderId}/pdf`);
        } else if (docKind === "dispatch" && selectedId) {
          blob = await despatchNoteService.downloadPdfBlob(salesOrderId, undefined, selectedId);
        } else if (docKind === "invoice" && selectedId) {
          blob = await invoiceService.fetchPdfBlob(selectedId);
        } else if (docKind === "coc" && selectedId) {
          blob = await certificateOfConformityService.downloadPdf(salesOrderId, selectedId);
        }
        if (cancelled || !blob) return;
        const buf = await blob.arrayBuffer();
        if (!cancelled) setPdfData(buf);
      } catch (err: unknown) {
        if (!cancelled) {
          setPdfData(null);
          toast.error((err as Error)?.message || "Could not load PDF preview.");
        }
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    };

    if (docKind !== "sales-order" && !selectedId) {
      setPdfLoading(false);
      setPdfData(null);
      return;
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [docKind, salesOrderId, selectedId]);

  const tabs = useMemo(() => [
    { kind: "dispatch" as const, label: "Dispatch Note", icon: Truck },
    { kind: "invoice" as const, label: "Invoice", icon: Receipt },
    { kind: "sales-order" as const, label: "Sales Order", icon: FileText },
    ...(certificates.length > 0
      ? [{ kind: "coc" as const, label: "CoC", icon: Award }]
      : []),
  ], [certificates.length]);

  const activeLabel = useMemo(() => {
    if (docKind === "sales-order") return `SalesOrder-${salesOrderNumber || salesOrderId}.pdf`;
    const hit = itemsForKind.find((i) => i.id === selectedId);
    return hit?.label || "Document";
  }, [docKind, itemsForKind, selectedId, salesOrderId, salesOrderNumber]);

  const activeFilename = useMemo(() => {
    if (docKind === "sales-order") {
      return `SalesOrder-${salesOrderNumber || salesOrderId}.pdf`;
    }
    const hit = itemsForKind.find((i) => i.id === selectedId);
    if (hit) {
      return `${hit.label}.pdf`;
    }
    if (itemsForKind.length > 0) {
      return `${itemsForKind[0].label}.pdf`;
    }
    return docKind === "dispatch"
      ? `DN-${salesOrderNumber || salesOrderId}.pdf`
      : docKind === "invoice"
        ? `INV-${salesOrderNumber || salesOrderId}.pdf`
        : `COC-${salesOrderNumber || salesOrderId}.pdf`;
  }, [docKind, itemsForKind, selectedId, salesOrderId, salesOrderNumber]);

  const handleTabChange = (kind: SoPreviewDocKind) => {
    setDocKind(kind);
    const nextId =
      kind === "sales-order"
        ? null
        : (kind === "dispatch"
            ? dispatchNotes[0]?.id
            : kind === "invoice"
              ? invoices[0]?.id
              : certificates[0]?.id) ?? null;
    setSelectedId(nextId);
    syncUrl(kind, nextId);
  };

  const handleDownload = async () => {
    if (docKind === "dispatch" && selectedId) {
      onConfigureDispatchDownload?.(selectedId);
      return;
    }
    setDownloading(true);
    try {
      if (docKind === "sales-order") {
        await salesOrderService.downloadPdf(
          salesOrderId,
          `SalesOrder-${salesOrderNumber || salesOrderId}.pdf`
        );
      } else if (docKind === "invoice" && selectedId) {
        await invoiceService.downloadPdf(selectedId, `${activeLabel}.pdf`);
      } else if (docKind === "coc" && selectedId) {
        const blob = await certificateOfConformityService.downloadPdf(salesOrderId, selectedId);
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${activeLabel}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
      }
      toast.success("PDF downloaded.");
    } catch (err: unknown) {
      toast.error((err as Error)?.message || "Download failed.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <article className="q-quotation-preview-screen q-quotation-preview-screen--pdf-only">
      {/* Top Document Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        {/* Document Kind Tabs */}
        <div className="inline-flex flex-wrap items-center p-1 bg-[#F1F3F5] rounded-xl gap-1 max-w-full">
          {tabs.map((t) => {
            const Icon = t.icon;
            const isActive = docKind === t.kind;
            return (
              <button
                key={t.kind}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleTabChange(t.kind)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                  isActive
                    ? "bg-white text-[#8B0000] shadow-sm"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? "text-[#8B0000]" : "text-gray-500"}`} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Action Controls & Filename Badge */}
        <div className="flex flex-wrap items-center gap-2.5 max-w-full">
          {/* Zoom Controls */}
          <div className="inline-flex items-center bg-white border border-gray-200 rounded-lg shadow-sm p-0.5">
            <button
              type="button"
              title="Zoom out"
              onClick={handleZoomOut}
              disabled={zoom <= 0.5 || pdfLoading}
              className="p-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Reset zoom"
              onClick={handleZoomReset}
              disabled={pdfLoading}
              className="px-2 py-0.5 text-xs font-semibold text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors cursor-pointer min-w-[3rem] text-center"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              title="Zoom in"
              onClick={handleZoomIn}
              disabled={zoom >= 2.5 || pdfLoading}
              className="p-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {itemsForKind.length > 1 && docKind !== "sales-order" ? (
            <div className="relative">
              <select
                value={selectedId ?? itemsForKind[0]?.id ?? ""}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setSelectedId(val);
                  syncUrl(docKind, val);
                }}
                aria-label="Select document"
                className="appearance-none bg-white border border-gray-200 text-gray-700 text-xs font-medium pl-3 pr-8 py-1.5 rounded-lg shadow-sm hover:border-gray-300 focus:outline-none focus:ring-1 focus:ring-[#8B0000] cursor-pointer"
              >
                {itemsForKind.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}.pdf
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-gray-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          ) : (
            <div className="bg-white border border-gray-200 text-gray-600 text-xs font-medium px-3.5 py-1.5 rounded-lg shadow-sm">
              {activeFilename}
            </div>
          )}

          <button
            type="button"
            onClick={onBack}
            className="px-4 py-1.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-800 text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            Back
          </button>

          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={downloading || pdfLoading || (docKind !== "sales-order" && !selectedId)}
            className="px-4 py-1.5 bg-[#8B0000] hover:bg-[#700000] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-lg shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {downloading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden />
            ) : (
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden />
            )}
            <span>Download PDF</span>
          </button>
        </div>
      </div>

      {/* Document View Canvas Area */}
      {docKind !== "sales-order" && !listsLoading && itemsForKind.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-16 bg-white border border-gray-200 rounded-xl min-h-[500px] text-gray-500 gap-2">
          <span className="text-base font-semibold text-gray-700">
            No {docKind === "dispatch" ? "Dispatch Notes" : docKind === "invoice" ? "Invoices" : "Certificates"}
          </span>
          <span className="text-xs text-gray-500">
            There are no {docKind === "dispatch" ? "dispatch notes" : docKind === "invoice" ? "invoices" : "certificates of conformity"} linked to this sales order yet.
          </span>
        </div>
      ) : pdfLoading ? (
        <div className="flex flex-col items-center justify-center p-16 bg-white border border-gray-200 rounded-xl min-h-[500px] text-gray-500 gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-[#8B0000]" aria-hidden />
          <span className="text-xs font-medium">Loading {activeLabel}…</span>
        </div>
      ) : (
        <QuotationPdfCanvasPreview
          data={pdfData}
          fitWidth
          zoom={zoom}
          onZoomChange={setZoom}
        />
      )}
    </article>
  );
};
