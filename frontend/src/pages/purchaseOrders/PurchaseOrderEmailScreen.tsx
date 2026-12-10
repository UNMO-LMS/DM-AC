import React, { useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import { CommentInput } from "../../components/ui/CommentPanel/CommentInput";
import { QuotationWorkflowScreenShell } from "../../components/quotations/QuotationWorkflowScreenShell";

export type PurchaseOrderEmailScreenProps = {
  purchaseOrderId: number;
  poNumber: string;
  vendorEmail: string;
  vendorName?: string | null;
  onBack: () => void;
  onSent?: () => void;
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
}) => {
  const [to, setTo] = useState(vendorEmail || "");
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [cc, setCc] = useState("");
  const [bcc, setBcc] = useState("");
  const [subject, setSubject] = useState(`Purchase PO#${poNumber}`);
  const initialMessage = `Dear ${vendorName || "Vendor"},\n\nPlease find attached our Purchase · PO#${poNumber}\n\nKind regards,\nAdmin`;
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

  const subtitle = `Send Purchase PO#${poNumber} directly to the customer with attached documentation`;

  return (
    <QuotationWorkflowScreenShell
      title="Email Purchase Order"
      subtitle={subtitle}
      onBack={onBack}
      backLabel="Back to Details"
      footer={
        <div className="flex items-center justify-end gap-3 w-full">
          <button
            type="button"
            onClick={onBack}
            className="px-6 py-2 rounded-full border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSend}
            disabled={sending}
            className="inline-flex items-center gap-2 px-6 py-2 rounded-full bg-[#8B0000] text-white text-xs font-semibold hover:bg-[#720000] transition-colors shadow-sm disabled:opacity-50"
          >
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            {sending ? "Sending…" : "Send Email"}
          </button>
        </div>
      }
    >
      <div className="space-y-4 max-w-3xl">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-gray-700">To</label>
            <button
              type="button"
              onClick={() => setShowCcBcc(!showCcBcc)}
              className="text-xs font-medium text-[#8B0000] hover:underline inline-flex items-center gap-1"
            >
              <span>Add Cc/Bcc</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showCcBcc ? "rotate-180" : ""}`} />
            </button>
          </div>
          <input
            type="email"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="vendor@example.com"
            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-red-100 focus:border-[#8B0000]"
          />
        </div>

        {showCcBcc && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-gray-50 rounded-xl border border-gray-100">
            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1">Cc</label>
              <input
                type="text"
                value={cc}
                onChange={(e) => setCc(e.target.value)}
                placeholder="Optional cc emails..."
                className="w-full px-3 py-2 rounded-lg border border-gray-200 text-xs text-gray-900 bg-white focus:outline-none focus:border-[#8B0000]"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1">Bcc</label>
              <input
                type="text"
                value={bcc}
                onChange={(e) => setBcc(e.target.value)}
                placeholder="Optional bcc emails..."
                className="w-full px-3 py-2 rounded-lg border border-gray-200 text-xs text-gray-900 bg-white focus:outline-none focus:border-[#8B0000]"
              />
            </div>
          </div>
        )}

        <div>
          <label className="text-xs font-semibold text-gray-700 block mb-1.5">Subject</label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-red-100 focus:border-[#8B0000]"
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-gray-700 block mb-1.5">Message</label>
          <div className="border border-gray-200 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-red-100 focus-within:border-[#8B0000]">
            <CommentInput
              value={messageHtml}
              onChange={setMessageHtml}
              onPost={() => undefined}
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
      </div>
    </QuotationWorkflowScreenShell>
  );
};
