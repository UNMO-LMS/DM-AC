import React, { useEffect, useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { fetchAuthenticatedBlobUrl } from "../../lib/fetchAuthenticatedBlob";

interface Props {
  url: string;
  title: string;
  zoom?: number;
  onZoomChange?: (updater: (prev: number) => number) => void;
  /** When true, mouse wheel zooms without Ctrl/Cmd (inline attachment preview). */
  wheelZoom?: boolean;
  className?: string;
  frameStyle?: React.CSSProperties;
}

/** Fetch PDF with session cookies and render via blob URL. */
export const PdfBlobViewer: React.FC<Props> = ({
  url,
  title,
  zoom = 1,
  onZoomChange,
  wheelZoom = false,
  className = "",
  frameStyle = {},
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let revoke = () => {};

    setLoading(true);
    setError(null);
    setBlobUrl(null);

    (async () => {
      try {
        const result = await fetchAuthenticatedBlobUrl(url.split("#")[0]);
        revoke = result.revoke;
        if (!cancelled) setBlobUrl(result.objectUrl);
      } catch (err: any) {
        if (!cancelled) setError(err?.message || "Failed to load PDF");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      revoke();
    };
  }, [url]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!onZoomChange) return;
    const z = Math.max(0.5, Math.min(3.5, Number(zoom) || 1));
    const zoomGesture = wheelZoom || e.ctrlKey || e.metaKey || e.altKey;
    if (!zoomGesture) {
      if (wheelZoom && z > 1.02) return;
      return;
    }
    if (Math.abs(e.deltaY) < 0.5) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    onZoomChange((prev) => Math.min(3.5, Math.max(0.5, Math.round((prev + delta) * 100) / 100)));
  };

  if (loading) {
    return (
      <div className={`flex items-center justify-center h-full min-h-[260px] ${className}`}>
        <Loader2 className="w-8 h-8 text-[#A00000] animate-spin" />
      </div>
    );
  }

  if (error || !blobUrl) {
    return (
      <div className={`flex flex-col items-center justify-center gap-3 p-6 text-center h-full min-h-[260px] ${className}`}>
        <FileText className="w-10 h-10 text-gray-300" />
        <p className="text-sm font-semibold text-gray-800">{title}</p>
        <p className="text-sm text-red-600 max-w-md">{error || "PDF unavailable"}</p>
        <p className="text-xs text-gray-500 max-w-md">
          The file path is saved on the item but the file may be missing on the server. Re-upload it from the item
          Documents section.
        </p>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="px-4 py-2 rounded-lg bg-[#A00000] text-white text-xs font-semibold"
        >
          Try opening link
        </a>
      </div>
    );
  }

  // Transform-scale so built-in PDF viewers actually zoom (width% alone is ignored).
  const z = Math.max(0.5, Math.min(3.5, Number(zoom) || 1));
  const baseMinH = Number((frameStyle as any)?.minHeight) || 520;

  return (
    <div
      data-attachment-preview-scroll
      onWheel={handleWheel}
      className={`overflow-auto p-1 w-full h-full relative ${className}`}
    >
      <div
        className="relative mx-auto transition-all duration-100"
        style={{
          width: `${Math.round(100 * z)}%`,
          height: Math.round(baseMinH * z),
          minHeight: Math.round(baseMinH * z),
        }}
      >
        <iframe
          title={title}
          src={`${blobUrl}#toolbar=0&navpanes=0`}
          className="border-0 bg-white rounded-xl shadow-md block"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: `${100 / z}%`,
            height: `${100 / z}%`,
            minHeight: baseMinH,
            transform: `scale(${z})`,
            transformOrigin: "top left",
            ...frameStyle,
          }}
        />
      </div>
    </div>
  );
};
