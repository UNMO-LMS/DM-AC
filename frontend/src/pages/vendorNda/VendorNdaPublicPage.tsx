import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { PublicVendorSignature } from "../../components/vendorNda/PublicVendorSignature";
import siWordmarkLogo from "../../assets/si-wordmark-logo.png";

type FormField = {
  id: string;
  type: string;
  label?: string;
  required?: boolean;
  readOnly?: boolean;
  hint?: string;
};

type FormSection = {
  id: string;
  title: string;
  description?: string;
  fields: FormField[];
  attachmentsKey?: string | null;
};

type FormStep = {
  id: string;
  title: string;
  sections: FormSection[];
};

type FormSchema = {
  version?: number;
  title?: string;
  steps?: FormStep[];
  fields?: FormField[];
};

type AttachmentMeta = {
  id: string;
  originalName: string;
  storageKey: string;
  mimeType?: string;
  size?: number;
  sectionKey?: string;
};

type Answers = Record<string, unknown>;

function flattenStepFields(step: FormStep | undefined): FormField[] {
  if (!step) return [];
  return step.sections.flatMap((s) => s.fields || []);
}

function isEmpty(field: FormField, val: unknown): boolean {
  if (val === undefined || val === null) return true;
  if (typeof val === "string" && !val.trim()) return true;
  if (field.type === "checkbox" && val !== true && val !== "true") return true;
  if (field.type === "yes_no") {
    const s = String(val).trim().toUpperCase();
    return s !== "YES" && s !== "NO";
  }
  return false;
}

