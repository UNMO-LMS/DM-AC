import React, { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { CheckCircle, ClipboardCheck, Edit, XCircle, Download, Activity, Clock } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { AccentCard } from "../../components/quotations/AccentCard";
import { PreviewRow } from "../../components/reviews/ReviewFields";
import { qualityService } from "../../api/qualityService";
import type { QualityInspection } from "../../types/quality.types";
import { QualityStatusPill } from "../../components/quality/QualityStatusPill";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

export const QualityInspectionPreview: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [inspection, setInspection] = useState<QualityInspection | null>(null);

  const load = () => {
    if (!id) return;
    setLoading(true);
    qualityService
      .getById(id)
      .then(setInspection)
      .catch((err) => toast.error(err?.response?.data?.message || "Failed to load inspection"))
      .finally(() => setLoading(false));
  };

  useEffect(load, [id]);

  const handleApprove = () => {
    if (!id) return;
    showConfirmModal({
      title: "Approve this inspection?",
      message: "The inspection will be marked as Passed.",
      confirmText: "Approve",
      cancelText: "Cancel",
      type: "info",
      onConfirm: async () => {
        setActing(true);
        try {
          await qualityService.approve(id);
          showSuccessToast("Inspection approved");
          load();
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to approve");
        } finally {
          setActing(false);
        }
      },
    });
  };

  const handleReject = () => {
    if (!id) return;
    showConfirmModal({
      title: "Reject this inspection?",
      message: "The inspection will be marked as Failed.",
      confirmText: "Reject",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        setActing(true);
        try {
          await qualityService.reject(id);
          showSuccessToast("Inspection rejected");
          load();
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to reject");
        } finally {
          setActing(false);
        }
      },
    });
  };

  const handleExportPDF = () => {
    window.print();
  };

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex items-center justify-center h-full p-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
        </div>
      </DashboardLayout>
    );
  }

  if (!inspection) {
    return (
      <DashboardLayout hideHeader>
        <div className="p-12 text-center text-gray-500">Inspection not found.</div>
      </DashboardLayout>
    );
  }

  const canDecide = !["Passed", "Failed"].includes(inspection.status || "");
  
  const passRate = inspection.quantityInspected && inspection.quantityInspected > 0 
    ? (((inspection.quantityPassed || 0) / inspection.quantityInspected) * 100).toFixed(1) 
    : "0.0";

  return (
    <DashboardLayout hideHeader>
      <div className="p-4 sm:p-6 max-w-[1200px] mx-auto space-y-6">
        <div className="flex items-start justify-between gap-4 flex-wrap print:hidden">
          <div>
            <h1 className="text-2xl sm:text-[32px] font-bold text-gray-900">Quality Inspection Review</h1>
            <p className="text-lg text-gray-600 mt-1">
              {inspection.inspectionNumber} · <span className="text-[#A00000]">{inspection.inspectionType}</span>
            </p>
            <div className="flex items-center gap-4 mt-2 text-sm text-gray-500 flex-wrap">
              <span>Inspector: {inspection.inspectorName || "—"}</span>
              <span>Date: {fmtDate(inspection.inspectionDate)}</span>
              <QualityStatusPill status={inspection.status} />
            </div>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={handleExportPDF}
              className="flex items-center gap-2 px-5 py-2.5 bg-gray-100 text-gray-700 rounded-full text-sm font-semibold hover:bg-gray-200"
            >
              <Download className="w-4 h-4" />
              Export PDF
            </button>
            {canDecide && (
              <>
                <button
                  type="button"
                  disabled={acting}
                  onClick={handleApprove}
                  className="flex items-center gap-2 px-5 py-2.5 bg-[#059669] text-white rounded-full text-sm font-semibold hover:bg-[#047857] disabled:opacity-50"
                >
                  <CheckCircle className="w-4 h-4" />
                  Approve
                </button>
                <button
                  type="button"
                  disabled={acting}
                  onClick={handleReject}
                  className="flex items-center gap-2 px-5 py-2.5 bg-white border border-red-300 text-red-600 rounded-full text-sm font-semibold hover:bg-red-50 disabled:opacity-50"
                >
                  <XCircle className="w-4 h-4" />
                  Reject
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => navigate(`/quality-control/edit/${inspection.id}`)}
              className="flex items-center gap-2 px-5 py-2.5 bg-[#A00000] text-white rounded-full text-sm font-semibold hover:bg-[#8A0E1A]"
            >
              <Edit className="w-4 h-4" />
              Edit
            </button>
          </div>
        </div>

        {/* PDF Header (Hidden on Screen) */}
        <div className="hidden print:block mb-8 border-b-2 border-gray-900 pb-4">
          <h1 className="text-2xl font-bold text-gray-900 uppercase tracking-widest">Quality Inspection Report</h1>
          <div className="flex justify-between mt-2">
            <p className="text-gray-700 font-bold">Inspection: {inspection.inspectionNumber}</p>
            <p className="text-gray-700">Date: {fmtDate(inspection.inspectionDate)}</p>
          </div>
        </div>

        <AccentCard accentColor="#A00000" title="Inspection Details" icon={<ClipboardCheck className="w-5 h-5 text-[#A00000]" />}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
            <PreviewRow label="Inspection Number" value={inspection.inspectionNumber} />
            <PreviewRow label="Type" value={inspection.inspectionType} />
            <PreviewRow label="Status" value={inspection.status} />
            <PreviewRow label="Priority" value={inspection.priority} />
            <PreviewRow label="Inspector" value={inspection.inspectorName} />
            <PreviewRow label="Inspection Date" value={fmtDate(inspection.inspectionDate)} />
            <PreviewRow label="Completion Date" value={fmtDate(inspection.completionDate)} />
            <PreviewRow label="Item Number" value={inspection.itemNumber} />
            <PreviewRow label="Item Description" value={inspection.itemDescription} />
            <PreviewRow label="Batch Number" value={inspection.batchNumber} />
            <PreviewRow label="Lot Number" value={inspection.lotNumber} />
            <PreviewRow label="Quantity Inspected" value={inspection.quantityInspected} />
            <PreviewRow label="Quantity Passed" value={inspection.quantityPassed} />
            <PreviewRow label="Quantity Failed" value={inspection.quantityFailed} />
            <PreviewRow label="Overall Result" value={inspection.overallResult} />
            
            {/* Clickable Source Links */}
            <PreviewRow label="Related Purchase Order" value={inspection.relatedPurchaseOrderId ? <Link to={`/purchase-orders/view/${inspection.relatedPurchaseOrderId}`} className="text-[#A00000] hover:underline font-semibold">PO #{inspection.relatedPurchaseOrderId}</Link> : "—"} />
            <PreviewRow label="Related Sales Order" value={inspection.relatedSalesOrderId ? <Link to={`/sales-orders/list`} className="text-[#A00000] hover:underline font-semibold">SO #{inspection.relatedSalesOrderId}</Link> : "—"} />
            <PreviewRow label="Related Job" value={inspection.relatedJobId ? <Link to={`/jobs/edit/${inspection.relatedJobId}`} className="text-[#A00000] hover:underline font-semibold">Job #{inspection.relatedJobId}</Link> : "—"} />

            <PreviewRow label="Notes" value={inspection.notes} />
            <PreviewRow label="Recommendations" value={inspection.recommendations} />
            <PreviewRow label="Corrective Actions" value={inspection.correctiveActions} />
          </div>
        </AccentCard>

        {/* Quality Metrics */}
        <AccentCard accentColor="#10B981" title="Quality Metrics" icon={<Activity className="w-5 h-5 text-[#10B981]" />}>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-6">
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Pass Rate</p>
              <p className="text-2xl font-black text-gray-900">{passRate}%</p>
            </div>
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Critical Defects</p>
              <p className="text-2xl font-black text-red-600">{(inspection as any).criticalDefects || 0}</p>
            </div>
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Major Defects</p>
              <p className="text-2xl font-black text-orange-600">{(inspection as any).majorDefects || 0}</p>
            </div>
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Total Defects</p>
              <p className="text-2xl font-black text-gray-900">{(inspection as any).defectCount || 0}</p>
            </div>
          </div>
        </AccentCard>

        {inspection.checklistItems && inspection.checklistItems.length > 0 && (
          <AccentCard accentColor="#2563EB" title="Checklist" icon={<ClipboardCheck className="w-5 h-5 text-[#2563EB]" />}>
            <div className="space-y-3">
              {inspection.checklistItems.map((item, idx) => (
                <div key={item.id ?? idx} className="p-4 rounded-lg bg-gray-50 border border-gray-100 print:break-inside-avoid">
                  <p className="font-semibold text-gray-900">{item.checklistItemName}</p>
                  {item.requirement && <p className="text-sm text-gray-600 mt-1">{item.requirement}</p>}
                  <p className="text-sm mt-2">
                    Result: <span className="font-medium">{item.result || (item.passed ? "Pass" : "—")}</span>
                  </p>
                </div>
              ))}
            </div>
          </AccentCard>
        )}

        {inspection.tests && inspection.tests.length > 0 && (
          <AccentCard accentColor="#7C3AED" title="Tests" icon={<ClipboardCheck className="w-5 h-5 text-[#7C3AED]" />}>
            <div className="space-y-3">
              {inspection.tests.map((t, idx) => (
                <div key={t.id ?? idx} className="p-4 rounded-lg bg-gray-50 border border-gray-100 grid grid-cols-2 gap-2 text-sm print:break-inside-avoid">
                  <PreviewRow label="Test" value={t.testName} />
                  <PreviewRow label="Result" value={t.result} />
                  <PreviewRow label="Measured" value={t.measuredValue} />
                  <PreviewRow label="Specification" value={t.specification} />
                </div>
              ))}
            </div>
          </AccentCard>
        )}

        {inspection.nonConformances && inspection.nonConformances.length > 0 && (
          <AccentCard accentColor="#DC2626" title="Non-Conformances" icon={<XCircle className="w-5 h-5 text-[#DC2626]" />}>
            <div className="space-y-3">
              {inspection.nonConformances.map((ncr, idx) => (
                <div key={ncr.id ?? idx} className="p-4 rounded-lg bg-red-50 border border-red-100 print:break-inside-avoid">
                  <p className="font-semibold text-gray-900">{ncr.defectType}</p>
                  <p className="text-sm text-gray-700 mt-1">{ncr.defectDescription}</p>
                  {ncr.quantityAffected != null && (
                    <p className="text-sm text-gray-500 mt-1">Qty affected: {ncr.quantityAffected}</p>
                  )}
                </div>
              ))}
            </div>
          </AccentCard>
        )}

        {/* Timeline */}
        <AccentCard accentColor="#6B7280" title="Timeline" icon={<Clock className="w-5 h-5 text-gray-500" />}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
            <PreviewRow label="Created At" value={fmtDate(inspection.createdAt)} />
            <PreviewRow label="Last Updated" value={fmtDate((inspection as any).updatedAt)} />
            <PreviewRow label="Created By" value={(inspection as any).createdByUser?.name || "System"} />
          </div>
        </AccentCard>

      </div>
    </DashboardLayout>
  );
};
