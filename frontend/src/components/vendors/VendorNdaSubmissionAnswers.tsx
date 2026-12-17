import React from "react";
import toast from "react-hot-toast";
import {
  formatVendorNdaAnswerValue,
  VENDOR_NDA_ANSWER_FIELDS,
  VENDOR_NDA_ATTACHMENT_KEYS,
} from "../../lib/vendorNdaFormSchema";
import { VendorNdaSignaturePreview } from "./VendorNdaSignaturePreview";
import { api } from "../../lib/api";

type Props = {
  answers: Record<string, unknown> | null | undefined;
  vendorId?: number;
  submissionId?: string | number | null;
  compact?: boolean;
};

const SECTION_BLOCKS: Array<{ title: string; fieldIds: string[]; attachmentKey?: string }> = [
  {
    title: "Company",
    fieldIds: ["companyName", "companyAddress", "companyEmail", "companyTelephone", "companyWebsite"],
    attachmentKey: "attachments_company",
  },
  {
    title: "Contacts",
    fieldIds: [
      "salesContactName",
      "salesContactTelephone",
      "salesContactEmail",
      "accountsContactName",
      "accountsContactTelephone",
      "accountsContactEmail",
      "qualityContactName",
      "qualityContactTelephone",
      "qualityContactEmail",
    ],
    attachmentKey: "attachments_contacts",
  },
  {
    title: "Section 1 – Quality",
    fieldIds: [
      "q1_1_isoRegistered",
      "q1_1_certificateNo",
      "q1_1_registrationBody",
      "q1_2_qualityPolicy",
      "q1_3_traceability",
      "q1_4_supplierAssessment",
      "q1_5_stockControl",
      "q1_6_onsiteAudit",
    ],
    attachmentKey: "attachments_quality",
  },
  {
    title: "Section 2 – Health & Safety",
    fieldIds: ["hs2_1_policy", "hs2_2_riddor", "hs2_3_staffCount"],
    attachmentKey: "attachments_health_safety",
  },
  {
    title: "Section 3 – Insurance",
    fieldIds: [
      "insEmployersInsurer",
      "insEmployersRenewal",
      "insEmployersLimit",
      "insPublicInsurer",
      "insPublicRenewal",
      "insPublicLimit",
      "insProductInsurer",
      "insProductRenewal",
      "insProductLimit",
    ],
    attachmentKey: "attachments_insurance",
  },
  {
    title: "Section 4 – Declaration",
    fieldIds: ["declarationName", "declarationJobTitle", "declarationDate"],
    attachmentKey: "attachments_declaration",
  },
  {
    title: "Non-Disclosure Agreement",
    fieldIds: [
      "legalCompanyName",
      "companyNumber",
      "registeredOffice",
      "authorisedSignatoryName",
      "signatoryJobTitle",
      "signatoryEmail",
      "readAndAgree",
      "signature",
      "dateSigned",
    ],
  },
];

function fieldById(id: string) {
  return VENDOR_NDA_ANSWER_FIELDS.find((f) => f.id === id);
}

