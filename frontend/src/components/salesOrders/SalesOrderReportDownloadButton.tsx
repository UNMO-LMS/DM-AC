import React, { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { salesOrderService } from "../../api/salesOrderService";
import { SalesOrderReportDownloadModal } from "./SalesOrderReportDownloadModal";

export const SalesOrderReportDownloadButton: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const onDownload = async (startDate: string, endDate: string) => {
    setBusy(true);
    const toastId = "so-report-download";
    toast.loading("Generating sales order report…", { id: toastId });
    try {
      await salesOrderService.downloadPeriodReport(startDate, endDate);
      toast.success("Report downloaded", { id: toastId });
      setOpen(false);
    } catch (err: any) {
      toast.error(err?.message || "Could not download report", { id: toastId });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={busy}
        title="Download sales order report"
        aria-label="Download sales order report"
        className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-[#A00000] border border-[#A00000]/30 bg-white hover:bg-[#FFF5F5] disabled:opacity-60"
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
        Report
      </button>
      <SalesOrderReportDownloadModal
        open={open}
        onClose={() => !busy && setOpen(false)}
        onDownload={onDownload}
        busy={busy}
      />
    </>
  );
};
