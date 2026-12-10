import React, { useEffect, useRef } from "react";
import { AlertCircle, Link2, ShoppingCart } from "lucide-react";

type Props = {
  quotationId: number;
  status: string;
  onCreateSalesOrder: () => void;
  onLinkExisting?: () => void;
};

/** Short attention tone when the panel first appears (user may have missed the one-time Won → SO modal). */
function playAttentionBeep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.value = 0.06;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.stop(ctx.currentTime + 0.14);
    window.setTimeout(() => void ctx.close(), 300);
  } catch {
    /* ignore — autoplay policies */
  }
}

export const QuotationSalesOrderPromptPanel: React.FC<Props> = ({
  quotationId,
  status,
  onCreateSalesOrder,
  onLinkExisting,
}) => {
  const beepKey = `quotationSoPromptBeep:${quotationId}`;
  const beepedRef = useRef(false);

  useEffect(() => {
    if (beepedRef.current) return;
    if (sessionStorage.getItem(beepKey)) return;
    beepedRef.current = true;
    sessionStorage.setItem(beepKey, "1");
    playAttentionBeep();
  }, [beepKey]);

  const statusLabel = status.toLowerCase() === "partially won" ? "Partially Won" : "Won";

  return (
    <div
      id="qsec-create-sales-order"
      data-tutorial="qsec-create-sales-order"
      className="rounded-[20px] border-2 border-amber-400 bg-gradient-to-br from-amber-50 to-orange-50 p-4 shadow-lg shadow-amber-200/50 ring-1 ring-amber-300/60"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start gap-2.5 mb-3">
        <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm">
          <ShoppingCart className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[13px] font-bold text-amber-950 m-0 leading-snug">Create sales order</h3>
          <p className="text-[11px] text-amber-900/90 m-0 mt-1 leading-relaxed">
            This quotation is <strong>{statusLabel}</strong> but no sales order is linked yet. If creation failed earlier
            (missing vendor, contract review, etc.), fix those items then try again here — you do not need to change status
            or recreate the quote.
          </p>
        </div>
      </div>

      <div className="flex items-start gap-1.5 text-[11px] text-amber-900/80 mb-3">
        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>Won lines and pricing from this quote will carry into the new sales order.</span>
      </div>

      <button
        type="button"
        onClick={onCreateSalesOrder}
        className="w-full inline-flex items-center justify-center gap-2 bg-[#A00000] hover:bg-[#800000] text-white px-4 py-2.5 rounded-xl text-sm font-bold transition-colors shadow-sm mb-2"
      >
        <ShoppingCart className="w-4 h-4" />
        Create sales order
      </button>

      {onLinkExisting && (
        <button
          type="button"
          onClick={onLinkExisting}
          className="w-full inline-flex items-center justify-center gap-2 border border-amber-300/80 bg-white/80 hover:bg-white text-amber-950 px-4 py-2 rounded-xl text-xs font-semibold transition-colors"
        >
          <Link2 className="w-3.5 h-3.5" />
          Link an existing sales order
        </button>
      )}
    </div>
  );
};
