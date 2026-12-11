import React, { useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import { downloadDashboardReport } from "../../lib/dashboardReports/downloadDashboardReport";
import { prepareReportLogos } from "../../lib/dashboardReports/prepareLogos";
import { findDashboardReportLoader, normalizeDashboardPath } from "../../lib/dashboardReports/registry";
import { SalesOrderReportDownloadModal } from "../salesOrders/SalesOrderReportDownloadModal";
import { salesOrderService } from "../../api/salesOrderService";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import { jobService } from "../../api/jobService";
import { quotationService } from "../../api/quotationService";
import { employeeService } from "../../api/employeeService";
import { dashboardService } from "../../api/dashboardService";

function isSalesOrdersListRoute(pathname: string): boolean {
  const p = normalizeDashboardPath(pathname);
  return p === "/sales-orders" || p === "/sales-orders/list";
}

function isPurchaseOrdersListRoute(pathname: string): boolean {
  const p = normalizeDashboardPath(pathname);
  return p === "/purchase-orders" || p === "/purchase-orders/list";
}

function isJobsListRoute(pathname: string): boolean {
  const p = normalizeDashboardPath(pathname);
  return p === "/jobs" || p === "/jobs/list";
}

function isQuotationsListRoute(pathname: string): boolean {
  const p = normalizeDashboardPath(pathname);
  return p === "/quotations" || p === "/quotations/list";
}

function isMainDashboardRoute(pathname: string): boolean {
  const p = normalizeDashboardPath(pathname);
  return p === "/dashboard" || p === "/";
}

function isEmployeesListRoute(pathname: string): boolean {
  const p = normalizeDashboardPath(pathname);
  return (
    p === "/employees" ||
    p === "/employees/hierarchy" ||
    p === "/team" ||
    (p.startsWith("/employees") && p !== "/employees/attendance")
  );
}

export interface DashboardReportDownloadButtonProps {
  /** Optional custom trigger button (e.g. menu item inside ManagementListShell Export dropdown). */
  renderTrigger?: (opts: { onClick: () => void; busy: boolean }) => React.ReactNode;
}

/** Red download control that sits with the notification bell and profile. */
export const DashboardReportDownloadButton: React.FC<DashboardReportDownloadButtonProps> = ({
  renderTrigger,
}) => {
  const { pathname } = useLocation();
  const [busy, setBusy] = useState(false);
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const salesOrdersList = isSalesOrdersListRoute(pathname);
  const purchaseOrdersList = isPurchaseOrdersListRoute(pathname);
  const jobsList = isJobsListRoute(pathname);
  const quotationsList = isQuotationsListRoute(pathname);
  const employeesList = isEmployeesListRoute(pathname);
  const mainDashboard = isMainDashboardRoute(pathname);
  const periodReportList =
    salesOrdersList ||
    purchaseOrdersList ||
    jobsList ||
    quotationsList ||
    employeesList ||
    mainDashboard;

  const loader =
    !periodReportList &&
    (findDashboardReportLoader(pathname) ||
      (typeof window !== "undefined" ? findDashboardReportLoader(window.location.pathname) : null));

  useEffect(() => {
    if (loader) void prepareReportLogos();
  }, [loader]);

  if (!periodReportList && !loader) return null;

  const onPeriodReportDownload = async (startDate: string, endDate: string) => {
    setBusy(true);
    const toastId = salesOrdersList
      ? "so-report-download"
      : purchaseOrdersList
        ? "po-report-download"
        : jobsList
          ? "job-report-download"
          : employeesList
            ? "emp-report-download"
            : mainDashboard
              ? "dashboard-report-download"
              : "qt-report-download";
    const loadingMsg = salesOrdersList
      ? "Generating sales order report…"
      : purchaseOrdersList
        ? "Generating purchase order report…"
        : jobsList
          ? "Generating jobs report…"
          : employeesList
            ? "Generating employees report…"
            : mainDashboard
              ? "Generating executive dashboard report…"
              : "Generating quotations report…";
    toast.loading(loadingMsg, { id: toastId });
    try {
      if (salesOrdersList) {
        await salesOrderService.downloadPeriodReport(startDate, endDate);
      } else if (purchaseOrdersList) {
        await purchaseOrderService.downloadPeriodReport(startDate, endDate);
      } else if (jobsList) {
        await jobService.downloadPeriodReport(startDate, endDate);
      } else if (employeesList) {
        await employeeService.downloadPeriodReport(startDate, endDate);
      } else if (mainDashboard) {
        await dashboardService.downloadExecutiveReport(startDate, endDate);
      } else {
        await quotationService.downloadPeriodReport(startDate, endDate);
      }
      toast.success("Report downloaded", { id: toastId });
      setPeriodModalOpen(false);
    } catch (err: any) {
      toast.error(err?.message || "Could not download report", { id: toastId });
    } finally {
      setBusy(false);
    }
  };

  const onDashboardDownload = async () => {
    if (!loader) return;
    setBusy(true);
    const toastId = "dashboard-report-download";
    toast.loading("Preparing report data...", { id: toastId });
    try {
      const report = await loader();
      toast.loading("Rendering PDF pages...", { id: toastId });
      await downloadDashboardReport(report, (current, total) => {
        toast.loading(`Generating PDF: page ${current} of ${total}...`, { id: toastId });
      });
      toast.success("Report downloaded successfully!", { id: toastId });
    } catch (err: any) {
      toast.error(err?.message || "Could not download the report", { id: toastId });
    } finally {
      setBusy(false);
    }
  };

  const onClick = () => {
    if (periodReportList) setPeriodModalOpen(true);
    else void onDashboardDownload();
  };

  const periodModalTitle = salesOrdersList
    ? "Download sales order report"
    : purchaseOrdersList
      ? "Download purchase order report"
      : jobsList
        ? "Download jobs report"
        : employeesList
          ? "Download employees report"
          : mainDashboard
            ? "Download executive dashboard report"
            : "Download quotations report";

  return (
    <>
      {renderTrigger ? (
        renderTrigger({ onClick, busy })
      ) : (
        <button
          type="button"
          onClick={onClick}
          disabled={busy}
          title="Download report"
          aria-label="Download report"
          className="relative p-1 text-[#A00000] hover:text-[#8A0E1A] transition-colors flex items-center justify-center disabled:opacity-60"
        >
          {busy ? (
            <Loader2 className="h-6 w-6 animate-spin" strokeWidth={2.5} />
          ) : (
            <Download className="h-6 w-6" strokeWidth={2.5} />
          )}
        </button>
      )}
      {periodReportList && (
        <SalesOrderReportDownloadModal
          open={periodModalOpen}
          onClose={() => !busy && setPeriodModalOpen(false)}
          onDownload={onPeriodReportDownload}
          busy={busy}
          title={periodModalTitle}
          description="Choose a reporting period (Europe/London)."
        />
      )}
    </>
  );
};