export const VendorNdaPublicPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [vendorName, setVendorName] = useState("");
  const [bodyHtml, setBodyHtml] = useState("");
  const [schema, setSchema] = useState<FormSchema | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [signature, setSignature] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [draftSaving, setDraftSaving] = useState(false);
  const [draftPending, setDraftPending] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [draftSaveError, setDraftSaveError] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [missingFields, setMissingFields] = useState<Record<string, boolean>>({});
  const draftTimer = useRef<number | null>(null);
  const answersRef = useRef<Answers>({});

  const steps = useMemo(() => {
    if (schema?.steps?.length) return schema.steps;
    if (schema?.fields?.length) {
      return [
        {
          id: "legacy",
          title: schema.title || "Form",
          sections: [{ id: "legacy", title: "Form", fields: schema.fields, attachmentsKey: null }],
        },
      ] as FormStep[];
    }
    return [] as FormStep[];
  }, [schema]);

  const currentStep = steps[stepIndex];
  const isLastStep = stepIndex >= steps.length - 1;

  const persistDraft = useCallback(
    async (payload: Answers) => {
      if (!token) return;
      setDraftPending(false);
      setDraftSaving(true);
      setDraftSaveError(null);
      try {
        const res = await fetch(`/api/public/vendor-nda/${encodeURIComponent(token)}/draft`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answers: payload }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          setDraftSavedAt(data.draftUpdatedAt || new Date().toISOString());
        } else {
          setDraftSaveError(data.message || "Could not save draft");
        }
      } catch {
        setDraftSaveError("Network error while saving draft");
      } finally {
        setDraftSaving(false);
      }
    },
    [token]
  );

  const scheduleDraft = useCallback(
    (next: Answers) => {
      answersRef.current = next;
      setDraftPending(true);
      setDraftSaveError(null);
      if (draftTimer.current) window.clearTimeout(draftTimer.current);
      draftTimer.current = window.setTimeout(() => {
        void persistDraft(answersRef.current);
      }, 800);
    },
    [persistDraft]
  );

  const setAnswer = (id: string, value: unknown) => {
    setMissingFields((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setAnswers((prev) => {
      const next = { ...prev, [id]: value };
      scheduleDraft(next);
      return next;
    });
  };

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    fetch(`/api/public/vendor-nda/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError({ code: data.code, message: data.message || "This link is not available." });
          return;
        }
        setVendorName(data.vendorName || "");
        setBodyHtml(data.bodyHtml || "");
        const formSchema = (data.formSchema || {}) as FormSchema;
        setSchema(formSchema);

        const draft = (data.draftAnswers || {}) as Answers;
        const init: Answers = { ...draft };
        const allFields =
          formSchema.steps?.flatMap((st) => st.sections.flatMap((sec) => sec.fields)) ||
          formSchema.fields ||
          [];
        for (const f of allFields) {
          if (init[f.id] !== undefined) continue;
          if (f.type === "checkbox") init[f.id] = false;
          else if (f.type === "date_auto") init[f.id] = new Date().toISOString();
          else if (f.type === "yes_no") init[f.id] = "";
          else init[f.id] = "";
        }
        // ensure attachment arrays
        for (const st of formSchema.steps || []) {
          for (const sec of st.sections || []) {
            if (sec.attachmentsKey && !Array.isArray(init[sec.attachmentsKey])) {
              init[sec.attachmentsKey] = [];
            }
          }
        }
        setAnswers(init);
        answersRef.current = init;
        if (data.draftUpdatedAt) setDraftSavedAt(String(data.draftUpdatedAt));
      })
      .catch(() => setError({ message: "Could not load this form. Please try again later." }))
      .finally(() => setLoading(false));
  }, [token]);

  const validateCurrentStep = (includeSignature = false): string | null => {
    const missing: Record<string, boolean> = {};
    const fields = flattenStepFields(currentStep).filter(
      (f) => f.type !== "signature" && f.type !== "date_auto" && f.required !== false
    );
    for (const field of fields) {
      if (isEmpty(field, answers[field.id])) {
        missing[field.id] = true;
      } else if (field.type === "email" && answers[field.id]) {
        const email = String(answers[field.id]).trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          missing[field.id] = true;
        }
      }
    }
    if (includeSignature) {
      if (!signature) missing.signature = true;
      if (!answers.readAndAgree) missing.readAndAgree = true;
    }
    setMissingFields(missing);
    const keys = Object.keys(missing);
    if (keys.length > 0) {
      const firstEl = document.querySelector(`[data-field-id="${keys[0]}"]`);
      firstEl?.scrollIntoView({ behavior: "smooth", block: "center" });
      return `Please complete all highlighted required fields (${keys.length} missing).`;
    }
    return null;
  };

  const goNext = async () => {
    const msg = validateCurrentStep(false);
    if (msg) {
      setError({ message: msg });
      return;
    }
    setError(null);
    await persistDraft(answers);
    setStepIndex((i) => Math.min(i + 1, steps.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goBack = () => {
    setError(null);
    setMissingFields({});
    setStepIndex((i) => Math.max(0, i - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const onUpload = async (sectionKey: string, fileList: FileList | null) => {
    if (!token || !fileList?.length) return;
    setUploadingKey(sectionKey);
    try {
      for (const file of Array.from(fileList)) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("sectionKey", sectionKey);
        const res = await fetch(`/api/public/vendor-nda/${encodeURIComponent(token)}/attachments`, {
          method: "POST",
          body: fd,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError({ message: data.message || "Upload failed." });
          continue;
        }
        const meta = data.file as AttachmentMeta;
        setAnswers((prev) => {
          const list = Array.isArray(prev[sectionKey]) ? [...(prev[sectionKey] as AttachmentMeta[])] : [];
          list.push(meta);
          const next = { ...prev, [sectionKey]: list };
          scheduleDraft(next);
          return next;
        });
      }
    } finally {
      setUploadingKey(null);
    }
  };

  const removeAttachment = (sectionKey: string, id: string) => {
    setAnswers((prev) => {
      const list = Array.isArray(prev[sectionKey])
        ? (prev[sectionKey] as AttachmentMeta[]).filter((f) => f.id !== id)
        : [];
      const next = { ...prev, [sectionKey]: list };
      scheduleDraft(next);
      return next;
    });
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const msg = validateCurrentStep(true);
    if (msg) {
      setError({ message: msg });
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        answers: {
          ...answers,
          dateSigned: new Date().toISOString(),
          declarationDate: answers.declarationDate || new Date().toISOString(),
          signature: "present",
        },
        signatureDataUrl: signature,
      };
      const res = await fetch(`/api/public/vendor-nda/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError({ code: data.code, message: data.message || "Submit failed." });
        return;
      }
      setSubmitted(true);
    } catch {
      setError({ message: "Submit failed. Please try again." });
    } finally {
      setSubmitting(false);
    }
  };

  const dateLabel = useMemo(
    () =>
      new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
    []
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <p className="text-gray-600">Loading…</p>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="max-w-lg w-full bg-white rounded-xl shadow p-6 text-center space-y-3">
          <h1 className="text-xl font-bold text-gray-900">Thank you</h1>
          <p className="text-gray-600">
            Your Supplier Assessment Form for <strong>{vendorName}</strong> has been submitted. The buyer
            will review it and contact you if needed.
          </p>
        </div>
      </div>
    );
  }

  if (error && !steps.length) {
    const title =
      error.code === "EXPIRED" || error.code === "USED"
        ? "Link no longer available"
        : "Unable to open form";
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="max-w-lg w-full bg-white rounded-xl shadow p-6 space-y-2">
          <h1 className="text-xl font-bold text-gray-900">{title}</h1>
          <p className="text-gray-600">{error.message}</p>
        </div>
      </div>
    );
  }

  const ReqMark = ({ req }: { req?: boolean }) =>
    req !== false ? <span className="text-[#A81010] font-bold ml-0.5">*</span> : null;

  const renderSectionAttachments = (attachmentsKey?: string | null) => {
    if (!attachmentsKey) return null;
    return (
      <div className="border-t border-gray-200 pt-3 mt-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-semibold text-gray-700">
            Section attachments (upload supporting certificates/policies)
          </label>
          <label className="inline-flex cursor-pointer items-center rounded border border-[#A81010] px-3 py-1 text-xs font-semibold text-[#A81010] hover:bg-red-50">
            {uploadingKey === attachmentsKey ? "Uploading…" : "Add files"}
            <input
              type="file"
              multiple
              className="hidden"
              disabled={uploadingKey === attachmentsKey}
              onChange={(e) => {
                void onUpload(attachmentsKey, e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        <ul className="space-y-1">
          {(Array.isArray(answers[attachmentsKey])
            ? (answers[attachmentsKey] as AttachmentMeta[])
            : []
          ).map((f) => (
            <li
              key={f.id}
              className="flex items-center justify-between gap-2 text-xs bg-gray-50 rounded px-2.5 py-1.5 border border-gray-200"
            >
              <a
                href={`/api/public/vendor-nda/${encodeURIComponent(token || "")}/attachments?key=${encodeURIComponent(f.storageKey)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-[#A81010] font-medium hover:underline"
              >
                {f.originalName}
              </a>
              <button
                type="button"
                className="text-xs text-red-700 font-semibold shrink-0"
                onClick={() => removeAttachment(attachmentsKey, f.id)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  const hl = (id: string) =>
    missingFields[id]
      ? "border-red-600 bg-red-50/80 ring-1 ring-red-500 rounded"
      : "";

  const renderYesNoRight = (fieldId: string) => (
    <div
      data-field-id={fieldId}
      className={`flex items-center gap-4 shrink-0 px-2 py-0.5 ${
        missingFields[fieldId] ? "bg-red-50 ring-1 ring-red-500 rounded" : ""
      }`}
    >
      {(["YES", "NO"] as const).map((opt) => (
        <label key={opt} className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
          <span>{opt}</span>
          <input
            type="radio"
            name={fieldId}
            className="accent-[#A81010] w-4 h-4"
            checked={String(answers[fieldId] || "").toUpperCase() === opt}
            onChange={() => setAnswer(fieldId, opt)}
          />
        </label>
      ))}
    </div>
  );

  const renderWordAssessmentStep = () => (
    <div className="space-y-5">
      {/* Word Header */}
      <div className="space-y-2">
        <div
          className="h-2.5 w-full"
          style={{
            background: "linear-gradient(135deg, #A81010 0%, #A81010 26%, transparent 26.2%), #A81010",
            borderBottom: "3px solid #A81010",
          }}
        />
        <div className="flex flex-wrap items-start justify-between gap-4 pt-1">
          <img src={siWordmarkLogo} alt="Strategic Innovations" className="h-11 w-auto" />
          <div className="text-right text-xs text-gray-800 space-y-1">
            <div>Doc. SI-PU-002 Rev. 02</div>
            <div>www.strategic-innovations.co.uk</div>
          </div>
        </div>
        <div className="bg-[#A81010] text-white font-bold text-base sm:text-lg px-3 py-1.5 w-full sm:w-2/3 tracking-wide">
          SUPPLIER ASSESSMENT FORM
        </div>
      </div>

      {/* Company Details */}
      <section className="space-y-2.5 pt-1">
        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
          <label className="text-xs font-semibold text-gray-800 sm:w-24 sm:text-right shrink-0">
            Company<ReqMark />
          </label>
          <input
            data-field-id="companyName"
            type="text"
            value={String(answers.companyName || "")}
            onChange={(e) => setAnswer("companyName", e.target.value)}
            className={`flex-1 border-b border-dashed border-gray-500 bg-gray-50/50 px-2 py-1 text-sm focus:outline-none focus:border-[#A81010] ${hl("companyName")}`}
          />
        </div>
        <div className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-3">
          <label className="text-xs font-semibold text-gray-800 sm:w-24 sm:text-right shrink-0 sm:pt-1">
            Address<ReqMark />
          </label>
          <textarea
            data-field-id="companyAddress"
            rows={2}
            value={String(answers.companyAddress || "")}
            onChange={(e) => setAnswer("companyAddress", e.target.value)}
            className={`flex-1 border-b border-dashed border-gray-500 bg-gray-50/50 px-2 py-1 text-sm focus:outline-none focus:border-[#A81010] ${hl("companyAddress")}`}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
            <label className="text-xs font-semibold text-gray-800 sm:w-24 sm:text-right shrink-0">
              Email<ReqMark />
            </label>
            <input
              data-field-id="companyEmail"
              type="email"
              value={String(answers.companyEmail || "")}
              onChange={(e) => setAnswer("companyEmail", e.target.value)}
              className={`flex-1 border-b border-dashed border-gray-500 bg-gray-50/50 px-2 py-1 text-sm focus:outline-none focus:border-[#A81010] ${hl("companyEmail")}`}
            />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
            <label className="text-xs font-semibold text-gray-800 sm:w-24 sm:text-right shrink-0">
              Telephone<ReqMark />
            </label>
            <input
              data-field-id="companyTelephone"
              type="text"
              value={String(answers.companyTelephone || "")}
              onChange={(e) => setAnswer("companyTelephone", e.target.value)}
              className={`flex-1 border-b border-dashed border-gray-500 bg-gray-50/50 px-2 py-1 text-sm focus:outline-none focus:border-[#A81010] ${hl("companyTelephone")}`}
            />
          </div>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
          <label className="text-xs font-semibold text-gray-800 sm:w-24 sm:text-right shrink-0">
            Website
          </label>
          <input
            type="text"
            value={String(answers.companyWebsite || "")}
            onChange={(e) => setAnswer("companyWebsite", e.target.value)}
            className="flex-1 border-b border-dashed border-gray-500 bg-gray-50/50 px-2 py-1 text-sm focus:outline-none focus:border-[#A81010]"
          />
        </div>
      </section>

      {/* Contacts (Sales, Accounts, Quality) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
        {[
          {
            title: "SALES CONTACT",
            prefix: "salesContact",
          },
          {
            title: "ACCOUNTS CONTACT",
            prefix: "accountsContact",
          },
          {
            title: "QUALITY CONTACT",
            prefix: "qualityContact",
          },
        ].map((grp) => (
          <div key={grp.prefix} className="space-y-2">
            <h3 className="text-xs font-bold underline text-gray-900">{grp.title}</h3>
            {(
              [
                ["Name", `${grp.prefix}Name`, "text"],
                ["Telephone", `${grp.prefix}Telephone`, "text"],
                ["Email", `${grp.prefix}Email`, "email"],
              ] as const
            ).map(([lbl, key, tp]) => (
              <div key={key} className="flex items-center gap-2">
                <label className="text-xs font-semibold text-gray-800 w-20 text-right shrink-0">
                  {lbl}<ReqMark />
                </label>
                <input
                  data-field-id={key}
                  type={tp}
                  value={String(answers[key] || "")}
                  onChange={(e) => setAnswer(key, e.target.value)}
                  className={`flex-1 border-b border-dashed border-gray-500 bg-gray-50/50 px-2 py-1 text-sm focus:outline-none focus:border-[#A81010] ${hl(key)}`}
                />
              </div>
            ))}
          </div>
        ))}
      </section>

      {/* Section 1 – Quality */}
      <section className="border-t border-gray-200 pt-4 space-y-3">
        <h2 className="text-sm font-bold text-gray-900">Section 1 – Quality</h2>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs sm:text-sm text-gray-900">
              <span className="font-semibold mr-2">1.1</span>
              Is your Company ISO 9001 / AS9120 registered?<ReqMark />
            </p>
            {renderYesNoRight("q1_1_isoRegistered")}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:pl-10">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-gray-800 w-28 text-right shrink-0">
                Certificate No:
              </label>
              <input
                type="text"
                value={String(answers.q1_1_certificateNo || "")}
                onChange={(e) => setAnswer("q1_1_certificateNo", e.target.value)}
                className="flex-1 border-b border-dashed border-gray-500 bg-gray-50/50 px-2 py-1 text-sm focus:outline-none focus:border-[#A81010]"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-gray-800 w-28 text-right shrink-0">
                Registration Body:
              </label>
              <input
                type="text"
                value={String(answers.q1_1_registrationBody || "")}
                onChange={(e) => setAnswer("q1_1_registrationBody", e.target.value)}
                className="flex-1 border-b border-dashed border-gray-500 bg-gray-50/50 px-2 py-1 text-sm focus:outline-none focus:border-[#A81010]"
              />
            </div>
          </div>
          <p className="text-xs font-bold text-[#A81010] sm:pl-6">
            If you have answered &lsquo;YES&rsquo;, please provide a copy of your certificate &amp; Quality Policy and move on to Section 2; If &lsquo;NO&rsquo;:
          </p>
        </div>

        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs sm:text-sm text-gray-900">
              <span className="font-semibold mr-2">1.2</span>
              Do you have a written Quality Policy?<ReqMark />
            </p>
            {renderYesNoRight("q1_2_qualityPolicy")}
          </div>
          <p className="text-xs font-bold text-[#A81010] sm:pl-6">
            If you have answered &lsquo;YES&rsquo;, please provide a copy of this document
          </p>
        </div>

        {(
          [
            ["1.3", "q1_3_traceability", "Do you maintain up-to-date technical and traceability data for your products/services?"],
            ["1.4", "q1_4_supplierAssessment", "Do you operate your own supplier assessment system?"],
            ["1.5", "q1_5_stockControl", "Do you operate a system of stock control & rotation?"],
            ["1.6", "q1_6_onsiteAudit", "Would you permit an onsite audit of your Quality system, if requested?"],
          ] as const
        ).map(([num, id, text]) => (
          <div key={id} className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs sm:text-sm text-gray-900 flex-1">
              <span className="font-semibold mr-2">{num}</span>
              {text}<ReqMark />
            </p>
            {renderYesNoRight(id)}
          </div>
        ))}

        {renderSectionAttachments("attachments_quality")}
      </section>

      {/* Section 2 – Health & Safety */}
      <section className="border-t border-gray-200 pt-4 space-y-3">
        <h2 className="text-sm font-bold text-gray-900">Section 2 – Health &amp; Safety</h2>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs sm:text-sm text-gray-900">
              <span className="font-semibold mr-2">2.1</span>
              Do you have a written Health &amp; Safety Policy?<ReqMark />
            </p>
            {renderYesNoRight("hs2_1_policy")}
          </div>
          <p className="text-xs font-bold text-[#A81010] sm:pl-6">
            If you have answered &lsquo;YES&rsquo;, please provide a copy of this document
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs sm:text-sm text-gray-900 flex-1">
            <span className="font-semibold mr-2">2.2</span>
            How many RIDDOR reportable incidents has your Company had in the last three years?<ReqMark />
          </p>
          <input
            data-field-id="hs2_2_riddor"
            type="number"
            value={String(answers.hs2_2_riddor || "")}
            onChange={(e) => setAnswer("hs2_2_riddor", e.target.value)}
            className={`w-28 border-b border-dashed border-gray-500 bg-gray-50/50 px-2 py-1 text-sm text-center focus:outline-none focus:border-[#A81010] ${hl("hs2_2_riddor")}`}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs sm:text-sm text-gray-900 flex-1">
            <span className="font-semibold mr-2">2.3</span>
            How many staff does your Company directly employ?<ReqMark />
          </p>
          <input
            data-field-id="hs2_3_staffCount"
            type="number"
            value={String(answers.hs2_3_staffCount || "")}
            onChange={(e) => setAnswer("hs2_3_staffCount", e.target.value)}
            className={`w-28 border-b border-dashed border-gray-500 bg-gray-50/50 px-2 py-1 text-sm text-center focus:outline-none focus:border-[#A81010] ${hl("hs2_3_staffCount")}`}
          />
        </div>

        {renderSectionAttachments("attachments_health_safety")}
      </section>

      {/* Section 3 – Insurance */}
      <section className="border-t border-gray-200 pt-4 space-y-2">
        <h2 className="text-sm font-bold text-gray-900">Section 3 – Insurance</h2>
        <p className="text-xs font-bold text-[#A81010]">
          Please provide details of cover for the following insurance types, INCLUDING COPIES OF CERTIFICATES.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-gray-800 text-xs sm:text-sm">
            <thead>
              <tr className="bg-gray-50">
                <th className="border border-gray-800 px-2.5 py-1.5 text-center font-bold">Type</th>
                <th className="border border-gray-800 px-2.5 py-1.5 text-center font-bold">
                  Insurer<ReqMark />
                </th>
                <th className="border border-gray-800 px-2.5 py-1.5 text-center font-bold">
                  Renewal Date<ReqMark />
                </th>
                <th className="border border-gray-800 px-2.5 py-1.5 text-center font-bold">
                  Limit of Indemnity<ReqMark />
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                {
                  type: "Employers Liability",
                  ins: "insEmployersInsurer",
                  ren: "insEmployersRenewal",
                  lim: "insEmployersLimit",
                },
                {
                  type: "Public Liability",
                  ins: "insPublicInsurer",
                  ren: "insPublicRenewal",
                  lim: "insPublicLimit",
                },
                {
                  type: "Product Liability",
                  ins: "insProductInsurer",
                  ren: "insProductRenewal",
                  lim: "insProductLimit",
                },
              ].map((row) => (
                <tr key={row.type}>
                  <td className="border border-gray-800 px-2.5 py-1.5 font-medium whitespace-nowrap">
                    {row.type}
                  </td>
                  <td className={`border border-gray-800 p-1 ${missingFields[row.ins] ? "bg-red-50 ring-1 ring-inset ring-red-500" : ""}`}>
                    <input
                      data-field-id={row.ins}
                      type="text"
                      value={String(answers[row.ins] || "")}
                      onChange={(e) => setAnswer(row.ins, e.target.value)}
                      className="w-full px-1.5 py-1 text-sm focus:outline-none bg-transparent"
                    />
                  </td>
                  <td className={`border border-gray-800 p-1 ${missingFields[row.ren] ? "bg-red-50 ring-1 ring-inset ring-red-500" : ""}`}>
                    <input
                      data-field-id={row.ren}
                      type="date"
                      value={String(answers[row.ren] || "")}
                      onChange={(e) => setAnswer(row.ren, e.target.value)}
                      className="w-full px-1.5 py-1 text-sm focus:outline-none bg-transparent"
                    />
                  </td>
                  <td className={`border border-gray-800 p-1 ${missingFields[row.lim] ? "bg-red-50 ring-1 ring-inset ring-red-500" : ""}`}>
                    <input
                      data-field-id={row.lim}
                      type="text"
                      placeholder="e.g. £5,000,000"
                      value={String(answers[row.lim] || "")}
                      onChange={(e) => setAnswer(row.lim, e.target.value)}
                      className="w-full px-1.5 py-1 text-sm focus:outline-none bg-transparent"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {renderSectionAttachments("attachments_insurance")}
      </section>

      {/* Section 4 – Declaration */}
      <section className="border-t border-gray-200 pt-4 space-y-2.5">
        <h2 className="text-sm font-bold text-gray-900">Section 4 – Declaration</h2>
        <p className="text-xs sm:text-sm text-gray-800">
          On behalf of the company named in this document, I certify that the details provided are correct and accurate.
        </p>
        <div className="space-y-2 max-w-lg">
          <div className="flex items-center gap-3">
            <label className="text-xs font-semibold text-gray-800 w-24 text-right shrink-0">
              Name:<ReqMark />
            </label>
            <input
              data-field-id="declarationName"
              type="text"
              value={String(answers.declarationName || "")}
              onChange={(e) => setAnswer("declarationName", e.target.value)}
              className={`flex-1 border-b border-dashed border-gray-500 bg-gray-50/50 px-2 py-1 text-sm focus:outline-none focus:border-[#A81010] ${hl("declarationName")}`}
            />
          </div>
          <div className="flex items-center gap-3">
            <label className="text-xs font-semibold text-gray-800 w-24 text-right shrink-0">
              Job Title:<ReqMark />
            </label>
            <input
              data-field-id="declarationJobTitle"
              type="text"
              value={String(answers.declarationJobTitle || "")}
              onChange={(e) => setAnswer("declarationJobTitle", e.target.value)}
              className={`flex-1 border-b border-dashed border-gray-500 bg-gray-50/50 px-2 py-1 text-sm focus:outline-none focus:border-[#A81010] ${hl("declarationJobTitle")}`}
            />
          </div>
          <div className="flex items-center gap-3">
            <label className="text-xs font-semibold text-gray-800 w-24 text-right shrink-0">
              Date:
            </label>
            <input
              readOnly
              value={dateLabel}
              className="flex-1 border-b border-dashed border-gray-400 bg-gray-100 px-2 py-1 text-sm text-gray-700"
            />
          </div>
        </div>
      </section>

      {/* Word Footer */}
      <div className="pt-2 space-y-1.5">
        <div className="flex justify-between text-[11px] text-gray-600">
          <span>Revision No. 01 &nbsp;&nbsp;&nbsp; Rev Date: 22/04/26</span>
          <span>Step 1 of 2</span>
        </div>
        <div className="h-2 bg-[#A81010] w-full" />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-100 py-6 px-4">
      <div className="sticky top-2 z-30 max-w-4xl mx-auto mb-3 flex justify-end pointer-events-none">
        <div
          className={`pointer-events-auto inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-md border backdrop-blur ${
            draftSaveError
              ? "bg-red-50/95 text-red-700 border-red-200"
              : draftSaving || draftPending
                ? "bg-amber-50/95 text-amber-800 border-amber-200"
                : draftSavedAt
                  ? "bg-green-50/95 text-green-800 border-green-200"
                  : "bg-white/95 text-gray-600 border-gray-200"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              draftSaveError
                ? "bg-red-600"
                : draftSaving || draftPending
                  ? "bg-amber-500 animate-pulse"
                  : draftSavedAt
                    ? "bg-green-600"
                    : "bg-gray-400"
            }`}
          />
          {draftSaveError
            ? draftSaveError
            : draftSaving
              ? "Saving draft…"
              : draftPending
                ? "Saving changes…"
                : draftSavedAt
                  ? `Saved • ${new Date(draftSavedAt).toLocaleTimeString("en-GB", {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}`
                  : "Auto-save enabled"}
        </div>
      </div>

      <div className="max-w-4xl mx-auto bg-white rounded-xl shadow p-5 sm:p-8 space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#A81010]">
              Step {stepIndex + 1} of {Math.max(steps.length, 1)} &bull; {vendorName}
            </p>
            <p className="text-xs text-gray-400 mt-0.5">
              {draftSaving
                ? "Saving draft…"
                : draftSavedAt
                  ? `Draft saved ${new Date(draftSavedAt).toLocaleString("en-GB")}`
                  : "Progress is saved automatically"}
            </p>
          </div>
          <p className="text-xs text-gray-500">
            Fields marked <span className="text-[#A81010] font-bold">*</span> are required
          </p>
        </header>

        <form
          onSubmit={isLastStep ? onSubmit : (e) => e.preventDefault()}
          className="space-y-6"
        >
          {currentStep?.id === "assessment" ? (
            renderWordAssessmentStep()
          ) : (
            <>
              {currentStep?.id === "nda" || currentStep?.id === "legacy" ? (
                <div className="border rounded-lg p-5 bg-white space-y-4">
                  <div className="border-b pb-3">
                    <img src={siWordmarkLogo} alt="Strategic Innovations" className="h-8 w-auto" />
                    <p className="text-[11px] text-[#A81010] mt-1">
                      Form-Pur-001-02 Non-Disclosure (Confidentiality) Agreements
                    </p>
                  </div>
                  <div className="text-center space-y-1 text-sm">
                    <p className="font-bold underline">NON-DISCLOSURE AGREEMENT</p>
                    <p className="font-bold underline">BETWEEN</p>
                    <p className="font-bold underline">
                      {String(answers.legalCompanyName || vendorName || "Supplier")}
                    </p>
                    <p>and</p>
                    <p className="font-bold underline">Strategic Innovations Ltd</p>
                  </div>
                  <div className="text-xs sm:text-sm space-y-1 bg-gray-50 p-3 rounded border">
                    <p>
                      <strong><u>THIS AGREEMENT</u></strong> is made the {dateLabel}
                    </p>
                    <p>
                      <strong><u>BETWEEN</u></strong>
                    </p>
                    <p>
                      (1) <strong><u>{String(answers.legalCompanyName || vendorName || "Supplier")}</u></strong> a company incorporated in the United Kingdom under company number{" "}
                      <strong>{String(answers.companyNumber || "________")}</strong> and whose registered office is at{" "}
                      <strong>{String(answers.registeredOffice || "____________________")}</strong>; and
                    </p>
                    <p>
                      (2) <strong><u>Strategic Innovations Dundee Ltd</u></strong> a company incorporated in Scotland under company number <strong>SC862761</strong> and whose registered office is at: <strong>63 Myrekirk Road, Gourdie Industrial Estate, Dundee, Scotland, DD2 4WB</strong>
                    </p>
                  </div>
                  <section
                    className="prose prose-sm max-w-none max-h-96 overflow-y-auto pr-2"
                    dangerouslySetInnerHTML={{ __html: bodyHtml }}
                  />
                </div>
              ) : null}

              {(currentStep?.sections || []).map((section) => (
                <section key={section.id} className="border rounded-xl p-4 space-y-4 bg-white">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900">{section.title}</h2>
                    {section.description ? (
                      <p className="text-sm text-gray-500 mt-1">{section.description}</p>
                    ) : null}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {section.fields.map((field) => {
                      if (field.type === "signature") {
                        return (
                          <div
                            key={field.id}
                            data-field-id="signature"
                            className={`sm:col-span-2 p-2 ${
                              missingFields.signature ? "bg-red-50 ring-1 ring-red-500 rounded-lg" : ""
                            }`}
                          >
                            <label className="block text-sm font-semibold mb-1">
                              {field.label || "Signature"}
                              <ReqMark req={field.required} />
                            </label>
                            <PublicVendorSignature
                              value={signature}
                              onChange={(val) => {
                                setSignature(val);
                                if (val) {
                                  setMissingFields((prev) => {
                                    if (!prev.signature) return prev;
                                    const next = { ...prev };
                                    delete next.signature;
                                    return next;
                                  });
                                }
                              }}
                            />
                          </div>
                        );
                      }
                      if (field.type === "date_auto" || field.readOnly) {
                        return (
                          <div key={field.id}>
                            <label className="block text-sm font-semibold mb-1">{field.label}</label>
                            <input
                              readOnly
                              value={dateLabel}
                              className="w-full border rounded px-3 py-2 bg-gray-100"
                            />
                          </div>
                        );
                      }
                      if (field.type === "checkbox") {
                        return (
                          <label
                            key={field.id}
                            data-field-id={field.id}
                            className={`sm:col-span-2 flex gap-2 items-start text-sm p-2 ${
                              missingFields[field.id] ? "bg-red-50 ring-1 ring-red-500 rounded" : ""
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(answers[field.id])}
                              onChange={(e) => setAnswer(field.id, e.target.checked)}
                            />
                            <span>
                              {field.label}
                              <ReqMark req={field.required} />
                            </span>
                          </label>
                        );
                      }
                      if (field.type === "textarea") {
                        return (
                          <div key={field.id} className="sm:col-span-2">
                            <label className="block text-sm font-semibold mb-1">
                              {field.label}
                              <ReqMark req={field.required} />
                            </label>
                            <textarea
                              data-field-id={field.id}
                              value={String(answers[field.id] || "")}
                              onChange={(e) => setAnswer(field.id, e.target.value)}
                              className={`w-full border rounded px-3 py-2 min-h-[80px] ${hl(field.id)}`}
                            />
                          </div>
                        );
                      }
                      return (
                        <div key={field.id}>
                          <label className="block text-sm font-semibold mb-1">
                            {field.label}
                            <ReqMark req={field.required} />
                          </label>
                          <input
                            data-field-id={field.id}
                            type={
                              field.type === "email"
                                ? "email"
                                : field.type === "number"
                                  ? "number"
                                  : field.type === "date"
                                    ? "date"
                                    : "text"
                            }
                            value={String(answers[field.id] || "")}
                            onChange={(e) => setAnswer(field.id, e.target.value)}
                            className={`w-full border rounded px-3 py-2 ${hl(field.id)}`}
                          />
                        </div>
                      );
                    })}
                  </div>
                  {renderSectionAttachments(section.attachmentsKey)}
                </section>
              ))}
            </>
          )}

          {error ? <p className="text-sm font-medium text-red-600">{error.message}</p> : null}

          <div className="flex flex-wrap gap-3 justify-between pt-2">
            <button
              type="button"
              onClick={goBack}
              disabled={stepIndex === 0 || submitting}
              className="px-5 py-2.5 rounded-lg border border-gray-300 text-gray-700 font-semibold disabled:opacity-40"
            >
              Back
            </button>
            {!isLastStep ? (
              <button
                type="button"
                onClick={() => void goNext()}
                className="px-6 py-2.5 rounded-lg bg-[#A81010] text-white font-semibold"
              >
                Next
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-lg bg-[#A81010] text-white font-semibold disabled:opacity-60"
              >
                {submitting ? "Submitting…" : "Submit"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
