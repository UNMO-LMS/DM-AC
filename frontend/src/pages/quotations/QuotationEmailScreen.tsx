import React, { useMemo, useRef, useState } from "react";
import { ChevronDown, Paperclip, Upload, X } from "lucide-react";
import toast from "react-hot-toast";
import { quotationService } from "../../api/quotationService";
import { type QuotationDocumentData } from "./QuotationDocument";
import type { QuotationFile } from "./QuotationDocuments";
import { TRANSACTION_ATTACHMENT_ACCEPT } from "../../lib/transactionAttachmentTypes";
import type { QuotationLineItem } from "../../types/quotation.types";
import { CommentInput } from "../../components/ui/CommentPanel/CommentInput";
import { api } from "../../lib/api";
import { QuotationWorkflowScreenShell } from "../../components/quotations/QuotationWorkflowScreenShell";

export type QuotationEmailScreenProps = {
  quotationId: number;
  data: QuotationDocumentData;
  files?: QuotationFile[];
  lineItems?: QuotationLineItem[];
  onBack: () => void;
  onSent?: () => void;
};

const fileLabel = (f: { name?: string; path: string }) =>
  f.name || f.path.split("/").pop() || f.path;

function htmlToMarkers(html: string): string {
  if (typeof document === "undefined") return "";
  const wrap = document.createElement("div");
  wrap.innerHTML = html || "";

  const walk = (node: Node): string => {
    if (node.nodeType === 3) return node.textContent || "";
    if (node.nodeType !== 1) return "";
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    let inner = "";
    el.childNodes.forEach((c) => {
      inner += walk(c);
    });

    if (tag === "br") return "\n";
    if (tag === "div" || tag === "p") return inner + "\n";
    if (tag === "strong" || tag === "b") return `**${inner}**`;
    if (tag === "em" || tag === "i") return `*${inner}*`;
    if (tag === "u") return `__${inner}__`;
    return inner;
  };

  let out = "";
  wrap.childNodes.forEach((c) => {
    out += walk(c);
  });
  out = out.replace(/\n{3,}/g, "\n\n").trim();
  return out;
}

