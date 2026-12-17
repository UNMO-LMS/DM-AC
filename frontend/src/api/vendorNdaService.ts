import { api } from "../lib/api";

export async function fetchVendorNdaEnabled(): Promise<boolean> {
  const res = await api.get("/api/config/vendor-nda");
  return Boolean(res.data?.enabled);
}

export async function sendVendorNda(
  vendorId: number,
  body: { sentToEmail: string; personalMessage?: string }
) {
  const res = await api.post(`/api/vendors/${vendorId}/nda/send`, {
    sent_to_email: body.sentToEmail,
    personal_message: body.personalMessage,
  });
  return res.data;
}

export async function resendVendorNda(
  vendorId: number,
  body: { sentToEmail: string; personalMessage?: string }
) {
  const res = await api.post(`/api/vendors/${vendorId}/nda/resend`, {
    sent_to_email: body.sentToEmail,
    personal_message: body.personalMessage,
  });
  return res.data;
}

export async function getVendorNdaHistory(vendorId: number) {
  const res = await api.get(`/api/vendors/${vendorId}/nda/history`);
  return res.data;
}

export type InternalAssessmentPayload = {
  docsReviewed?: {
    isoCert?: boolean;
    qualityPolicy?: boolean;
    hsPolicy?: boolean;
    employersLiability?: boolean;
    publicLiability?: boolean;
    productLiability?: boolean;
  };
  productServiceReviewed?: "YES" | "NO" | "";
  recordOfReviewRef?: string;
  decisionStatus?: "Approved" | "Pending" | "Rejected" | "";
  furtherActionsRequired?: string;
  approvedBy?: string;
  approvedDate?: string;
};

export async function acceptVendorNdaSubmission(
  vendorId: number,
  submissionId: string,
  internalAssessment?: InternalAssessmentPayload
) {
  const res = await api.post(`/api/vendors/${vendorId}/nda/submissions/${submissionId}/accept`, {
    internalAssessment,
  });
  return res.data;
}

export async function downloadVendorNdaSubmissionPdf(
  vendorId: number,
  submissionId: string,
  doc: "combined" | "assessment" | "nda" = "combined"
) {
  const res = await api.get(
    `/api/vendors/${vendorId}/nda/submissions/${submissionId}/pdf?doc=${doc}`,
    { responseType: "blob" }
  );
  const url = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = url;
  a.download =
    doc === "nda"
      ? `vendor-${vendorId}-nda.pdf`
      : doc === "assessment"
        ? `vendor-${vendorId}-supplier-assessment.pdf`
        : `vendor-${vendorId}-supplier-assessment-and-nda.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function rejectVendorNdaSubmission(
  vendorId: number,
  submissionId: string,
  reason: string
) {
  const res = await api.post(`/api/vendors/${vendorId}/nda/submissions/${submissionId}/reject`, {
    reason,
  });
  return res.data;
}