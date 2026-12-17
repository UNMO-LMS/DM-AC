import React, { useMemo, useRef, useState } from "react";
import { ChevronDown, Paperclip, Upload, X } from "lucide-react";
import toast from "react-hot-toast";
import { salesOrderService } from "../../api/salesOrderService";
import type { SalesOrderDocumentData } from "../../types/salesOrder.types";
import type { QuotationFile } from "../quotations/QuotationDocuments";
import { TRANSACTION_ATTACHMENT_ACCEPT } from "../../lib/transactionAttachmentTypes";
import { CommentInput } from "../../components/ui/CommentPanel/CommentInput";
import { api } from "../../lib/api";
import { dropDuplicateFiles } from "../../lib/attachmentGuard";

interface Props {
  salesOrderId: number;
  data: SalesOrderDocumentData;
  files?: QuotationFile[];
  onClose: () => void;
}

const inputClass =
  "w-full border border-gray-200 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-[#A00000] focus:ring-4 focus:ring-[#A00000]/20 transition-shadow";

const fileLabel = (f: QuotationFile) => f.name || f.path.split("/").pop() || f.path;

export const SalesOrderEmailModal: React.FC<Props> = ({ salesOrderId, data, files = [], onClose }) => {
  const uploadRef = useRef<HTMLInputElement>(null);
  const [to, setTo] = useState(data.customerEmail || "");
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [cc, setCc] = useState("");
  const [bcc, setBcc] = useState("");
  const [subject, setSubject] = useState(`Sales Order ${data.salesOrderNumber}`);
  const initialMessage = `Dear ${data.customerName || "Customer"},\n\nPlease find attached our sales order ${data.salesOrderNumber}.\n\nKind regards,\n${data.salesPerson || "Sales Team"}`;
  const [messageHtml, setMessageHtml] = useState(() =>
    (initialMessage || "")
      .split(/\r?\n/)
      .map((l) => `<div>${l.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>`)
      .join("")
  );
  const [attachPdf, setAttachPdf] = useState(true);
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [extraFiles, setExtraFiles] = useState<QuotationFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);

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
    return out.replace(/\n{3,}/g, "\n\n").trim();
  };

  const uploadExtra = async (fileList: FileList | File[]) => {
    const arr = dropDuplicateFiles(Array.from(fileList), extraFiles);
    if (!arr.length) return;
    setUploading(true);
    try {
      const uploaded: QuotationFile[] = [];
      for (const file of arr) {
        const form = new FormData();
        form.append("entityType", "SalesOrder");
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
      if (allSelected.length > 0) {
        form.append("attachmentPaths", JSON.stringify(allSelected));
      }
      await salesOrderService.sendEmail(salesOrderId, form);
      toast.success("Email sent successfully.");
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to send email.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-[24px] shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h2 className="text-lg font-bold text-gray-900">Email Sales Order</h2>
          <button type="button" onClick={onClose} className="p-2 rounded-full hover:bg-gray-100 text-gray-400">
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-4 flex-1">
          <div>
            <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5 block">To</label>
            <input className={inputClass} value={to} onChange={(e) => setTo(e.target.value)} placeholder="customer@company.com" />
          </div>

          <button
            type="button"
            onClick={() => setShowCcBcc((v) => !v)}
            className="flex items-center gap-1 text-sm font-semibold text-gray-500 hover:text-gray-700"
          >
            Cc / Bcc <ChevronDown className={`w-4 h-4 transition-transform ${showCcBcc ? "rotate-180" : ""}`} />
          </button>

          {showCcBcc && (
            <>
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5 block">Cc</label>
                <input className={inputClass} value={cc} onChange={(e) => setCc(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5 block">Bcc</label>
                <input className={inputClass} value={bcc} onChange={(e) => setBcc(e.target.value)} />
              </div>
            </>
          )}

          <div>
            <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5 block">Subject</label>
            <input className={inputClass} value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>

          <div>
            <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5 block">Message</label>
            <div className="border border-gray-200 rounded-lg overflow-hidden focus-within:border-[#A00000] focus-within:ring-4 focus-within:ring-[#A00000]/20 transition-shadow">
              <CommentInput
                value={messageHtml}
                onChange={setMessageHtml}
                onPost={() => undefined}
                placeholder="Write your message..."
                hideSubmit
                hideHint
                variant="embedded"
                tools={{ bold: true, italic: true, underline: true, attachFile: false, image: false, emoji: false, mention: false }}
                mentions={[]}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4 space-y-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 cursor-pointer">
              <input type="checkbox" checked={attachPdf} onChange={(e) => setAttachPdf(e.target.checked)} className="rounded" />
              Attach generated Sales Order PDF
            </label>

            {files.length > 0 && (
              <div>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Order attachments</p>
                <div className="space-y-2">
                  {files.map((f) => (
                    <label key={f.path} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedPaths.includes(f.path)}
                        onChange={(e) =>
                          setSelectedPaths((prev) =>
                            e.target.checked ? [...prev, f.path] : prev.filter((p) => p !== f.path)
                          )
                        }
                        className="rounded"
                      />
                      <Paperclip className="w-3.5 h-3.5 text-gray-400" />
                      {fileLabel(f)}
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div>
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
                onClick={() => uploadRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#A00000] hover:underline disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                {uploading ? "Uploading…" : "Upload additional files"}
              </button>
            </div>

            {extraFiles.length > 0 && (
              <div className="space-y-1">
                {extraFiles.map((f) => (
                  <div key={f.path} className="flex items-center gap-2 text-xs text-gray-600">
                    <Paperclip className="w-3 h-3" />
                    {fileLabel(f)}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-full border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSend}
            disabled={sending}
            className="px-8 py-2.5 rounded-full bg-[#A00000] text-white text-sm font-bold hover:bg-[#8A0000] disabled:opacity-50"
          >
            {sending ? "Sending…" : "Send Email"}
          </button>
        </div>
      </div>
    </div>
  );
};
