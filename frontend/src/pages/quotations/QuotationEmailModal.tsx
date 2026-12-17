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
import { dropDuplicateFiles } from "../../lib/attachmentGuard";

interface Props {
  quotationId: number;
  data: QuotationDocumentData;
  files?: QuotationFile[];
  lineItems?: QuotationLineItem[];
  onClose: () => void;
  onSent?: () => void;
}

const inputClass =
  "w-full border border-gray-200 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-[#A00000] focus:ring-4 focus:ring-[#A00000]/20 transition-shadow";

const fileLabel = (f: { name?: string; path: string }) =>
  f.name || f.path.split("/").pop() || f.path;

export const QuotationEmailModal: React.FC<Props> = ({
  quotationId,
  data,
  files = [],
  lineItems = [],
  onClose,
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

  const htmlToMarkers = (html: string): string => {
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
  };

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
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Upload failed.");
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
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to send email.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative bg-white rounded-[24px] shadow-lg w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
          <h3 className="text-[20px] font-bold text-gray-900">Email Quotation</h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-5 flex flex-col gap-5">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[13px] font-bold text-gray-800">To</label>
              {!showCcBcc && (
                <button
                  type="button"
                  onClick={() => setShowCcBcc(true)}
                  className="text-xs text-[#A00000] font-medium hover:underline flex items-center gap-1"
                >
                  Add Cc/Bcc <ChevronDown className="w-3 h-3" />
                </button>
              )}
            </div>
            <input type="email" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
          </div>

          {showCcBcc && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-[13px] font-bold text-gray-800 mb-1.5 block">Cc</label>
                <input
                  type="email"
                  value={cc}
                  onChange={(e) => setCc(e.target.value)}
                  placeholder="cc@email.com"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="text-[13px] font-bold text-gray-800 mb-1.5 block">Bcc</label>
                <input
                  type="email"
                  value={bcc}
                  onChange={(e) => setBcc(e.target.value)}
                  placeholder="bcc@email.com"
                  className={inputClass}
                />
              </div>
            </div>
          )}

          <div>
            <label className="text-[13px] font-bold text-gray-800 mb-1.5 block">Subject</label>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} className={inputClass} />
          </div>

          <div>
            <label className="text-[13px] font-bold text-gray-800 mb-1.5 block">Message</label>
            <div className="border border-gray-200 rounded-lg overflow-hidden focus-within:border-[#A00000] focus-within:ring-4 focus-within:ring-[#A00000]/20 transition-shadow">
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
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[13px] font-bold text-gray-800">Attachments</label>
              <input
                ref={uploadRef}
                type="file"
                multiple
                accept={TRANSACTION_ATTACHMENT_ACCEPT}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) uploadExtra(e.target.files);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => uploadRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#A00000] hover:underline"
              >
                <Upload className="w-3.5 h-3.5" />
                {uploading ? "Uploading…" : "Add files"}
              </button>
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={attachPdf}
                onChange={(e) => setAttachPdf(e.target.checked)}
                className="rounded border-gray-300 text-[#A00000] focus:ring-[#A00000]"
              />
              <span className="text-sm text-gray-700">
                Attach quotation PDF <span className="text-gray-400">(generated automatically)</span>
              </span>
            </label>

            {attachPdf && (
              <div className="flex items-center gap-2 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 w-fit mt-3">
                <Paperclip className="w-3.5 h-3.5 text-gray-400" />
                <span className="text-sm text-gray-700">{`Quotation-${data.quotationNumber}.pdf`}</span>
              </div>
            )}

            {extraFiles.length > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-xs font-medium text-gray-500 mb-2">Additional uploads</p>
                {extraFiles.map((f) => (
                  <div
                    key={f.path}
                    className="flex items-center gap-2 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2"
                  >
                    <Paperclip className="w-3.5 h-3.5 text-gray-400" />
                    <span className="text-sm text-gray-700 truncate flex-1">{fileLabel(f)}</span>
                    <button
                      type="button"
                      onClick={() => setExtraFiles((prev) => prev.filter((x) => x.path !== f.path))}
                      className="text-gray-400 hover:text-gray-600"
                      aria-label={`Remove ${fileLabel(f)}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {optionalDocs.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-medium text-gray-500 mb-2">
                  Optional — include quotation or line-item files
                </p>
                <div className="space-y-2">
                  {optionalDocs.map((f) => {
                    const checked = selectedPaths.includes(f.path);
                    return (
                      <label
                        key={f.path}
                        className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? Array.from(new Set([...selectedPaths, f.path]))
                              : selectedPaths.filter((p) => p !== f.path);
                            setSelectedPaths(next);
                          }}
                          className="rounded border-gray-300 text-[#A00000] focus:ring-[#A00000]"
                        />
                        <span className="truncate">{fileLabel(f)}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-5 border-t border-gray-100">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 text-[15px] font-medium text-gray-700 bg-white border border-gray-100 rounded-full hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSend}
            disabled={sending || !to.trim()}
            style={{ boxShadow: "0px 0px 11px 4px #FF1111 inset" }}
            className="px-8 py-2.5 text-[15px] font-medium text-white bg-[#A00000] rounded-full hover:bg-[#8A0000] transition-colors disabled:opacity-50"
          >
            {sending ? "Sending..." : "Send Email"}
          </button>
        </div>
      </div>
    </div>
  );
};
