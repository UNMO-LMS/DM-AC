import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import type { Vendor } from "../../types/vendor.types";
import { api } from "../../lib/api";
import {
  acceptVendorNdaSubmission,
  downloadVendorNdaSubmissionPdf,
  getVendorNdaHistory,
  rejectVendorNdaSubmission,
  resendVendorNda,
  sendVendorNda,
} from "../../api/vendorNdaService";
import { vendorNdaBadgeLabel, vendorNdaGrandfathered, vendorNdaStatus } from "../../lib/vendorNdaUtils";
import {
  VENDOR_NDA_ATTACHMENT_KEYS,
} from "../../lib/vendorNdaFormSchema";
import { VendorNdaSubmissionAnswers } from "./VendorNdaSubmissionAnswers";

type Props = {
  vendor: Vendor;
  vendorNdaEnabled: boolean;
  onVendorRefresh: () => Promise<void>;
};

export const VendorNdaPanel: React.FC<Props> = ({ vendor, vendorNdaEnabled, onVendorRefresh }) => {
  const [email, setEmail] = useState(vendor.emailAddress || "");
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const loadHistory = useCallback(async () => {
    if (!vendorNdaEnabled || !vendor.id) return;
    try {
      const data = await getVendorNdaHistory(vendor.id);
      setHistory(data);
    } catch {
      /* ignore */
    }
  }, [vendor.id, vendorNdaEnabled]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    setEmail(vendor.emailAddress || "");
  }, [vendor.emailAddress]);

  if (!vendorNdaEnabled) return null;

  const grandfathered = vendorNdaGrandfathered(vendor);
  const status = vendorNdaStatus(vendor);
  const badge = vendorNdaBadgeLabel(vendor);
  const canSend = !grandfathered && ["draft", "rejected", "expired"].includes(status);
  const canResend = !grandfathered && status === "nda_sent";
  const pending = history?.pendingSubmission;

  const handleSend = async (resend: boolean) => {
    setLoading(true);
    try {
      if (resend) await resendVendorNda(vendor.id, { sentToEmail: email, personalMessage: message });
      else await sendVendorNda(vendor.id, { sentToEmail: email, personalMessage: message });
      toast.success(resend ? "Form resent" : "Supplier Assessment Form sent");
      await onVendorRefresh();
      await loadHistory();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to send form");
    } finally {
      setLoading(false);
    }
  };

  const handleAccept = async () => {
    if (!pending?.id) return;
    setLoading(true);
    try {
      await acceptVendorNdaSubmission(vendor.id, String(pending.id));
      toast.success("Supplier Assessment Form approved");
      await onVendorRefresh();
      await loadHistory();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Accept failed");
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async () => {
    if (!pending?.id || !rejectReason.trim()) {
      toast.error("Rejection reason is required");
      return;
    }
    setLoading(true);
    try {
      await rejectVendorNdaSubmission(vendor.id, String(pending.id), rejectReason.trim());
      toast.success("Supplier Assessment Form rejected");
      setRejectReason("");
      await onVendorRefresh();
      await loadHistory();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Reject failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="q-quotation-card mt-4">
      <div className="q-quotation-card__body p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="q-card-title">Supplier Assessment Form</h2>
          {badge ? (
            <span className="text-xs font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-700">{badge}</span>
          ) : null}
        </div>

        {grandfathered ? (
          <p className="text-sm text-gray-600">Existing vendor — Supplier Assessment Form not required for purchase orders.</p>
        ) : (
          <>
            {(canSend || canResend) && (
              <div className="space-y-2 border rounded-lg p-3 bg-gray-50">
                <label className="block text-xs font-semibold text-gray-700">Send to email</label>
                <input
                  className="w-full border rounded px-3 py-2 text-sm"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <label className="block text-xs font-semibold text-gray-700">Personal message (optional)</label>
                <textarea
                  className="w-full border rounded px-3 py-2 text-sm min-h-[60px]"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
                {canSend && (
                  <button
                    type="button"
                    disabled={loading}
                    className="px-4 py-2 rounded bg-[#A00000] text-white text-sm font-semibold"
                    onClick={() => void handleSend(false)}
                  >
                    Send Supplier Assessment Form
                  </button>
                )}
                {canResend && (
                  <button
                    type="button"
                    disabled={loading}
                    className="ml-2 px-4 py-2 rounded border text-sm font-semibold"
                    onClick={() => void handleSend(true)}
                  >
                    Resend
                  </button>
                )}
              </div>
            )}

            {status === "nda_submitted" && pending && (
              <div className="border rounded-lg p-3 space-y-3 bg-white">
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold text-sm">Review submission</h3>
                    <Link
                      to={`/vendors/edit/${vendor.id}/nda-review`}
                      className="text-sm font-semibold text-[#A00000] hover:underline"
                    >
                      Open full review
                    </Link>
                  </div>
                  <VendorNdaSubmissionAnswers
                    answers={pending.answersJson}
                    vendorId={vendor.id}
                    submissionId={pending.id}
                    compact
                  />
                  <p className="text-xs text-slate-500">
                    Accept or reject on the full review page, or use the actions below.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={loading}
                      className="px-4 py-2 rounded bg-green-700 text-white text-sm font-semibold"
                      onClick={() => void handleAccept()}
                    >
                      Accept
                    </button>
                    <input
                      type="text"
                      placeholder="Rejection reason"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      className="flex-1 min-w-[200px] border rounded px-2 py-1 text-sm"
                    />
                    <button
                      type="button"
                      disabled={loading}
                      className="px-4 py-2 rounded bg-red-700 text-white text-sm font-semibold"
                      onClick={() => void handleReject()}
                    >
                      Reject
                    </button>
                  </div>
                </>
              </div>
            )}

            {vendorNdaStatus(vendor) === "approved" && vendor.id && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    className="text-sm text-[#A00000] font-semibold underline"
                    onClick={async () => {
                      try {
                        const res = await api.get(`/api/vendors/${vendor.id}/nda/signed-pdf`, {
                          responseType: "blob",
                        });
                        const url = URL.createObjectURL(res.data);
                        window.open(url, "_blank", "noopener,noreferrer");
                      } catch {
                        toast.error("Could not open signed PDF");
                      }
                    }}
                  >
                    View signed PDF
                  </button>
                  {history?.history?.submissions?.[0]?.id && (
                    <button
                      type="button"
                      className="text-sm text-slate-700 font-semibold underline"
                      onClick={async () => {
                        try {
                          await downloadVendorNdaSubmissionPdf(
                            vendor.id!,
                            String(history.history.submissions[0].id),
                            "nda"
                          );
                        } catch {
                          toast.error("Could not download NDA PDF");
                        }
                      }}
                    >
                      Download NDA PDF
                    </button>
                  )}
                </div>
                {(() => {
                  const ans = history?.history?.submissions?.[0]?.answersJson || {};
                  const files = VENDOR_NDA_ATTACHMENT_KEYS.flatMap((k) =>
                    Array.isArray(ans[k]) ? ans[k] : []
                  ) as Array<{ id?: string; originalName?: string; storageKey?: string }>;
                  if (!files.length) return null;
                  return (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                        Uploaded Attachments ({files.length})
                      </p>
                      <ul className="space-y-1">
                        {files.map((f, idx) => (
                          <li key={f.id || f.storageKey || idx}>
                            {f.storageKey ? (
                              <button
                                type="button"
                                className="text-xs text-[#A00000] font-medium hover:underline text-left"
                                onClick={async () => {
                                  try {
                                    const res = await api.get(
                                      `/api/vendors/${vendor.id}/nda/attachments`,
                                      { params: { key: f.storageKey }, responseType: "blob" }
                                    );
                                    const url = URL.createObjectURL(res.data);
                                    window.open(url, "_blank", "noopener,noreferrer");
                                  } catch {
                                    toast.error("Could not open attachment");
                                  }
                                }}
                              >
                                {f.originalName || f.storageKey}
                              </button>
                            ) : (
                              <span className="text-xs">{f.originalName || "file"}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}
              </div>
            )}
          </>
        )}

        {history?.history?.requests?.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold mb-2">Request history</h3>
            <ul className="text-xs space-y-2 max-h-48 overflow-y-auto">
              {history.history.requests.map((r: any) => (
                <li key={r.id} className="border-b pb-1">
                  <div>
                    {new Date(r.sentAt).toLocaleString("en-GB")} → {r.sentToEmail} ({r.deliveryStatus})
                  </div>
                  <div className="text-gray-500">
                    Expires {new Date(r.expiresAt).toLocaleDateString("en-GB")}
                    {r.sentByName ? ` · ${r.sentByName}` : ""}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};