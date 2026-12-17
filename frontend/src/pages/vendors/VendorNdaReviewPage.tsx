import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Download } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { VendorNdaSubmissionAnswers } from "../../components/vendors/VendorNdaSubmissionAnswers";
import {
  acceptVendorNdaSubmission,
  downloadVendorNdaSubmissionPdf,
  fetchVendorNdaEnabled,
  getVendorNdaHistory,
  rejectVendorNdaSubmission,
  type InternalAssessmentPayload,
} from "../../api/vendorNdaService";
import { api } from "../../lib/api";
export const VendorNdaReviewPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const vendorId = Number(id);
  const [loading, setLoading] = useState(true);
  const [vendorName, setVendorName] = useState("");
  const [pending, setPending] = useState<any>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [downloadingDoc, setDownloadingDoc] = useState<string | null>(null);
  const [internalAssessment, setInternalAssessment] = useState<InternalAssessmentPayload>({
    docsReviewed: {
      isoCert: false,
      qualityPolicy: false,
      hsPolicy: false,
      employersLiability: false,
      publicLiability: false,
      productLiability: false,
    },
    productServiceReviewed: "",
    recordOfReviewRef: "",
    decisionStatus: "Approved",
    furtherActionsRequired: "",
    approvedBy: "",
    approvedDate: new Date().toISOString().slice(0, 10),
  });

  const load = useCallback(async () => {
    if (!vendorId || !Number.isFinite(vendorId)) return;
    setLoading(true);
    try {
      const enabled = await fetchVendorNdaEnabled();
      if (!enabled) {
        toast.error("Supplier Assessment Form is not enabled.");
        navigate(`/vendors/edit/${vendorId}`);
        return;
      }
      const [vendorRes, ndaRes] = await Promise.all([
        api.get(`/api/vendors/${vendorId}`),
        getVendorNdaHistory(vendorId),
      ]);
      setVendorName(vendorRes.data?.vendor?.vendorName || `Vendor #${vendorId}`);
      setPending(ndaRes?.pendingSubmission || null);
    } catch {
      toast.error("Could not load submission.");
      navigate(`/vendors/edit/${vendorId}`);
    } finally {
      setLoading(false);
    }
  }, [vendorId, navigate]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAccept = async () => {
    if (!pending?.id) return;
    setSubmitting(true);
    try {
      await acceptVendorNdaSubmission(vendorId, String(pending.id), internalAssessment);
      toast.success("Supplier Assessment Form approved");
      navigate(`/vendors/edit/${vendorId}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Accept failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPdf = async (doc: "combined" | "nda") => {
    if (!pending?.id) return;
    setDownloadingDoc(doc);
    try {
      await downloadVendorNdaSubmissionPdf(vendorId, String(pending.id), doc);
    } catch {
      toast.error("Failed to download PDF");
    } finally {
      setDownloadingDoc(null);
    }
  };

  const handleReject = async () => {
    if (!pending?.id || !rejectReason.trim()) {
      toast.error("Rejection reason is required");
      return;
    }
    setSubmitting(true);
    try {
      await rejectVendorNdaSubmission(vendorId, String(pending.id), rejectReason.trim());
      toast.success("Submission rejected");
      navigate(`/vendors/edit/${vendorId}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Reject failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to={`/vendors/edit/${vendorId}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-[#A00000]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to vendor
          </Link>
        </div>

        <header>
          <h1 className="text-2xl font-bold text-slate-900">Review Supplier Assessment Form</h1>
          <p className="text-sm text-slate-600 mt-1">{vendorName}</p>
        </header>

        {loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : !pending ? (
          <div className="rounded-xl border bg-white p-6 text-sm text-slate-600">
            There is no pending Supplier Assessment Form submission for this vendor.
          </div>
        ) : (
          <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
            <div className="border-b px-5 py-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                  Submitted
                </p>
                <p className="text-sm font-medium text-slate-900">
                  {pending.submittedAt
                    ? new Date(pending.submittedAt).toLocaleString("en-GB")
                    : "—"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={downloadingDoc !== null}
                  onClick={() => void handleDownloadPdf("combined")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" />
                  {downloadingDoc === "combined" ? "Generating…" : "Download Full PDF"}
                </button>
                <button
                  type="button"
                  disabled={downloadingDoc !== null}
                  onClick={() => void handleDownloadPdf("nda")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" />
                  {downloadingDoc === "nda" ? "Generating…" : "Download NDA PDF"}
                </button>
                <span className="text-xs font-bold px-2 py-1 rounded bg-amber-50 text-amber-800 border border-amber-200">
                  Awaiting decision
                </span>
              </div>
            </div>
            <div className="px-5 py-5 space-y-6">
              <VendorNdaSubmissionAnswers
                answers={pending.answersJson}
                vendorId={vendorId}
                submissionId={pending.id}
              />

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">
                  Strategic Innovations use only – Assessment
                </h3>

                <div>
                  <p className="text-xs font-semibold text-slate-700 mb-2">Documents Reviewed</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                    {(
                      [
                        ["isoCert", "ISO 9001/AS9120 Cert."],
                        ["qualityPolicy", "Quality Policy"],
                        ["hsPolicy", "H&S Policy"],
                        ["employersLiability", "Employers Liability"],
                        ["publicLiability", "Public Liability"],
                        ["productLiability", "Product Liability"],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(internalAssessment.docsReviewed?.[key])}
                          onChange={(e) =>
                            setInternalAssessment((prev) => ({
                              ...prev,
                              docsReviewed: {
                                ...(prev.docsReviewed || {}),
                                [key]: e.target.checked,
                              },
                            }))
                          }
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Product/Service Reviewed
                    </label>
                    <select
                      value={internalAssessment.productServiceReviewed || ""}
                      onChange={(e) =>
                        setInternalAssessment((prev) => ({
                          ...prev,
                          productServiceReviewed: e.target.value as "YES" | "NO" | "",
                        }))
                      }
                      className="w-full border rounded-lg px-2.5 py-1.5 bg-white text-sm"
                    >
                      <option value="">Select…</option>
                      <option value="YES">Yes</option>
                      <option value="NO">No</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Record of Review Ref
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. PO0093"
                      value={internalAssessment.recordOfReviewRef || ""}
                      onChange={(e) =>
                        setInternalAssessment((prev) => ({
                          ...prev,
                          recordOfReviewRef: e.target.value,
                        }))
                      }
                      className="w-full border rounded-lg px-2.5 py-1.5 bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Assessment Status
                    </label>
                    <select
                      value={internalAssessment.decisionStatus || "Approved"}
                      onChange={(e) =>
                        setInternalAssessment((prev) => ({
                          ...prev,
                          decisionStatus: e.target.value as "Approved" | "Pending" | "Rejected",
                        }))
                      }
                      className="w-full border rounded-lg px-2.5 py-1.5 bg-white text-sm"
                    >
                      <option value="Approved">Approved</option>
                      <option value="Pending">Pending</option>
                      <option value="Rejected">Rejected</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Approved by
                    </label>
                    <input
                      type="text"
                      placeholder="Approver name"
                      value={internalAssessment.approvedBy || ""}
                      onChange={(e) =>
                        setInternalAssessment((prev) => ({
                          ...prev,
                          approvedBy: e.target.value,
                        }))
                      }
                      className="w-full border rounded-lg px-2.5 py-1.5 bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Approval Date
                    </label>
                    <input
                      type="date"
                      value={internalAssessment.approvedDate || ""}
                      onChange={(e) =>
                        setInternalAssessment((prev) => ({
                          ...prev,
                          approvedDate: e.target.value,
                        }))
                      }
                      className="w-full border rounded-lg px-2.5 py-1.5 bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Further actions required? (Approval pending)
                    </label>
                    <input
                      type="text"
                      placeholder="Optional notes"
                      value={internalAssessment.furtherActionsRequired || ""}
                      onChange={(e) =>
                        setInternalAssessment((prev) => ({
                          ...prev,
                          furtherActionsRequired: e.target.value,
                        }))
                      }
                      className="w-full border rounded-lg px-2.5 py-1.5 bg-white text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>
            <div className="border-t bg-slate-50 px-5 py-4 flex flex-col sm:flex-row flex-wrap gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleAccept()}
                className="px-5 py-2.5 rounded-lg bg-green-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                Accept
              </button>
              <input
                type="text"
                placeholder="Rejection reason (required to reject)"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="flex-1 min-w-[200px] border rounded-lg px-3 py-2 text-sm"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleReject()}
                className="px-5 py-2.5 rounded-lg bg-red-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                Reject
              </button>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};