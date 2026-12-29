import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, CheckCircle2, Download, FileText, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { UnsavedChangesGuard } from "../../components/ui/UnsavedChangesGuard";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { jobService } from "../../api/jobService";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { useTagPermission } from "../../hooks/useTagPermission";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { WorkflowPageTagsBanner } from "../../components/shared/WorkflowPageTagsBanner";
import { NcrPdfDocument } from "../../components/jobs/ncr/NcrPdfDocument";
import { downloadNcrPdf } from "../../lib/ncrPdf";
import { QuotationDesignProvider } from "../../components/quotations/design/QuotationDesignProvider";
import { QDatePicker } from "../../components/quotations/design/QDatePicker";
import {
  formatNcrDateSlash,
  NC_CLASS_OPTIONS,
  NCR_TYPE_OPTIONS,
  type JobNcrFormData,
} from "../../types/ncr.types";

function ncrSlashToIso(val: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec((val || "").trim());
  if (!m) return "";
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return "";
  const probe = new Date(year, month - 1, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return "";
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function isoToNcrSlash(iso: string, shortYear = false): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((iso || "").trim());
  if (!m) return "";
  const year = shortYear ? m[1].slice(-2) : m[1];
  return `${m[3]}/${m[2]}/${year}`;
}

const EMPTY_FORM: JobNcrFormData = {
  ncrNo: "Pending",
  ncrType: "Internal",
  rmaSdrNo: "N/A",
  raisedBy: "",
  raisedDate: formatNcrDateSlash(),
  customerNcrNo: "",
  jobNo: "",
  partDrgNo: "",
  partDescription: "",
  customer: "",
  customerPo: "",
  customerContact: "",
  quantityAffected: "",
  ncClass: "Traceability Defect",
  quantityInBatch: "",
  detailedDescription: "",
  containmentActions: "",
  rootCauses: "",
  correctiveActions: "",
  verificationName: "",
  verificationDate: "",
};

export const JobNcrCreatePage: React.FC = () => {
  const { id, ncrId } = useParams<{ id: string; ncrId?: string }>();
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const isEditMode = Boolean(ncrId);
  const {
    hasPermission: hasNcrPermission,
    enforcementMode: ncrEnforcementMode,
    requiredTagIds: ncrRequiredTagIds,
  } = useTagPermission("job_ncr", "_full_page");

  const [loadingJob, setLoadingJob] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const isDirtyRef = useRef(false);
  const [form, setForm] = useState<JobNcrFormData>(EMPTY_FORM);
  const isReadOnlyEdit =
    isEditMode &&
    (ncrRequiredTagIds.length > 0
      ? !hasNcrPermission && ncrEnforcementMode === "strict"
      : form.raisedByUserId == null ||
        user?.id == null ||
        Number(form.raisedByUserId) !== Number(user.id));

  const markDirty = () => {
    isDirtyRef.current = true;
    setIsDirty(true);
  };
  const markClean = () => {
    isDirtyRef.current = false;
    setIsDirty(false);
  };

  useEffect(() => {
    let cancelled = false;
    const loadJob = async () => {
      if (!id) {
        setLoadingJob(false);
        return;
      }
      try {
        setLoadingJob(true);
        if (isEditMode && ncrId) {
          const ncr = await jobService.getNcr(id, ncrId);
          if (cancelled) return;
          setForm({ ...EMPTY_FORM, ...ncr });
          return;
        }
        const job = await jobService.getById(id);
        if (cancelled) return;
        const jobQty = job.ordered_qty ?? job.item_quantity ?? "";
        setForm((prev) => ({
          ...prev,
          jobNo: String(job.job_number || job.id || ""),
          partDrgNo: String(job.item_code || job.item_title || job.catalog_item?.itemName || ""),
          partDescription: String(job.item_subtitle || job.catalog_item?.itemSubtitle || job.item_title || ""),
          customer: String(job.customer_name || ""),
          customerPo: String(job.sales_order_number || ""),
          quantityInBatch: jobQty !== "" ? String(jobQty) : "",
        }));
      } catch {
        toast.error(isEditMode ? "Could not load this NCR." : "Could not load job details for NCR.");
      } finally {
        if (!cancelled) setLoadingJob(false);
      }
    };
    void loadJob();
    return () => {
      cancelled = true;
    };
  }, [id, isEditMode, ncrId]);

  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      ...prev,
      raisedBy: prev.raisedBy || user.fullName || user.email || "",
    }));
  }, [user]);

  const updateField = <K extends keyof JobNcrFormData>(key: K, value: JobNcrFormData[K]) => {
    markDirty();
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleCancel = () => {
    if (!isDirty) {
      navigate(id ? `/jobs/edit/${id}` : "/jobs");
      return;
    }
    showConfirmModal({
      title: "Discard Unsaved NCR?",
      message: "You have unsaved changes. If you leave now, this NCR will not be raised.",
      confirmText: "Discard",
      cancelText: "Keep Editing",
      onConfirm: () => {
        markClean();
        navigate(id ? `/jobs/edit/${id}` : "/jobs");
      },
    });
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadNcrPdf(form);
      toast.success("NCR PDF downloaded");
    } catch {
      toast.error("Failed to generate NCR PDF");
    } finally {
      setDownloading(false);
    }
  };

  const handleRaiseNcr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyEdit) {
      toast.error("Only the user who created this NCR can edit it.");
      return;
    }
    if (!form.detailedDescription.trim()) {
      toast.error("Please enter a detailed description of the non-conformity.");
      return;
    }
    if (form.raisedDate.trim() && !ncrSlashToIso(form.raisedDate)) {
      toast.error("Please select a valid Raised Date.");
      return;
    }
    if (form.verificationDate.trim() && !ncrSlashToIso(form.verificationDate)) {
      toast.error("Please select a valid Verification Date.");
      return;
    }
    if (!id) return;
    setSubmitting(true);
    try {
      if (isEditMode && ncrId) {
        await jobService.updateNcr(id, ncrId, form);
        markClean();
        toast.success(`NCR ${form.ncrNo} saved.`);
        navigate(`/jobs/edit/${id}`);
        return;
      }
      const created = await jobService.createNcr(id, form);
      const assignedNo = created?.ncrNo ?? created?.ncr_no;
      setForm((prev) => ({
        ...prev,
        id: created?.id,
        ncrNo: assignedNo ? String(assignedNo) : prev.ncrNo,
      }));
      markClean();
      setSubmitted(true);
      toast.success(
        assignedNo
          ? `NCR ${assignedNo} raised. Notifications sent for Job #${form.jobNo || id}.`
          : "NCR raised successfully."
      );
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save NCR.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout hideHeader>
      <UnsavedChangesGuard isDirty={isDirty} isDirtyRef={isDirtyRef} />

      <div className="min-h-screen bg-[#F8FAFC] px-4 sm:px-6 py-4">
        {/* Sticky Top Header */}
        <div className="sticky top-0 z-30 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3 mb-6 bg-[#F8FAFC]/95 backdrop-blur-sm border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleCancel}
              className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50"
              title="Back to Job"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#C00000] shrink-0" />
                <h1 className="text-lg font-bold text-slate-900 truncate">
                  {isReadOnlyEdit
                    ? "View Non-Conformity Report (NCR)"
                    : isEditMode
                      ? "Edit Non-Conformity Report (NCR)"
                      : "Create Non-Conformity Report (NCR)"}
                </h1>
              </div>
              <p className="text-xs text-slate-500">
                SI-QC-012-01 · {form.jobNo ? `Job ${form.jobNo}` : "New NCR"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleCancel}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading}
              className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 disabled:opacity-50"
            >
              {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Download PDF
            </button>
            {!isReadOnlyEdit && (
              <button
                type="submit"
                form="job-ncr-form"
                disabled={submitting}
                className="px-4 py-2 text-xs font-bold text-white bg-[#A00000] hover:bg-[#8B0000] rounded-lg flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                {isEditMode ? "Save NCR" : "Raise NCR"}
              </button>
            )}
          </div>
        </div>

        {isReadOnlyEdit && !loadingJob && (
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            <strong>View only:</strong> Only the user who created this NCR ({form.raisedBy || "its creator"}) can edit it. You can download the PDF or go back to the job to create a new NCR.
          </div>
        )}

        {submitted && (
          <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-950">
            <span>
              <strong>NCR Ready:</strong> Form validated and unsaved state cleared. You can download the exact PDF on the right.
            </span>
            <button
              type="button"
              onClick={() => {
                markClean();
                navigate(id ? `/jobs/edit/${id}` : "/jobs");
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold hover:bg-emerald-800"
            >
              Return to Job
            </button>
          </div>
        )}

        {loadingJob ? (
          <div className="flex items-center justify-center py-20 text-sm text-slate-500 gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading job details...
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            {/* LEFT: NCR Form */}
            <form id="job-ncr-form" onSubmit={handleRaiseNcr} className="space-y-5">
              <fieldset disabled={isReadOnlyEdit} className="contents">
              {/* Section 1 */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-bold text-slate-900">Section 1 — NCR Details</h2>
                  <span className="text-xs font-semibold text-slate-500">NCR No: {form.ncrNo}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">NCR Type</label>
                    <select
                      value={form.ncrType}
                      onChange={(e) => updateField("ncrType", e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-900"
                    >
                      {NCR_TYPE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">RMA / SDR No.</label>
                    <input
                      type="text"
                      value={form.rmaSdrNo}
                      onChange={(e) => updateField("rmaSdrNo", e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Raised by (Auto-fetched)</label>
                    <input
                      type="text"
                      value={form.raisedBy}
                      readOnly
                      tabIndex={-1}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 text-slate-600 cursor-not-allowed"
                    />
                  </div>

                  <div id="quotation-form" className="self-end">
                    <QuotationDesignProvider>
                      <QDatePicker
                        label="Raised Date"
                        value={ncrSlashToIso(form.raisedDate)}
                        readOnly={isReadOnlyEdit}
                        onChange={(iso) => updateField("raisedDate", iso ? isoToNcrSlash(iso, false) : "")}
                      />
                    </QuotationDesignProvider>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Customer NCR No.</label>
                    <input
                      type="text"
                      value={form.customerNcrNo}
                      onChange={(e) => updateField("customerNcrNo", e.target.value)}
                      placeholder="e.g. 83071-1"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Job No. (Auto-fetched)</label>
                    <input
                      type="text"
                      value={form.jobNo}
                      readOnly
                      tabIndex={-1}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 text-slate-600 cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Part / Drg No. (Auto-fetched)</label>
                    <textarea
                      rows={2}
                      value={form.partDrgNo}
                      readOnly
                      tabIndex={-1}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 text-slate-600 cursor-not-allowed resize-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Part Description (Auto-fetched)</label>
                    <textarea
                      rows={2}
                      value={form.partDescription}
                      readOnly
                      tabIndex={-1}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 text-slate-600 cursor-not-allowed resize-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Customer (Auto-fetched)</label>
                    <input
                      type="text"
                      value={form.customer}
                      readOnly
                      tabIndex={-1}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 text-slate-600 cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Customer PO (Auto-fetched)</label>
                    <input
                      type="text"
                      value={form.customerPo}
                      readOnly
                      tabIndex={-1}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 text-slate-600 cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Customer contact</label>
                    <input
                      type="text"
                      value={form.customerContact}
                      onChange={(e) => updateField("customerContact", e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">NC Class</label>
                    <select
                      value={form.ncClass}
                      onChange={(e) => updateField("ncClass", e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-900"
                    >
                      {NC_CLASS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Quantity affected</label>
                    <input
                      type="text"
                      value={form.quantityAffected}
                      onChange={(e) => updateField("quantityAffected", e.target.value)}
                      placeholder="e.g. 15"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Quantity in batch (Auto-fetched)</label>
                    <input
                      type="text"
                      value={form.quantityInBatch}
                      readOnly
                      tabIndex={-1}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 text-slate-600 cursor-not-allowed"
                    />
                  </div>
                </div>
              </div>

              {/* Sections 2 - 5 */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4 text-xs">
                <WorkflowPageTagsBanner entityType="job_ncr" />
                <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                  Sections 2–5 — Non-Conformity &amp; Actions
                </h2>

                <TagGatedSection
                  entityType="job_ncr"
                  sectionKey="ncr_raise"
                  entityId={ncrId ? Number(ncrId) : null}
                >
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Section 2: Detailed description of non conformity <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={form.detailedDescription}
                      onChange={(e) => updateField("detailedDescription", e.target.value)}
                      placeholder="Describe what went wrong..."
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                </TagGatedSection>

                <TagGatedSection
                  entityType="job_ncr"
                  sectionKey="ncr_containment_root_cause"
                  entityId={ncrId ? Number(ncrId) : null}
                  className="space-y-4"
                >
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Section 3: Containment Action(s)
                    </label>
                    <textarea
                      rows={3}
                      value={form.containmentActions}
                      onChange={(e) => updateField("containmentActions", e.target.value)}
                      placeholder="Immediate containment steps..."
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Section 4: Root Cause(s)
                    </label>
                    <textarea
                      rows={3}
                      value={form.rootCauses}
                      onChange={(e) => updateField("rootCauses", e.target.value)}
                      placeholder="Root cause analysis..."
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                </TagGatedSection>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Section 5: Corrective Action(s)
                  </label>
                  <textarea
                    rows={3}
                    value={form.correctiveActions}
                    onChange={(e) => updateField("correctiveActions", e.target.value)}
                    placeholder="Corrective & preventive actions..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              {/* Section 6 */}
              <TagGatedSection
                entityType="job_ncr"
                sectionKey="ncr_corrective_verification"
                entityId={ncrId ? Number(ncrId) : null}
              >
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4 text-xs">
                  <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                    Section 6 — Verification of Corrective Action(s) - Close Off
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Name</label>
                      <input
                        type="text"
                        value={form.verificationName}
                        onChange={(e) => updateField("verificationName", e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                      />
                    </div>
                    <div id="quotation-form" className="self-end">
                      <QuotationDesignProvider>
                        <QDatePicker
                          label="Verification Date"
                          value={ncrSlashToIso(form.verificationDate)}
                          readOnly={isReadOnlyEdit}
                          onChange={(iso) => updateField("verificationDate", iso ? isoToNcrSlash(iso, true) : "")}
                        />
                      </QuotationDesignProvider>
                    </div>
                  </div>
                </div>
              </TagGatedSection>
              </fieldset>
            </form>

            {/* RIGHT: Live Exact PDF Preview */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#C00000]" />
                  <h2 className="text-sm font-bold text-slate-900">Live PDF Preview (SI-QC-012-01)</h2>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={downloading}
                  className="text-xs font-semibold text-[#A00000] hover:underline flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF
                </button>
              </div>
              <div className="overflow-auto bg-slate-100 p-4 rounded-xl border border-slate-200 max-h-[82vh]">
                <div className="flex justify-center">
                  <div style={{ zoom: 0.78 }}>
                    <NcrPdfDocument data={form} previewMode />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};
