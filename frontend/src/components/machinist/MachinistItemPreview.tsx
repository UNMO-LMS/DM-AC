import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Boxes,
  FileText,
  Maximize2,
  Minimize2,
  RotateCcw,
  Star,
  ZoomIn,
  ZoomOut,
  Layers,
} from "lucide-react";
import { CadStepViewer } from "../cad/CadStepViewer";
import { PdfBlobViewer } from "../shared/PdfBlobViewer";
import { AuthenticatedImagePreview } from "../shared/AuthenticatedImagePreview";
import { AuthenticatedThumb } from "../shared/AuthenticatedThumb";
import { PdfThumbnail } from "../shared/PdfThumbnail";
import type { CadModel } from "../../types/cad.types";
import {
  resolveItemPrimaryName,
  resolveItemSecondaryDescription,
  type CatalogLike,
} from "../../lib/catalogItemDisplay";

export type MachinistPreviewAttachment = {
  id: number | string;
  key?: string;
  source?: string;
  fileName: string;
  filePath?: string;
  fileType?: string;
  rawUrl?: string;
  thumbUrl?: string | null;
  previewKind?: string;
  isPrimary?: boolean;
};

interface Props {
  imageUrl?: string | null;
  attachments?: MachinistPreviewAttachment[];
  primaryKey?: string | null;
  catalogItemId?: number | null;
  /** Catalog + line fields for Name / Description footer (see catalogItemDisplay). */
  catalogDisplay?: CatalogLike | null;
  className?: string;
}

function kindOf(att: MachinistPreviewAttachment): "image" | "pdf" | "step" | "file" {
  if (att.previewKind === "step" || att.previewKind === "pdf" || att.previewKind === "image") {
    return att.previewKind;
  }
  const name = `${att.fileType || ""} ${att.fileName || ""} ${att.filePath || ""} ${att.rawUrl || ""}`.toLowerCase();
  if (
    name.includes("step") ||
    name.includes("stp") ||
    /\.(step|stp)$/i.test(att.fileName || "") ||
    /\.(step|stp)$/i.test(att.filePath || "")
  )
    return "step";
  if (name.includes("pdf") || /\.(pdf)$/i.test(att.fileName || "")) return "pdf";
  if (/\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(att.fileName || "") || name.startsWith("image/")) {
    return "image";
  }
  return "file";
}

