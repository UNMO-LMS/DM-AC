import React, { useState } from "react";
import { X } from "lucide-react";
import toast from "react-hot-toast";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import { CommentInput } from "../../components/ui/CommentPanel/CommentInput";

interface Props {
  purchaseOrderId: number;
  poNumber: string;
  vendorEmail: string;
  onClose: () => void;
}

export const PurchaseOrderEmailModal: React.FC<Props> = ({
  purchaseOrderId,
  poNumber,
  vendorEmail,
  onClose,
}) => {
  const [to, setTo] = useState(vendorEmail || "");
  const [subject, setSubject] = useState(`Purchase Order ${poNumber}`);
  const [messageHtml, setMessageHtml] = useState(
    `<div>Please find attached our purchase order ${poNumber}.</div>`
  );
  const [sending, setSending] = useState(false);

  const htmlToText = (html: string) => {
    if (typeof document === "undefined") return "";
    const d = document.createElement("div");
    d.innerHTML = html;
    return d.textContent || "";
  };

  const handleSend = async () => {
    if (!to.trim() || !subject.trim()) {
      toast.error("To and subject are required.");
      return;
    }
    setSending(true);
    try {
      const form = new FormData();
      form.append("to", to.trim());
      form.append("subject", subject.trim());
      form.append("message", htmlToText(messageHtml).trim());
      await purchaseOrderService.sendEmail(purchaseOrderId, form);
      toast.success("Email sent.");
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
      <div className="relative bg-white rounded-[24px] shadow-2xl w-full max-w-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="text-lg font-bold">Email Purchase Order</h2>
          <button type="button" onClick={onClose} className="p-2 rounded-full hover:bg-gray-100"><X size={18} /></button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">To</label>
            <input className="w-full border rounded-lg px-4 py-3 text-sm" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Subject</label>
            <input className="w-full border rounded-lg px-4 py-3 text-sm" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Message</label>
            <CommentInput value={messageHtml} onChange={setMessageHtml} onPost={() => undefined} hideSubmit hideHint variant="embedded" tools={{ bold: false, italic: false, underline: false, attachFile: false, image: false, emoji: false, mention: false }} mentions={[]} />
          </div>
        </div>
        <div className="px-6 py-4 border-t flex justify-end gap-3">
          <button type="button" onClick={onClose} className="px-6 py-2 rounded-full border text-sm font-semibold">Cancel</button>
          <button type="button" onClick={handleSend} disabled={sending} className="px-8 py-2 rounded-full bg-[#A00000] text-white text-sm font-bold disabled:opacity-50">
            {sending ? "Sending…" : "Send Email"}
          </button>
        </div>
      </div>
    </div>
  );
};
