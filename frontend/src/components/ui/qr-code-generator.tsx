import React from "react";
import { Check, Download, Printer, X } from "lucide-react";

export interface QRCodeResult {
  data: string;
  size: number;
  output: string;
}

type Props = {
  data: QRCodeResult | null;
  countdown: string;
  onDownload: () => void;
  onPrint: () => void;
  onClose: () => void;
};

const buttonClass =
  "inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg text-[13px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A00000] focus-visible:ring-offset-2";

export function QRCodeDisplay({ data, countdown, onDownload, onPrint, onClose }: Props) {
  const ref = React.useRef<HTMLDialogElement>(null);
  const [saved, setSaved] = React.useState(false);

  React.useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  React.useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 1200);
    return () => window.clearTimeout(timer);
  }, [saved]);

  return (
    <dialog
      ref={ref}
      aria-label="Item QR code"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="m-auto w-[min(92vw,400px)] rounded-2xl border border-[#E2E8F0] bg-white p-0 shadow-2xl backdrop:bg-black/50"
    >
      <div className="flex flex-col items-center gap-4 p-5 text-center">
        <div className="flex w-full items-start justify-between gap-3 text-left">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#0F172A]">Item QR Code</h2>
            <p className="truncate text-[13px] text-[#64748B]">{data?.data}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]">
            <X className="size-4" aria-hidden />
          </button>
        </div>

        {data ? (
          <img
            src={data.output}
            alt={`QR code for ${data.data}`}
            className="aspect-square w-full rounded-xl border border-[#E2E8F0] bg-white p-4 [image-rendering:pixelated]"
            style={{ maxWidth: data.size }}
          />
        ) : (
          <div className="aspect-square w-full max-w-[320px] animate-pulse rounded-xl bg-[#F1F5F9]" />
        )}

        <p className="text-[12px] text-[#475569]">
          Refreshes in <strong className="tabular-nums text-[#1F192F]">{countdown}</strong>
        </p>

        <div className="flex w-full gap-2">
          <button
            type="button"
            disabled={!data}
            onClick={() => { onDownload(); setSaved(true); }}
            className={`${buttonClass} bg-[#A00000] text-white hover:bg-[#8A0000] disabled:opacity-50`}
          >
            {saved ? <Check className="size-4" aria-hidden /> : <Download className="size-4" aria-hidden />}
            {saved ? "Saved" : "Download PNG"}
          </button>
          <button type="button" onClick={onPrint} className={`${buttonClass} border border-[#CBD5E1] bg-white text-[#374151] hover:bg-[#F8FAFC]`}>
            <Printer className="size-4" aria-hidden />
            Print
          </button>
        </div>
      </div>
    </dialog>
  );
}
