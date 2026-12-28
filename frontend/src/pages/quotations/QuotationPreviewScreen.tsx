import React, { useEffect, useState } from "react";
import { Download, Loader2, FileText, ZoomIn, ZoomOut } from "lucide-react";
import toast from "react-hot-toast";
import { quotationService } from "../../api/quotationService";
import { fetchBlobFromApi } from "../../lib/fetchBlob";
import { QuotationPdfCanvasPreview } from "../../components/quotations/QuotationPdfCanvasPreview";

export type QuotationPreviewScreenProps = {
  quotationId: number;
  onBack: () => void;
  quotationNumber?: string;
};

export const QuotationPreviewScreen: React.FC<QuotationPreviewScreenProps> = ({
  quotationId,
  onBack,
  quotationNumber,
}) => {
  const [pdfData, setPdfData] = useState<ArrayBuffer | null>(null);
  const [pdfLoading, setPdfLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [zoom, setZoom] = useState(1);

  const handleZoomIn = () => setZoom((z) => Math.min(2.5, Math.round((z + 0.15) * 100) / 100));
  const handleZoomOut = () => setZoom((z) => Math.max(0.5, Math.round((z - 0.15) * 100) / 100));
  const handleZoomReset = () => setZoom(1);

  useEffect(() => {
    let cancelled = false;

    const loadPdf = async () => {
      setPdfLoading(true);
      try {
        const blob = await fetchBlobFromApi(`/api/quotations/${quotationId}/pdf`);
        if (cancelled) return;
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

    void loadPdf();

    return () => {
      cancelled = true;
    };
  }, [quotationId]);

  const activeFilename = quotationNumber
    ? `Quotation-${quotationNumber}.pdf`
    : `Quotation-${quotationId}.pdf`;

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await quotationService.downloadPdf(quotationId, activeFilename);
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
        <div className="inline-flex items-center p-1 bg-[#F1F3F5] rounded-xl gap-1">
          <div className="px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 bg-white text-[#8B0000] shadow-sm">
            <FileText className="w-3.5 h-3.5 shrink-0 text-[#8B0000]" />
            <span>Quotation</span>
          </div>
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

          <div className="bg-white border border-gray-200 text-gray-600 text-xs font-medium px-3.5 py-1.5 rounded-lg shadow-sm">
            {activeFilename}
          </div>

          <button
            type="button"
            onClick={onBack}
            className="px-4 py-1.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-800 text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            Back
          </button>

          <button
            type="button"
            onClick={() => void handleDownloadPdf()}
            disabled={downloading || pdfLoading}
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

      {pdfLoading ? (
        <div className="flex flex-col items-center justify-center p-16 bg-white border border-gray-200 rounded-xl min-h-[500px] text-gray-500 gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-[#8B0000]" aria-hidden />
          <span className="text-xs font-medium">Loading Quotation…</span>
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