export const VendorNdaSubmissionAnswers: React.FC<Props> = ({
  answers,
  vendorId,
  submissionId,
  compact,
}) => {
  const data = answers || {};

  const openAttachment = async (storageKey: string) => {
    if (!vendorId) return;
    try {
      const res = await api.get(`/api/vendors/${vendorId}/nda/attachments`, {
        params: { key: storageKey },
        responseType: "blob",
      });
      const url = URL.createObjectURL(res.data);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Could not open attachment");
    }
  };

  if (compact) {
    const compactIds = [
      "companyName",
      "authorisedSignatoryName",
      "signatoryEmail",
      "dateSigned",
      ...(submissionId != null && submissionId !== "" ? (["signature"] as const) : []),
    ];
    const fields = VENDOR_NDA_ANSWER_FIELDS.filter((f) => compactIds.includes(f.id));
    const compactAttachments = VENDOR_NDA_ATTACHMENT_KEYS.flatMap((k) =>
      Array.isArray(data[k])
        ? (data[k] as Array<{ id?: string; originalName?: string; storageKey?: string }>)
        : []
    );
    return (
      <div className="space-y-3">
        <dl className="grid gap-3 sm:grid-cols-2">
          {fields.map((field) => {
            const showSignatureImage =
              field.type === "signature" &&
              vendorId != null &&
              submissionId != null &&
              submissionId !== "";
            return (
              <div
                key={field.id}
                className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5 sm:col-span-2"
              >
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {field.label}
                </dt>
                <dd className="mt-1 text-sm text-slate-900 whitespace-pre-wrap break-words">
                  {showSignatureImage ? (
                    <VendorNdaSignaturePreview vendorId={vendorId} submissionId={submissionId} />
                  ) : (
                    formatVendorNdaAnswerValue(field, data[field.id])
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
        {compactAttachments.length > 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
              Uploaded Attachments ({compactAttachments.length})
            </p>
            <ul className="space-y-1">
              {compactAttachments.map((f, idx) => (
                <li key={f.id || f.storageKey || idx}>
                  {f.storageKey && vendorId ? (
                    <button
                      type="button"
                      className="text-sm text-[#A00000] font-medium hover:underline text-left"
                      onClick={() => void openAttachment(f.storageKey!)}
                    >
                      {f.originalName || f.storageKey}
                    </button>
                  ) : (
                    <span className="text-sm">{f.originalName || "file"}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {SECTION_BLOCKS.map((block) => {
        const fields = block.fieldIds.map(fieldById).filter(Boolean) as typeof VENDOR_NDA_ANSWER_FIELDS;
        const hasAny = fields.some((f) => data[f.id] !== undefined && data[f.id] !== "");
        const attachments = block.attachmentKey && Array.isArray(data[block.attachmentKey])
          ? (data[block.attachmentKey] as Array<{ id?: string; originalName?: string; storageKey?: string }>)
          : [];
        if (!hasAny && !attachments.length) return null;
        return (
          <section key={block.title} className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-1">
              {block.title}
            </h3>
            <dl className="grid gap-3 sm:grid-cols-2">
              {fields.map((field) => {
                const isWide =
                  field.type === "textarea" ||
                  field.type === "checkbox" ||
                  field.type === "signature" ||
                  field.type === "yes_no";
                const showSignatureImage =
                  field.type === "signature" &&
                  vendorId != null &&
                  submissionId != null &&
                  submissionId !== "";
                return (
                  <div
                    key={field.id}
                    className={
                      isWide
                        ? "sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5"
                        : "rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5"
                    }
                  >
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      {field.label}
                    </dt>
                    <dd className="mt-1 text-sm text-slate-900 whitespace-pre-wrap break-words">
                      {showSignatureImage ? (
                        <VendorNdaSignaturePreview vendorId={vendorId} submissionId={submissionId} />
                      ) : (
                        formatVendorNdaAnswerValue(field, data[field.id])
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
            {attachments.length ? (
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-2">
                  Attachments
                </p>
                <ul className="space-y-1">
                  {attachments.map((f, idx) => (
                    <li key={f.id || f.storageKey || idx}>
                      {f.storageKey && vendorId ? (
                        <button
                          type="button"
                          className="text-sm text-[#A00000] font-medium hover:underline"
                          onClick={() => void openAttachment(f.storageKey!)}
                        >
                          {f.originalName || f.storageKey}
                        </button>
                      ) : (
                        <span className="text-sm">{f.originalName || "file"}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        );
      })}

      {/* Legacy / unexpected keys */}
      {VENDOR_NDA_ATTACHMENT_KEYS.every((k) => !Array.isArray(data[k])) &&
      !SECTION_BLOCKS.some((b) => b.fieldIds.some((id) => data[id] !== undefined))
        ? (
          <dl className="grid gap-3 sm:grid-cols-2">
            {VENDOR_NDA_ANSWER_FIELDS.filter((f) => data[f.id] !== undefined).map((field) => (
              <div key={field.id} className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {field.label}
                </dt>
                <dd className="mt-1 text-sm">{formatVendorNdaAnswerValue(field, data[field.id])}</dd>
              </div>
            ))}
          </dl>
        ) : null}
    </div>
  );
};
