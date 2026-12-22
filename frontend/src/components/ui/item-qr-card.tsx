import React from "react";
import { Download, Eye, Printer, QrCode, ShieldCheck } from "lucide-react";
import { QRCodeDisplay, type QRCodeResult } from "./qr-code-generator";

type Props = {
  qrGenerated: boolean;
  secondsLeft: number;
  qrCodeRef: React.RefObject<HTMLDivElement | null>;
  formatCountdown: (totalSec: number) => string;
  onGenerate: () => void;
  onPrint: () => void;
  itemName?: string;
};

const actionClass =
  "inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg text-[12px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A00000] focus-visible:ring-offset-2";

export function ItemQrCard({
  qrGenerated,
  secondsLeft,
  qrCodeRef,
  formatCountdown,
  onGenerate,
  onPrint,
  itemName,
}: Props) {
  const [viewing, setViewing] = React.useState(false);
  const [preview, setPreview] = React.useState<QRCodeResult | null>(null);

  // Copy the live QR into the viewer. Re-read each tick so a refreshed code shows up.
  React.useEffect(() => {
    if (!viewing) return;
    const timer = window.setTimeout(() => {
      const canvas = qrCodeRef.current?.querySelector("canvas");
      const output = canvas?.toDataURL("image/png") ?? qrCodeRef.current?.querySelector("img")?.src;
      if (output) setPreview({ data: itemName || "item", size: 320, output });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [viewing, secondsLeft, qrCodeRef, itemName]);

  // Download a sharp 600px PNG with a white margin, so scanners can read it.
  const download = () => {
    const source =
      qrCodeRef.current?.querySelector("canvas") ?? qrCodeRef.current?.querySelector("img");
    if (!source) return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 600;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, 600, 600);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 40, 40, 520, 520);
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `${(itemName || "item").replace(/[\\/:*?"<>|]+/g, "-")}-qr.png`;
    link.click();
  };

  return (
    <div id="itemQrCard" className="flex w-[204px] max-w-full flex-col items-center text-center">
      <style>{`
        @keyframes item-qr-scan { 0%,100% { top: 6% } 50% { top: 94% } }
        .item-qr-scan { animation: item-qr-scan 2.6s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .item-qr-scan { display: none; } }
      `}</style>

      <div className="relative rounded-[22px] border border-[#E2E8F0] bg-[#F4F4F6] p-2.5">
        <div className="relative flex size-[172px] items-center justify-center overflow-hidden rounded-2xl bg-white">
          {qrGenerated ? (
            <>
              <div
                ref={qrCodeRef}
                className="size-[148px] [&_canvas]:size-full [&_img]:size-full"
              />
              <button
                type="button"
                onClick={() => setViewing(true)}
                aria-label="View QR code"
                className="absolute inset-0 z-10 cursor-zoom-in rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#A00000]"
              />
              <span
                aria-hidden
                className="item-qr-scan pointer-events-none absolute inset-x-2 h-0.5 rounded-full bg-[#A00000] shadow-[0_0_12px_2px_rgba(160,0,0,0.45)]"
              />
            </>
          ) : (
            <button
              type="button"
              onClick={onGenerate}
              className="flex size-full flex-col items-center justify-center gap-2 text-[12px] font-semibold text-[#A00000] hover:bg-[#FDF2F2]"
            >
              <QrCode className="size-10" aria-hidden />
              Generate QR Code
            </button>
          )}
        </div>
        {qrGenerated && (
          <span className="absolute -bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-full border border-[#E2E8F0] bg-white px-3 py-1 text-[11px] font-medium text-[#475569]">
            <ShieldCheck className="size-3.5 text-[#A00000]" aria-hidden />
            Refreshes in
            <strong className="tabular-nums text-[#1F192F]">{formatCountdown(secondsLeft)}</strong>
            <span
              aria-hidden
              className="absolute bottom-0 left-0 h-0.5 bg-[#A00000]"
              style={{ width: `${(secondsLeft / 60) * 100}%` }}
            />
          </span>
        )}
      </div>

      <div className="mt-5 text-[13px] font-semibold text-[#0F172A]">Item QR Code</div>
      <p className="mt-1 text-[11px] leading-4 text-[#64748B]">
        Scan with your phone camera to open this item.
      </p>

      {qrGenerated && (
        <div className="mt-3 flex w-full flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setViewing(true)}
            className={`${actionClass} basis-full bg-[#A00000] text-white hover:bg-[#8A0000]`}
          >
            <Eye className="size-3.5" aria-hidden />
            View QR code
          </button>
          <button
            type="button"
            onClick={download}
            className={`${actionClass} border border-[#CBD5E1] bg-white text-[#374151] hover:bg-[#F8FAFC]`}
          >
            <Download className="size-3.5" aria-hidden />
            Download
          </button>
          <button
            type="button"
            onClick={onPrint}
            className={`${actionClass} border border-[#CBD5E1] bg-white text-[#374151] hover:bg-[#F8FAFC]`}
          >
            <Printer className="size-3.5" aria-hidden />
            Print
          </button>
        </div>
      )}

      {viewing && qrGenerated && (
        <QRCodeDisplay
          data={preview}
          countdown={formatCountdown(secondsLeft)}
          onDownload={download}
          onPrint={onPrint}
          onClose={() => setViewing(false)}
        />
      )}
    </div>
  );
}