import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useMemo, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, Plus, Upload, X } from "lucide-react";
import { Switch } from "antd";
import toast from "react-hot-toast";
import { quotationService } from "../../api/quotationService";
import { type QuotationDocumentData } from "./QuotationDocument";
import type { QuotationFile } from "./QuotationDocuments";
import { TRANSACTION_ATTACHMENT_ACCEPT } from "../../lib/transactionAttachmentTypes";
import type { QuotationLineItem } from "../../types/quotation.types";
import { CommentInput } from "../../components/ui/CommentPanel/CommentInput";
import { api } from "../../lib/api";
import { dropDuplicateFiles } from "../../lib/attachmentGuard";
import { normalizeUploadPath } from "../../lib/itemDetailUtils";
import "./quotationEmailFigma.css";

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

const openFile = (path: string) => {
  const url = normalizeUploadPath(path);
  if (!url) return;
  openAttachmentWindow(url, path.split("/").pop() || "Attachment");
};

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
  const [showCc, setShowCc] = useState(false);
  const [showBcc, setShowBcc] = useState(false);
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
          name: `${i.item_title} â€” supporting document`,
        })),
    [lineItems]
  );

  const relatedRows = useMemo(
    () => [
      ...files.map((f) => ({ ...f, kind: "Quotation file" })),
      ...itemDocs.map((f) => ({ ...f, kind: "Line item" })),
    ],
    [files, itemDocs]
  );

  const allSelected = useMemo(() => {
    const extras = extraFiles.map((f) => f.path);
    return Array.from(new Set([...selectedPaths, ...extras]));
  }, [selectedPaths, extraFiles]);

  const uploadExtra = async (fileList: FileList | File[]) => {
    const arr = dropDuplicateFiles(Array.from(fileList), extraFiles);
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

  return (
    <div className="q-qe">
      <header className="q-qe__head">
        <div className="q-qe__head-copy">
          <h2 className="q-qe__title">Email Quotation</h2>
          <p className="q-qe__sub">
            Send quotation {data.quotationNumber} directly to the customer with attached documentation
          </p>
        </div>
        <div className="q-qe__actions">
          <button type="button" className="q-qe__link-btn" onClick={onBack}>
            <ArrowLeft size={14} aria-hidden /> Back to Details
          </button>
          <button type="button" className="q-qe__btn q-qe__btn--ghost" onClick={onBack}>
            Cancel
          </button>
          <button
            type="button"
            className="q-qe__btn q-qe__btn--primary"
            onClick={() => void handleSend()}
            disabled={sending || !to.trim()}
          >
            {sending ? "Sendingâ€¦" : "Send Email"}
          </button>
        </div>
      </header>

      <div className="q-qe__grid">
        <section className="q-qe__card q-qe__compose">
          <div className="q-qe__fbox">
            <label className="q-qe__flabel" htmlFor="q-email-to">
              To
            </label>
            <input
              id="q-email-to"
              type="email"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="q-qe__finput"
            />
          </div>

          <div className="q-qe__cc-links">
            {!showCc ? (
              <button type="button" className="q-qe__cc-link" onClick={() => setShowCc(true)}>
                Cc
              </button>
            ) : null}
            {!showBcc ? (
              <button type="button" className="q-qe__cc-link" onClick={() => setShowBcc(true)}>
                Bcc
              </button>
            ) : null}
          </div>

          {showCc ? (
            <div className="q-qe__fbox">
              <label className="q-qe__flabel" htmlFor="q-email-cc">
                Cc
              </label>
              <input
                id="q-email-cc"
                type="email"
                value={cc}
                onChange={(e) => setCc(e.target.value)}
                placeholder="cc@email.com"
                className="q-qe__finput"
              />
            </div>
          ) : null}

          {showBcc ? (
            <div className="q-qe__fbox">
              <label className="q-qe__flabel" htmlFor="q-email-bcc">
                Bcc
              </label>
              <input
                id="q-email-bcc"
                type="email"
                value={bcc}
                onChange={(e) => setBcc(e.target.value)}
                placeholder="bcc@email.com"
                className="q-qe__finput"
              />
            </div>
          ) : null}

          <div className="q-qe__fbox">
            <label className="q-qe__flabel" htmlFor="q-email-subject">
              Subject
            </label>
            <input
              id="q-email-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="q-qe__finput"
            />
          </div>

          <div className="q-qe__editor">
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

        <aside className="q-qe__side">
          <section className="q-qe__card">
            <h3 className="q-qe__card-title">File Attachments</h3>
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
            <div className="q-qe__upload-row">
              <button
                type="button"
                className="q-qe__upload-input"
                onClick={() => uploadRef.current?.click()}
                disabled={uploading}
              >
                <span>{uploading ? "Uploadingâ€¦" : "Upload a file"}</span>
                <Upload size={14} aria-hidden />
              </button>
              <button
                type="button"
                className="q-qe__plus"
                aria-label="Add files"
                onClick={() => uploadRef.current?.click()}
                disabled={uploading}
              >
                <Plus size={16} aria-hidden />
              </button>
            </div>

            {extraFiles.length > 0 ? (
              <div className="q-qe__tiles">
                {extraFiles.map((f) => (
                  <div key={f.path} className="q-qe__tile">
                    <button
                      type="button"
                      className="q-qe__tile-remove"
                      aria-label={`Remove ${fileLabel(f)}`}
                      onClick={() => setExtraFiles((prev) => prev.filter((x) => x.path !== f.path))}
                    >
                      <X size={12} aria-hidden />
                    </button>
                    <button type="button" className="q-qe__tile-thumb" onClick={() => openFile(f.path)}>
                      <ExternalLink size={16} aria-hidden />
                    </button>
                    <span className="q-qe__tile-name" title={fileLabel(f)}>
                      {fileLabel(f)}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </section>

          <section className="q-qe__card">
            <h3 className="q-qe__card-title">Attachments from related records</h3>
            <div className="q-qe__table" role="table">
              <div className="q-qe__tr q-qe__tr--head" role="row">
                <span role="columnheader">Type</span>
                <span role="columnheader">Document</span>
                <span role="columnheader" aria-hidden />
              </div>

              <div className="q-qe__tr" role="row">
                <span className="q-qe__type">Quotation PDF</span>
                <span className="q-qe__doc" title={`Quotation-${data.quotationNumber}.pdf`}>
                  {`Quotation-${data.quotationNumber}.pdf`}
                </span>
                <span className="q-qe__row-actions">
                  <Switch size="small" checked={attachPdf} onChange={setAttachPdf} aria-label="Attach quotation PDF" />
                </span>
              </div>

              {relatedRows.map((f) => {
                const checked = selectedPaths.includes(f.path);
                return (
                  <div key={`${f.kind}-${f.path}`} className="q-qe__tr" role="row">
                    <span className="q-qe__type">{f.kind}</span>
                    <span className="q-qe__doc" title={fileLabel(f)}>
                      {fileLabel(f)}
                    </span>
                    <span className="q-qe__row-actions">
                      <button
                        type="button"
                        className="q-qe__open"
                        aria-label={`Open ${fileLabel(f)}`}
                        onClick={() => openFile(f.path)}
                      >
                        <ExternalLink size={13} aria-hidden />
                      </button>
                      <Switch
                        size="small"
                        checked={checked}
                        aria-label={`Attach ${fileLabel(f)}`}
                        onChange={(on) =>
                          setSelectedPaths(
                            on
                              ? Array.from(new Set([...selectedPaths, f.path]))
                              : selectedPaths.filter((p) => p !== f.path)
                          )
                        }
                      />
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
};