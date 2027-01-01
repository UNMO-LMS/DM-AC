import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Paperclip, X } from "lucide-react";

export interface ViewerFile {
  name: string;
  url: string;
}

const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  txt: "text/plain",
  csv: "text/plain",
};

export function GrnAttachmentViewer({ files, start, onClose }: { files: ViewerFile[]; start: number; onClose: () => void }) {
  const [active, setActive] = useState(start);
  const [blobUrl, setBlobUrl] = useState("");
  const [error, setError] = useState(false);
  const file = files[active] ?? files[0];
  const type = TYPES[file.name.split(".").pop()?.toLowerCase() ?? ""];

  // Blob URL: server "download" header bheje tab bhi file yahin preview hoti hai
  useEffect(() => {
    let url = "";
    let cancelled = false;
    setBlobUrl("");
    setError(false);
    fetch(file.url, { credentials: "include" })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.blob();
      })
      .then((b) => {
        if (cancelled) return;
        url = URL.createObjectURL(type ? new Blob([b], { type }) : b);
        setBlobUrl(url);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file.url, type]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 p-3 sm:p-6"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div role="dialog" aria-modal="true" aria-label={file.name} className="flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <div className="flex items-end gap-1 bg-slate-200 px-2 pt-2">
          <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
            {files.map((f, i) => (
              <button
                key={f.url}
                type="button"
                onClick={() => setActive(i)}
                title={f.name}
                className={`flex max-w-[240px] shrink-0 items-center gap-2 rounded-t-lg px-3 py-2 text-xs font-semibold ${i === active ? "bg-white text-[#A00000]" : "text-slate-600 hover:bg-slate-100"}`}
              >
                <Paperclip className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{f.name}</span>
              </button>
            ))}
          </div>
          {blobUrl ? (
            <a href={blobUrl} download={file.name} title="Download" className="mb-1 rounded-lg p-2 text-slate-600 hover:bg-white">
              <Download className="h-4 w-4" />
            </a>
          ) : null}
          <button type="button" onClick={onClose} aria-label="Close" className="mb-1 rounded-lg p-2 text-slate-600 hover:bg-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center bg-slate-100">
          {error ? (
            <p className="text-sm text-red-600">File load nahi ho saki.</p>
          ) : !blobUrl ? (
            <p className="text-sm text-slate-500">Loading...</p>
          ) : !type ? (
            <a href={blobUrl} download={file.name} className="rounded-lg bg-[#A00000] px-4 py-2 text-sm font-semibold text-white">
              Preview available nahi, download karein
            </a>
          ) : type.startsWith("image/") ? (
            <img src={blobUrl} alt={file.name} className="max-h-full max-w-full object-contain" />
          ) : (
            <iframe src={blobUrl} title={file.name} className="h-full w-full border-0 bg-white" />
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}