export const MachinistItemPreview: React.FC<Props> = ({
  imageUrl,
  attachments = [],
  primaryKey = null,
  catalogItemId = null,
  catalogDisplay = null,
  className = "",
}) => {
  const previewName = useMemo(() => resolveItemPrimaryName(catalogDisplay), [catalogDisplay]);
  const previewDescription = useMemo(
    () => resolveItemSecondaryDescription(catalogDisplay),
    [catalogDisplay]
  );

  const sources = useMemo(() => {
    const list: Array<{
      key: string;
      label: string;
      url: string;
      kind: "image" | "pdf" | "step" | "file";
      id?: number;
      thumbUrl?: string | null;
      isPrimary?: boolean;
    }> = [];

    for (const att of attachments) {
      if (!att.rawUrl && !att.filePath) continue;
      const url = att.rawUrl || att.filePath || "";
      const key = att.key || `att-${att.id}`;
      list.push({
        key,
        label: att.fileName || `Attachment ${att.id}`,
        url,
        kind: kindOf(att),
        id: typeof att.id === "number" && att.id > 0 ? att.id : undefined,
        thumbUrl: att.thumbUrl,
        isPrimary: att.isPrimary || att.key === primaryKey,
      });
    }

    // If an item cover image is provided, ensure it is represented in sources
    if (imageUrl) {
      const cleanImg = imageUrl.startsWith("http") || imageUrl.startsWith("/") ? imageUrl : `/${imageUrl}`;
      const imgNorm = cleanImg.toLowerCase().replace(/\\/g, "/");
      const alreadyHas = list.some((s) => {
        const sUrl = (s.url || "").toLowerCase().replace(/\\/g, "/");
        return sUrl === imgNorm || sUrl.endsWith(imgNorm) || imgNorm.endsWith(sUrl);
      });
      if (!alreadyHas) {
        list.unshift({
          key: "item-photo",
          label: "Cover Image",
          url: cleanImg,
          kind: "image",
          thumbUrl: cleanImg,
          isPrimary: !primaryKey && !list.some((s) => s.isPrimary),
        });
      }
    }
    return list;
  }, [imageUrl, attachments, primaryKey]);

  const initialKey = useMemo(() => {
    // 1. Match explicit primaryKey
    if (primaryKey) {
      const byKey = sources.find((s) => s.key === primaryKey);
      if (byKey) return byKey.key;
    }
    // 2. Match explicit isPrimary
    const primary = sources.find((s) => s.isPrimary);
    if (primary) return primary.key;

    // 3. Match current imageUrl if present in sources
    if (imageUrl) {
      const cleanImg = (imageUrl.startsWith("http") || imageUrl.startsWith("/") ? imageUrl : `/${imageUrl}`).toLowerCase().replace(/\\/g, "/");
      const matchedCover = sources.find((s) => {
        const sUrl = (s.url || "").toLowerCase().replace(/\\/g, "/");
        return sUrl === cleanImg || sUrl.endsWith(cleanImg) || cleanImg.endsWith(sUrl);
      });
      if (matchedCover) return matchedCover.key;
    }

    // 4. Prefer first PDF drawing or 3D STEP model
    const firstDoc = sources.find((s) => s.kind === "pdf" || s.kind === "step");
    if (firstDoc) return firstDoc.key;

    // 5. Fallback to first available source
    return sources[0]?.key || null;
  }, [sources, primaryKey, imageUrl]);

  const [previewKey, setPreviewKey] = useState<string | null>(initialKey);
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    setPreviewKey(initialKey);
    setZoom(1);
  }, [initialKey]);

  const toggleFullScreen = async () => {
    try {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
        setIsFullscreen(true);
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        }
        setIsFullscreen(false);
      }
    } catch (e) {
      console.error("Fullscreen error:", e);
      setIsFullscreen((prev) => !prev);
    }
  };

  useEffect(() => {
    const handleFSChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFSChange);
    return () => document.removeEventListener("fullscreenchange", handleFSChange);
  }, []);

  // Keyboard shortcut to close fullscreen
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isFullscreen) {
        void toggleFullScreen();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFullscreen]);

  const active = sources.find((s) => s.key === previewKey) || sources[0] || null;

  const cadModel: CadModel | null =
    active?.kind === "step" && active.url
      ? {
          id: typeof active.id === "number" ? active.id : 1,
          itemId: catalogItemId || 1,
          fileName: active.label,
          rawUrl: active.url,
          thumbnailUrl: active.thumbUrl || null,
        }
      : null;

  const showDocZoom = active?.kind === "pdf" || active?.kind === "image";

  const renderActiveViewer = () => {
    if (!active) {
      return (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-400 gap-3">
          <Boxes className="w-16 h-16 stroke-[1.5] text-gray-300" />
          <p className="text-sm font-medium text-gray-400">No drawing or attachment preview available</p>
        </div>
      );
    }

    if (active.kind === "step" && cadModel) {
      return <CadStepViewer itemId={cadModel.itemId} model={cadModel} className="h-full w-full" readOnly />;
    }

    if (active.kind === "pdf") {
      return (
        <PdfBlobViewer
          url={active.url.split("#")[0]}
          title={active.label}
          zoom={zoom}
          onZoomChange={setZoom}
          className="h-full w-full"
        />
      );
    }

    if (active.kind === "image") {
      return (
        <AuthenticatedImagePreview
          url={active.url}
          title={active.label}
          zoom={zoom}
          onZoomChange={setZoom}
          className="h-full w-full"
        />
      );
    }

    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
        <FileText className="w-14 h-14 text-gray-300" />
        <p className="text-base font-semibold text-gray-700 truncate max-w-md">{active.label}</p>
        <a
          href={active.url}
          target="_blank"
          rel="noopener noreferrer"
          className="px-5 py-2.5 rounded-xl bg-[#A00000] text-white text-xs font-bold hover:bg-[#800000] shadow-sm transition-all"
        >
          Open attachment
        </a>
      </div>
    );
  };

  return (
    <>
      <div className={`bg-white rounded-2xl border-2 border-gray-200 shadow-sm p-5 flex flex-col ${className}`}>
        {/* Header toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-gray-100">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-gray-900">Make Item Preview</h3>
              {sources.length > 1 && (
                <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[11px] font-semibold flex items-center gap-1">
                  <Layers className="w-3 h-3 text-gray-500" /> {sources.length} Attachments
                </span>
              )}
            </div>
            {active && (
              <p className="text-xs text-gray-500 truncate mt-0.5 font-medium">
                {active.label}
                {active.isPrimary ? " · Primary Drawing" : ""}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {showDocZoom && (
              <div className="flex items-center gap-1 bg-gray-50 border border-gray-200 rounded-xl p-1 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))}
                  className="h-7 w-7 rounded-lg text-gray-600 hover:bg-white hover:text-gray-900 inline-flex items-center justify-center transition-all"
                  title="Zoom out (or scroll wheel)"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="min-w-[3rem] px-1.5 h-7 rounded-lg text-[11px] font-bold text-gray-700 hover:bg-white transition-all"
                  title="Reset 100%"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3.5, Math.round((z + 0.25) * 100) / 100))}
                  className="h-7 w-7 rounded-lg text-gray-600 hover:bg-white hover:text-gray-900 inline-flex items-center justify-center transition-all"
                  title="Zoom in (or scroll wheel)"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="h-7 w-7 rounded-lg text-gray-500 hover:bg-white hover:text-gray-900 inline-flex items-center justify-center transition-all"
                  title="Reset Zoom"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void toggleFullScreen()}
              className="h-9 px-3 rounded-xl bg-gray-100 border border-gray-200 text-gray-700 hover:bg-gray-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-all"
              title="Full screen view for shop floor"
            >
              <Maximize2 className="w-4 h-4 text-gray-700" />
              <span className="hidden sm:inline">Fullscreen</span>
            </button>
          </div>
        </div>

        {/* Main Preview Area + Bottom Thumbnails */}
        <div className="flex flex-col gap-3.5 flex-1 w-full">
          {/* Main Visual Display (Full Width) */}
          <div className="w-full h-[560px] sm:h-[620px] xl:h-[680px] rounded-2xl bg-gradient-to-b from-gray-50 to-gray-100/60 border border-gray-200/80 overflow-hidden relative shadow-inner flex items-center justify-center p-2">
            {renderActiveViewer()}

            {active?.isPrimary && active.kind !== "step" && (
              <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#A00000] text-white text-[11px] font-bold shadow-sm z-10">
                <Star className="w-3.5 h-3.5 fill-current" /> Primary Drawing
              </span>
            )}
          </div>

          {/* Bottom Thumbnail Selector Row */}
          {sources.length > 0 && (
            <div className="w-full flex items-center gap-3 overflow-x-auto custom-scrollbar pt-1 pb-1">
              {sources.map((src) => {
                const selected = src.key === active?.key;
                const isPrimary = src.isPrimary;
                return (
                  <button
                    key={src.key}
                    type="button"
                    onClick={() => {
                      setPreviewKey(src.key);
                      setZoom(1);
                    }}
                    className={`relative shrink-0 w-48 sm:w-56 rounded-xl border p-2 text-left transition-all flex items-center gap-3 cursor-pointer ${
                      selected
                        ? "border-[#A00000] ring-2 ring-[#A00000]/20 bg-red-50/30 shadow-sm"
                        : "border-gray-200 bg-white hover:border-gray-300 hover:shadow-2xs"
                    }`}
                    title={src.label}
                  >
                    <div className="w-12 h-12 rounded-lg bg-gray-100 flex items-center justify-center overflow-hidden relative shrink-0 border border-gray-100">
                      {src.kind === "pdf" ? (
                        <PdfThumbnail url={src.url} height={60} className="w-full h-full object-cover" />
                      ) : src.kind === "image" || src.thumbUrl ? (
                        <AuthenticatedThumb
                          url={src.thumbUrl || src.url}
                          alt={src.label}
                          className="w-full h-full object-contain bg-white"
                        />
                      ) : src.kind === "step" ? (
                        <div className="flex flex-col items-center justify-center text-[#A00000]">
                          <Boxes className="w-5 h-5" />
                          <span className="text-[9px] font-bold mt-0.5">3D CAD</span>
                        </div>
                      ) : (
                        <FileText className="text-gray-400 w-5 h-5" />
                      )}

                      {isPrimary && (
                        <span className="absolute top-0.5 right-0.5 bg-[#A00000] text-white rounded p-0.5 shadow-xs">
                          <Star className="w-2 h-2 fill-current" />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-xs ${selected ? "font-bold text-[#A00000]" : "font-medium text-gray-800"}`}>
                        {src.label}
                      </p>
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mt-0.5">
                        {src.kind === "step" ? "3D STEP" : src.kind.toUpperCase()}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {(previewName || previewDescription) && (
            <div className="w-full pt-4 mt-1 border-t border-gray-100 space-y-3">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="text-sm font-bold text-[#A00000] shrink-0">Name:</span>
                <span className="text-sm font-medium text-gray-900">{previewName || "—"}</span>
              </div>
              <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
                <span className="text-sm font-bold text-[#A00000] shrink-0 pt-0.5">Description:</span>
                <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap flex-1 min-w-[12rem]">
                  {previewDescription || "—"}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Overlay Modal (Portaled directly to body to guarantee 100% viewport coverage) */}
      {isFullscreen && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[999999] w-screen h-screen bg-[#0A0E1A] p-4 sm:p-6 flex flex-col space-y-3 overflow-hidden">
          {/* Top fullscreen bar */}
          <div className="flex items-center justify-between text-white p-3.5 bg-[#131B2E] border border-white/15 rounded-2xl shrink-0 shadow-md">
            <div className="flex items-center gap-3">
              <span className="px-2.5 py-1 rounded-lg bg-[#A00000] text-white text-xs font-bold shadow-xs">
                {active?.kind === "step" ? "3D MODEL" : (active?.kind || "DRAWING").toUpperCase()}
              </span>
              <div>
                <h2 className="text-base font-bold text-white truncate max-w-xl">
                  {active?.label || "Drawing Preview"}
                </h2>
                <p className="text-xs text-white/60">Press ESC or click Exit Fullscreen to return</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {showDocZoom && (
                <div className="flex items-center gap-1 bg-white/10 border border-white/20 rounded-xl p-1">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))}
                    className="h-8 w-8 rounded-lg text-white/80 hover:bg-white/20 inline-flex items-center justify-center transition-colors"
                    title="Zoom out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom(1)}
                    className="min-w-[3.5rem] px-2 h-8 rounded-lg text-xs font-bold text-white hover:bg-white/20 transition-colors"
                  >
                    {Math.round(zoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(3.5, Math.round((z + 0.25) * 100) / 100))}
                    className="h-8 w-8 rounded-lg text-white/80 hover:bg-white/20 inline-flex items-center justify-center transition-colors"
                    title="Zoom in"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom(1)}
                    className="h-8 w-8 rounded-lg text-white/80 hover:bg-white/20 inline-flex items-center justify-center transition-colors"
                    title="Reset"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => void toggleFullScreen()}
                className="h-10 px-4 rounded-xl bg-[#A00000] hover:bg-[#850000] text-white font-bold text-xs inline-flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
              >
                <Minimize2 className="w-4 h-4" />
                <span>Exit Fullscreen</span>
              </button>
            </div>
          </div>

          {/* Fullscreen Main Viewer */}
          <div className="flex-1 w-full min-h-0 relative overflow-hidden rounded-2xl bg-black/70 border border-white/10 p-2 flex items-center justify-center shadow-2xl">
            {renderActiveViewer()}
          </div>

          {/* Bottom thumbnail bar in fullscreen */}
          {sources.length > 1 && (
            <div className="flex items-center justify-center gap-3 overflow-x-auto pt-2 shrink-0">
              {sources.map((src) => {
                const selected = src.key === active?.key;
                return (
                  <button
                    key={src.key}
                    type="button"
                    onClick={() => {
                      setPreviewKey(src.key);
                      setZoom(1);
                    }}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                      selected
                        ? "bg-[#A00000] text-white shadow-lg ring-2 ring-white/40"
                        : "bg-white/10 text-white/70 hover:bg-white/20 hover:text-white"
                    }`}
                  >
                    <span>{src.label}</span>
                    <span className="text-[10px] opacity-75 font-mono">
                      ({src.kind.toUpperCase()})
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>,
        document.body
      )}
    </>
  );
};