export const QuotationEmailScreen: React.FC<QuotationEmailScreenProps> = ({
  quotationId,
  data,
  files = [],
  lineItems = [],
  onBack,
  onSent,
}) => {
  const uploadRef = useRef<HTMLInputElement>(null);
  const [to, setTo] = useState(data.customerEmail || "");
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [cc, setCc] = useState("");
  const [bcc, setBcc] = useState("");
  const [subject, setSubject] = useState(`Quotation ${data.quotationNumber}`);
  const initialMessage = `Dear ${data.customerName || "Customer"},\n\nPlease find attached our quotation ${data.quotationNumber}.\n\nKind regards,\n${data.salesPerson || "Sales Team"}`;
  const [messageHtml, setMessageHtml] = useState(() =>
    (initialMessage || "")
      .split(/\r?\n/)
      .map((l) => l || "")
      .map((l) => `<div>${l.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>`)
      .join("")
  );
  const [attachPdf, setAttachPdf] = useState(true);
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [extraFiles, setExtraFiles] = useState<QuotationFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);

  const itemDocs = useMemo(
    () =>
      lineItems
        .filter((i) => i.subcontract_document)
        .map((i) => ({
          path: i.subcontract_document as string,
          name: `${i.item_title} — supporting document`,
        })),
    [lineItems]
  );

  const optionalDocs = useMemo(() => [...files, ...itemDocs], [files, itemDocs]);

  const allSelected = useMemo(() => {
    const extras = extraFiles.map((f) => f.path);
    return Array.from(new Set([...selectedPaths, ...extras]));
  }, [selectedPaths, extraFiles]);

  const uploadExtra = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (!arr.length) return;
    setUploading(true);
    try {
      const uploaded: QuotationFile[] = [];
      for (const file of arr) {
        const form = new FormData();
        form.append("entityType", "Quotation");
        form.append("file", file);
        const res = await api.post("/api/uploads", form, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        const path = res.data?.filePath || res.data?.path;
        if (path) uploaded.push({ name: file.name, path });
      }
      setExtraFiles((prev) => [...prev, ...uploaded]);
      toast.success(uploaded.length === 1 ? "File attached." : `${uploaded.length} files attached.`);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSend = async () => {
    const msgForSend = htmlToMarkers(messageHtml);
    if (!to.trim() || !subject.trim() || !msgForSend.trim()) {
      toast.error("To, subject and message are required.");
      return;
    }
    setSending(true);
    try {
      const form = new FormData();
      form.append("to", to.trim());
      if (cc.trim()) form.append("cc", cc.trim());
      if (bcc.trim()) form.append("bcc", bcc.trim());
      form.append("subject", subject.trim());
      form.append("message", msgForSend.trim());
      form.append("includePdf", attachPdf ? "true" : "false");
      form.append("attachmentPaths", JSON.stringify(allSelected));
      await quotationService.sendEmail(quotationId, form);
      toast.success("Email sent successfully. Quotation marked as Sent.");
      onSent?.();
      onBack();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || "Failed to send email.");
    } finally {
      setSending(false);
    }
  };

  const subtitle = `Send quotation ${data.quotationNumber} directly to the customer with attached documentation`;

  return (
    <QuotationWorkflowScreenShell
      title="Email Quotation"
      subtitle={subtitle}
      onBack={onBack}
    >
      <div className="q-quotation-email-screen">
        <section className="q-quotation-email-screen__field" data-plumb-id="to-field-with-add-cc-bcc-trigger">
          <div className="q-quotation-email-screen__field-head">
            <label className="q-quotation-email-screen__label" htmlFor="q-email-to">
              To
            </label>
            {!showCcBcc ? (
              <button
                type="button"
                className="q-quotation-email-screen__cc-trigger"
                onClick={() => setShowCcBcc(true)}
              >
                Add Cc/Bcc <ChevronDown className="w-3 h-3" aria-hidden />
              </button>
            ) : null}
          </div>
          <input
            id="q-email-to"
            type="email"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="q-quotation-email-screen__input"
          />
        </section>

        {showCcBcc ? (
          <div className="q-quotation-email-screen__cc-grid">
            <section className="q-quotation-email-screen__field">
              <label className="q-quotation-email-screen__label" htmlFor="q-email-cc">
                Cc
              </label>
              <input
                id="q-email-cc"
                type="email"
                value={cc}
                onChange={(e) => setCc(e.target.value)}
                placeholder="cc@email.com"
                className="q-quotation-email-screen__input"
              />
            </section>
            <section className="q-quotation-email-screen__field">
              <label className="q-quotation-email-screen__label" htmlFor="q-email-bcc">
                Bcc
              </label>
              <input
                id="q-email-bcc"
                type="email"
                value={bcc}
                onChange={(e) => setBcc(e.target.value)}
                placeholder="bcc@email.com"
                className="q-quotation-email-screen__input"
              />
            </section>
          </div>
        ) : null}

        <section className="q-quotation-email-screen__field" data-plumb-id="subject-field">
          <label className="q-quotation-email-screen__label" htmlFor="q-email-subject">
            Subject
          </label>
          <input
            id="q-email-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="q-quotation-email-screen__input"
          />
        </section>

        <section className="q-quotation-email-screen__field" data-plumb-id="message-area-with-rich-text-toolbar">
          <label className="q-quotation-email-screen__label">Message</label>
          <div className="q-quotation-email-screen__message-box">
            <CommentInput
              value={messageHtml}
              onChange={setMessageHtml}
              onPost={() => undefined}
              placeholder="Add a note for your customer..."
              hideSubmit
              hideHint
              variant="embedded"
              tools={{
                bold: true,
                italic: true,
                underline: true,
                attachFile: false,
                image: false,
                emoji: false,
                mention: false,
              }}
              mentions={[]}
            />
          </div>
        </section>

        <section className="q-quotation-email-screen__attachments" data-plumb-id="attachments-section">
          <div className="q-quotation-email-screen__attachments-head">
            <h3 className="q-quotation-email-screen__attachments-title">Attachments</h3>
            <input
              ref={uploadRef}
              type="file"
              multiple
              accept={TRANSACTION_ATTACHMENT_ACCEPT}
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void uploadExtra(e.target.files);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              className="q-quotation-email-screen__upload"
              onClick={() => uploadRef.current?.click()}
              disabled={uploading}
            >
              <Upload className="w-3.5 h-3.5" aria-hidden />
              {uploading ? "Uploading…" : "Add files"}
            </button>
          </div>

          <label className="q-quotation-email-screen__attach-pdf">
            <input
              type="checkbox"
              checked={attachPdf}
              onChange={(e) => setAttachPdf(e.target.checked)}
            />
            <span>
              Attach quotation PDF <span className="q-quotation-email-screen__muted">(generated automatically)</span>
            </span>
          </label>

          {attachPdf ? (
            <div className="q-quotation-email-screen__file-pill" data-plumb-id="attached-file-pill">
              <Paperclip className="w-3.5 h-3.5 text-[#64748b]" aria-hidden />
              <span>{`Quotation-${data.quotationNumber}.pdf`}</span>
            </div>
          ) : null}

          {extraFiles.length > 0 ? (
            <div className="q-quotation-email-screen__extra-files">
              <p className="q-quotation-email-screen__optional-hint">Additional uploads</p>
              {extraFiles.map((f) => (
                <div key={f.path} className="q-quotation-email-screen__file-pill">
                  <Paperclip className="w-3.5 h-3.5 text-[#64748b]" aria-hidden />
                  <span className="truncate flex-1">{fileLabel(f)}</span>
                  <button
                    type="button"
                    onClick={() => setExtraFiles((prev) => prev.filter((x) => x.path !== f.path))}
                    className="text-[#94a3b8] hover:text-[#334155]"
                    aria-label={`Remove ${fileLabel(f)}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {optionalDocs.length > 0 ? (
            <div className="q-quotation-email-screen__optional" data-plumb-id="optional-attachments-subsection">
              <p className="q-quotation-email-screen__optional-hint">
                Optional — include quotation or line-item files
              </p>
              <div className="q-quotation-email-screen__optional-list">
                {optionalDocs.map((f) => {
                  const checked = selectedPaths.includes(f.path);
                  return (
                    <label key={f.path} className="q-quotation-email-screen__optional-row">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? Array.from(new Set([...selectedPaths, f.path]))
                            : selectedPaths.filter((p) => p !== f.path);
                          setSelectedPaths(next);
                        }}
                      />
                      <span className="truncate">{fileLabel(f)}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>

        <div className="q-quotation-email-screen__actions" data-plumb-id="card-bottom-actions">
          <button type="button" className="q-quotation-email-screen__cancel" onClick={onBack}>
            Cancel
          </button>
          <button
            type="button"
            className="q-quotation-email-screen__send"
            onClick={() => void handleSend()}
            disabled={sending || !to.trim()}
          >
            {sending ? "Sending…" : "Send Email"}
          </button>
        </div>
      </div>
    </QuotationWorkflowScreenShell>
  );
};