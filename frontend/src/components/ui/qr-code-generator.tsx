import React from "react";
import { Check, Download, Printer, X } from "lucide-react";
import { Skeleton } from "./v-skeleton-8-utils/skeleton";

const qrStyles = `
  @keyframes qr-in { from { opacity: 0; transform: translateY(16px) scale(.94) } to { opacity: 1; transform: none } }
  @keyframes qr-out { from { opacity: 1; transform: none } to { opacity: 0; transform: translateY(16px) scale(.94) } }
  @keyframes qr-fade { from { opacity: 0 } to { opacity: 1 } }
  @keyframes qr-fade-out { from { opacity: 1 } to { opacity: 0 } }
  @keyframes qr-text { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
  .qr-dialog[open] { animation: qr-in .25s ease-out both }
  .qr-dialog::backdrop { animation: qr-fade .25s ease-out both }
  .qr-dialog.is-closing { animation: qr-out .2s ease-in both }
  .qr-dialog.is-closing::backdrop { animation: qr-fade-out .2s ease-in both }
  .qr-text { animation: qr-text .4s ease-out both }
  @media (prefers-reduced-motion: reduce) {
    .qr-dialog, .qr-dialog::backdrop, .qr-dialog .qr-text { animation: none !important }
  }
`;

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
  const [ready, setReady] = React.useState(false);
  const [closing, setClosing] = React.useState(false);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 500);
    return () => window.clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => ref.current?.close(), 200);
    return () => window.clearTimeout(timer);
  }, [closing]);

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
      onClick={(e) => e.target === e.currentTarget && setClosing(true)}
      onCancel={(e) => {
        e.preventDefault();
        setClosing(true);
      }}
      className={`qr-dialog ${closing ? "is-closing" : ""} m-auto w-[min(92vw,400px)] rounded-2xl border border-[#E2E8F0] bg-white p-0 shadow-2xl backdrop:bg-black/50`}
    >
      <style>{qrStyles}</style>
      <div className="flex flex-col items-center gap-4 p-5 text-center">
        <div className="flex w-full items-start justify-between gap-3 text-left">
          <div className="qr-text min-w-0">
            <h2 className="text-base font-semibold text-[#0F172A]">Item QR Code</h2>
            <p className="truncate text-[13px] text-[#64748B]">{data?.data}</p>
          </div>
          <button type="button" onClick={() => setClosing(true)} aria-label="Close" className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]">
            <X className="size-4" aria-hidden />
          </button>
        </div>

        {data && ready ? (
          <img
            src={data.output}
            alt={`QR code for ${data.data}`}
            className="qr-text aspect-square w-full rounded-xl border border-[#E2E8F0] bg-white p-4 [image-rendering:pixelated]"
            style={{ maxWidth: data.size }}
          />
        ) : (
          <Skeleton className="aspect-square w-full max-w-[320px] rounded-xl" />
        )}

        <p className="qr-text text-[12px] text-[#475569]" style={{ animationDelay: ".1s" }}>
          Refreshes in <strong className="tabular-nums text-[#1F192F]">{countdown}</strong>
        </p>

        <div className="qr-text flex w-full gap-2" style={{ animationDelay: ".2s" }}>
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
