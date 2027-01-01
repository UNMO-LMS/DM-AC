import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Download, FileText, Loader2, X, ZoomIn, ZoomOut } from "lucide-react";
import { fetchAuthenticatedBlobUrl } from "../../lib/fetchAuthenticatedBlob";
import "../../pages/vendors/vendorPreview.css";

export interface LightboxFile {
  url: string;
  name: string;
}

interface Props {
  files: LightboxFile[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

const IMAGE = /\.(png|jpe?g|gif|webp|bmp|svg)(\?.*)?$/i;
const PDF = /\.pdf(\?.*)?$/i;
const BTN =
  "inline-flex h-8 w-8 items-center justify-center rounded-md text-white/85 hover:bg-white/15 hover:text-white transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white";

/** Attachment usi tab ma, page ke upar, overlay ma khulta hai */
export const AttachmentLightbox: React.FC<Props> = ({ files, index, onIndexChange, onClose }) => {
  const file = files[index];
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(1);
  const closeRef = useRef<HTMLButtonElement>(null);
  const isImage = IMAGE.test(file.url) || IMAGE.test(file.name);
  const isPdf = PDF.test(file.url) || PDF.test(file.name);
  const many = files.length > 1;

  useEffect(() => {
    let cancelled = false;
    let revoke = () => {};
    setBlobUrl(null);
    setError("");
    setZoom(1);
    fetchAuthenticatedBlobUrl(file.url)
      .then((result) => {
        if (cancelled) return result.revoke();
        revoke = result.revoke;
        setBlobUrl(result.objectUrl);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || "Could not load file");
      });
    return () => {
      cancelled = true;
      revoke();
    };
  }, [file.url]);

  // band hone par focus wapas usi button par jahan se khula tha
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => previous?.focus?.();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (many && e.key === "ArrowRight") onIndexChange((index + 1) % files.length);
      else if (many && e.key === "ArrowLeft") onIndexChange((index - 1 + files.length) % files.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, files.length, many, onClose, onIndexChange]);

  const download = blobUrl && (
    <a href={blobUrl} download={file.name} className={BTN} title="Download" aria-label="Download">
      <Download size={17} />
    </a>
  );

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={file.name}
      className="vp-fade fixed inset-0 z-[11000] flex flex-col bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div className="flex shrink-0 items-center gap-2 px-4 py-2.5 text-white" onClick={(e) => e.stopPropagation()}>
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{file.name}</span>
        {many && (
          <span className="text-[12px] tabular-nums text-white/70">
            {index + 1} / {files.length}
          </span>
        )}
        {isImage && blobUrl && (
          <>
            <button type="button" className={BTN} title="Zoom out" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>
              <ZoomOut size={17} />
            </button>
            <button type="button" className={BTN} title="Zoom in" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>
              <ZoomIn size={17} />
            </button>
          </>
        )}
        {download}
        <button ref={closeRef} type="button" className={BTN} title="Close (Esc)" aria-label="Close" onClick={onClose}>
          <X size={19} />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 px-4 pb-4 sm:px-14">
        <div className="flex h-full w-full overflow-auto">
          {error ? (
            <div className="m-auto rounded-xl bg-white p-6 text-center text-[13px] text-red-700" onClick={(e) => e.stopPropagation()}>
              {error}
            </div>
          ) : !blobUrl ? (
            <Loader2 className="m-auto h-9 w-9 animate-spin text-white" />
          ) : isImage ? (
            <img
              src={blobUrl}
              alt={file.name}
              onClick={(e) => e.stopPropagation()}
              className="vp-zoom m-auto rounded-lg bg-white"
              style={zoom === 1 ? { maxWidth: "100%", maxHeight: "100%" } : { width: `${zoom * 100}%`, maxWidth: "none" }}
            />
          ) : isPdf ? (
            <iframe
              title={file.name}
              src={blobUrl}
              onClick={(e) => e.stopPropagation()}
              className="vp-zoom m-auto h-full w-full max-w-[1000px] rounded-lg border-0 bg-white"
            />
          ) : (
            <div className="vp-zoom m-auto flex flex-col items-center gap-3 rounded-xl bg-white p-8 text-center" onClick={(e) => e.stopPropagation()}>
              <FileText className="h-10 w-10 text-gray-400" />
              <p className="m-0 text-[13px] text-gray-700">This file type can't be previewed here.</p>
              <a href={blobUrl} download={file.name} className="rounded-md bg-[#A8000A] px-4 py-2 text-[12px] font-semibold text-white">
                Download file
              </a>
            </div>
          )}
        </div>
        {many && (
          <>
            <button
              type="button"
              aria-label="Previous file"
              className={`${BTN} absolute left-3 top-1/2 -translate-y-1/2 bg-black/40`}
              onClick={(e) => {
                e.stopPropagation();
                onIndexChange((index - 1 + files.length) % files.length);
              }}
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              aria-label="Next file"
              className={`${BTN} absolute right-3 top-1/2 -translate-y-1/2 bg-black/40`}
              onClick={(e) => {
                e.stopPropagation();
                onIndexChange((index + 1) % files.length);
              }}
            >
              <ChevronRight size={20} />
            </button>
          </>
        )}
      </div>
    </div>,
    document.body
  );
};
