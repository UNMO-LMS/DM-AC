import React, { useEffect, useState } from "react";
import { ImageOff, Loader2 } from "lucide-react";
import { fetchAuthenticatedBlobUrl } from "../../lib/fetchAuthenticatedBlob";

interface Props {
  url: string;
  title: string;
  zoom?: number;
  onZoomChange?: (updater: (prev: number) => number) => void;
  className?: string;
  fit?: "contain" | "cover";
  /** Small tile (job row, catalog list) — no scroll/zoom chrome. */
  compact?: boolean;
}

/** PNG/JPG and other images via authenticated API or static /uploads path. */
export const AuthenticatedImagePreview: React.FC<Props> = ({
  url,
  title,
  zoom = 1,
  onZoomChange,
  className = "",
  fit = "contain",
  compact = false,
}) => {
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let revoke = () => {};

    setLoading(true);
    setError(null);
    setImgFailed(false);
    setSrc(null);

    (async () => {
      try {
        const result = await fetchAuthenticatedBlobUrl(url.split("#")[0]);
        revoke = result.revoke;
        if (!cancelled) setSrc(result.objectUrl);
      } catch (err: any) {
        if (!cancelled) setError(err?.message || "Failed to load image");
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
    if (e.ctrlKey || e.metaKey || e.altKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      onZoomChange((z) => Math.min(3.5, Math.max(0.5, Math.round((z + delta) * 100) / 100)));
    }
  };

  if (loading) {
    if (compact) {
      return (
        <div className={`flex items-center justify-center h-full w-full min-h-0 ${className}`}>
          <Loader2 className="w-5 h-5 text-[#A00000] animate-spin" />
        </div>
      );
    }
    return (
      <div className={`flex items-center justify-center h-full min-h-[200px] ${className}`}>
        <Loader2 className="w-8 h-8 text-[#A00000] animate-spin" />
      </div>
    );
  }

  if (error || !src || imgFailed) {
    if (compact) {
      return (
        <div className={`flex items-center justify-center h-full w-full min-h-0 bg-[#ececee] ${className}`}>
          <ImageOff className="w-7 h-7 text-gray-400 stroke-[1.5]" />
        </div>
      );
    }
    return (
      <div className={`flex flex-col items-center justify-center gap-3 p-6 text-center h-full min-h-[260px] ${className}`}>
        <div className="w-16 h-16 rounded-2xl bg-gray-100/90 border border-gray-200 flex items-center justify-center text-gray-400 shadow-2xs">
          <ImageOff className="w-8 h-8 stroke-[1.5]" />
        </div>
        <div>
          <p className="text-sm font-bold text-gray-800 truncate max-w-sm">{title}</p>
          <p className="text-xs text-gray-400 mt-1 max-w-sm">
            Image preview unavailable on server. Select a technical PDF drawing or CAD file from the attachments.
          </p>
        </div>
      </div>
    );
  }

  const objectFit = fit === "cover" ? "object-cover" : "object-contain";

  if (compact) {
    return (
      <img
        src={src}
        alt={title}
        onError={() => setImgFailed(true)}
        className={`block h-full w-full ${objectFit} ${className}`.trim()}
        draggable={false}
      />
    );
  }

  const z = Math.max(0.5, Math.min(3.5, Number(zoom) || 1));
  const baseMaxH = 520;

  return (
    <div
      data-attachment-preview-scroll
      onWheel={handleWheel}
      className={`overflow-auto p-2 h-full w-full ${className}`}
    >
      <div
        className="mx-auto flex justify-center transition-all duration-100"
        style={{
          width: "100%",
          minHeight: Math.round(baseMaxH * z),
          paddingBottom: z > 1 ? Math.round(baseMaxH * (z - 1)) : 0,
        }}
      >
        <img
          src={src}
          alt={title}
          onError={() => setImgFailed(true)}
          className={`rounded-xl bg-white shadow-xs ${objectFit}`}
          style={{
            width: "auto",
            maxWidth: "100%",
            maxHeight: baseMaxH,
            height: "auto",
            transform: `scale(${z})`,
            transformOrigin: "top center",
          }}
          draggable={false}
        />
      </div>
    </div>
  );
};
