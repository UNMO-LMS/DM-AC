import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useRef, useState } from "react";
import { ArrowLeft, ExternalLink, Plus, Upload, X } from "lucide-react";
import toast from "react-hot-toast";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import { CommentInput } from "../../components/ui/CommentPanel/CommentInput";
import "../quotations/quotationEmailFigma.css";

export type PurchaseOrderEmailScreenProps = {
  purchaseOrderId: number;
  poNumber: string;
  vendorEmail: string;
  vendorName?: string | null;
  onBack: () => void;
  onSent?: () => void;
  /** PO ki File Attachments (sirf dekhne ke liye; server inhe email nahi karta). */
  relatedFiles?: { name?: string; path: string }[];
};

function htmlToPlainText(html: string): string {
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

export const PurchaseOrderEmailScreen: React.FC<PurchaseOrderEmailScreenProps> = ({
  purchaseOrderId,
  poNumber,
  vendorEmail,
  vendorName = "",
  onBack,
  onSent,
  relatedFiles = [],
}) => {
  const [to, setTo] = useState(vendorEmail || "");
  const [showCc, setShowCc] = useState(false);
  const [showBcc, setShowBcc] = useState(false);
  // Server sirf ek "attachment" leta hai aur wo auto PO PDF ki jagah jata hai.
  const [customPdf, setCustomPdf] = useState<File | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  // "PO#0102" par dobara "PO#" na lage
  const poLabel = `PO#${poNumber.replace(/^PO\s*[#-]?\s*/i, "")}`;
  const [cc, setCc] = useState("");
  const [bcc, setBcc] = useState("");
  const [subject, setSubject] = useState(`Purchase ${poLabel}`);
  const initialMessage = `Dear ${vendorName || "Vendor"},\n\nPlease find attached our Purchase · ${poLabel}\n\nKind regards,\nAdmin`;
  const [messageHtml, setMessageHtml] = useState(() =>
    (initialMessage || "")
      .split(/\r?\n/)
      .map((l) => l || "")
      .map((l) => `<div>${l.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>`)
      .join("")
  );
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    const textMsg = htmlToPlainText(messageHtml);
    if (!to.trim() || !subject.trim() || !textMsg.trim()) {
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
      form.append("message", textMsg.trim());
      if (customPdf) form.append("attachment", customPdf);
      await purchaseOrderService.sendEmail(purchaseOrderId, form);
      toast.success("Purchase order emailed successfully.");
      onSent?.();
      onBack();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to send email.");
    } finally {
      setSending(false);
    }
  };

  const openPath = (path: string, name: string) => openAttachmentWindow(path.startsWith("/") ? path : `/${path}`, name);
  const autoPdfName = `PurchaseOrder-${poNumber}.pdf`;

  const field = (id: string, label: string, value: string, onChange: (v: string) => void, type = "text", placeholder = "") => (
    <div className="q-qe__fbox">
      <label className="q-qe__flabel" htmlFor={id}>{label}</label>
      <input id={id} type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="q-qe__finput" />
    </div>
  );

  return (
    <div className="q-qe">
      <header className="q-qe__head">
        <div className="q-qe__head-copy">
          <h2 className="q-qe__title">Email Purchase Order</h2>
          <p className="q-qe__sub">Send {poLabel} to {vendorName || "the vendor"} with the purchase order PDF attached</p>
        </div>
        <div className="q-qe__actions">
          <button type="button" className="q-qe__link-btn" onClick={onBack}>
            <ArrowLeft size={14} aria-hidden /> Back to Details
          </button>
          <button type="button" className="q-qe__btn q-qe__btn--ghost" onClick={onBack}>Cancel</button>
          <button type="button" className="q-qe__btn q-qe__btn--primary" onClick={handleSend} disabled={sending}>
            {sending ? "Sending…" : "Send Email"}
          </button>
        </div>
      </header>

      <div className="q-qe__grid max-[900px]:!grid-cols-1">
        <section className="q-qe__card q-qe__compose">
          {field("po-email-to", "To", to, setTo, "email", "vendor@example.com")}
          <div className="q-qe__cc-links">
            {!showCc && <button type="button" className="q-qe__cc-link" onClick={() => setShowCc(true)}>Add Cc</button>}
            {!showBcc && <button type="button" className="q-qe__cc-link" onClick={() => setShowBcc(true)}>Add Bcc</button>}
          </div>
          {showCc && field("po-email-cc", "Cc", cc, setCc, "text", "Optional cc emails...")}
          {showBcc && field("po-email-bcc", "Bcc", bcc, setBcc, "text", "Optional bcc emails...")}
          {(showCc || showBcc) && <p className="q-qe__sub">Note: Cc/Bcc are not delivered by the server yet.</p>}
          {field("po-email-subject", "Subject", subject, setSubject)}

          <div className="q-qe__editor">
            <CommentInput
              value={messageHtml}
              onChange={setMessageHtml}
              onPost={() => undefined}
              placeholder="Add a message for your vendor..."
              hideSubmit
              hideHint
              variant="embedded"
              tools={{ bold: true, italic: true, underline: true, attachFile: false, image: false, emoji: false, mention: false }}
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
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                if (!/\.pdf$/i.test(file.name)) {
                  toast.error("Only a PDF file can be attached.");
                  return;
                }
                setCustomPdf(file);
              }}
            />
            <div className="q-qe__upload-row">
              <button type="button" className="q-qe__upload-input" onClick={() => uploadRef.current?.click()}>
                <span>Upload a PDF</span>
                <Upload size={14} aria-hidden />
              </button>
              <button type="button" className="q-qe__plus" aria-label="Add PDF" onClick={() => uploadRef.current?.click()}>
                <Plus size={16} aria-hidden />
              </button>
            </div>
            <p className="q-qe__sub">
              {customPdf ? "Your PDF will be sent instead of the generated PO PDF." : "Optional. An uploaded PDF replaces the generated PO PDF."}
            </p>
            {customPdf && (
              <div className="q-qe__tiles">
                <div className="q-qe__tile">
                  <button type="button" className="q-qe__tile-remove" aria-label={`Remove ${customPdf.name}`} onClick={() => setCustomPdf(null)}>
                    <X size={12} aria-hidden />
                  </button>
                  <button type="button" className="q-qe__tile-thumb" aria-label={`Open ${customPdf.name}`} onClick={() => openAttachmentWindow(URL.createObjectURL(customPdf), customPdf.name)}>
                    <ExternalLink size={16} aria-hidden />
                  </button>
                  <span className="q-qe__tile-name" title={customPdf.name}>{customPdf.name}</span>
                </div>
              </div>
            )}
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
                <span className="q-qe__type">PO PDF</span>
                <span className="q-qe__doc" title={autoPdfName}>{customPdf ? <s>{autoPdfName}</s> : autoPdfName}</span>
                <span className="q-qe__row-actions">
                  <button type="button" className="q-qe__open" aria-label="Open PO PDF" onClick={() => openPath(`/api/purchase-order/${purchaseOrderId}/pdf`, autoPdfName)}>
                    <ExternalLink size={13} aria-hidden />
                  </button>
                </span>
              </div>
              {relatedFiles.map((f) => {
                const label = f.name || f.path.split("/").pop() || f.path;
                return (
                  <div key={f.path} className="q-qe__tr" role="row">
                    <span className="q-qe__type">Not sent</span>
                    <span className="q-qe__doc" title={label}>{label}</span>
                    <span className="q-qe__row-actions">
                      <button type="button" className="q-qe__open" aria-label={`Open ${label}`} onClick={() => openPath(f.path, label)}>
                        <ExternalLink size={13} aria-hidden />
                      </button>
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
