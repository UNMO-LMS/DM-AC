import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useMemo, useRef, useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { FileText } from "lucide-react";
import { normalizeUploadPath } from "../../lib/itemDetailUtils";
import { PdfThumbnail } from "./PdfThumbnail";
import { PdfBlobViewer } from "./PdfBlobViewer";
import { AuthenticatedImagePreview } from "./AuthenticatedImagePreview";
import { isSpreadsheetPath } from "../../lib/transactionAttachmentTypes";

interface AttachmentPreviewProps {
    path?: string | null;
    name?: string | null;
    className?: string;
    thumbnailClassName?: string;
    popupClassName?: string;
    showName?: boolean;
    showHoverPreview?: boolean;
    compact?: boolean;
    /** When false, parent handles open — avoids nested click handlers on file rows. */
    interactive?: boolean;
    /** Opens this URL on click instead of the attachment path (e.g. item detail page). */
    openHref?: string | null;
    /** Mouse wheel zoom in hover popup for PDFs and images. */
    popupZoom?: boolean;
    /** When the storage path lacks .pdf but the catalog cover is a PDF drawing. */
    treatAsPdf?: boolean;
}

const isImagePath = (value: string, nameVal?: string | null) => {
    if (/\.(png|jpe?g|gif|webp|bmp|svg)(?:\?.*)?$/i.test(value || "")) return true;
    if (nameVal && /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(nameVal)) return true;
    return false;
};
const isPdfPath = (value: string, nameVal?: string | null) => {
    if (/\.pdf(?:[?#].*)?$/i.test(value || "")) return true;
    if (nameVal && /\.pdf$/i.test(nameVal)) return true;
    return false;
};

const clampZoom = (z: number) => Math.min(3.5, Math.max(0.5, Math.round(z * 100) / 100));

export const AttachmentPreview: React.FC<AttachmentPreviewProps> = ({
    path,
    name,
    className = "",
    thumbnailClassName = "",
    popupClassName = "",
    showName = true,
    showHoverPreview = true,
    compact = false,
    interactive = true,
    openHref = null,
    popupZoom = false,
    treatAsPdf = false,
}) => {
    const [hovered, setHovered] = useState(false);
    const [popupHovered, setPopupHovered] = useState(false);
    const [popupZoomLevel, setPopupZoomLevel] = useState(1);
    const [popupPosition, setPopupPosition] = useState<{
        left: number;
        top?: number;
        bottom?: number;
        width: number;
        maxHeight: number;
        placement: "top" | "bottom";
    } | null>(null);
    const wrapperRef = useRef<HTMLDivElement | null>(null);
    const popupRef = useRef<HTMLDivElement | null>(null);
    const previewScrollRef = useRef<HTMLDivElement | null>(null);
    const hideTimerRef = useRef<number | null>(null);
    const panSessionRef = useRef<{
        x: number;
        y: number;
        sl: number;
        st: number;
        scrollEl: HTMLElement;
    } | null>(null);
    const [isPanning, setIsPanning] = useState(false);
    const resolvedPath = useMemo(() => normalizeUploadPath(path), [path]);

    const clearHideTimer = () => {
        if (hideTimerRef.current !== null) {
            window.clearTimeout(hideTimerRef.current);
            hideTimerRef.current = null;
        }
    };

    const scheduleHide = () => {
        clearHideTimer();
        hideTimerRef.current = window.setTimeout(() => {
            setHovered(false);
            setPopupHovered(false);
            hideTimerRef.current = null;
        }, 180);
    };

    const label = useMemo(() => {
        if (!name) {
            return resolvedPath?.split("/").pop() || "Attachment";
        }
        return name;
    }, [name, resolvedPath]);

    const kind = useMemo(() => {
        if (!resolvedPath && !name) return "file";
        if (treatAsPdf) return "pdf";
        if (isImagePath(resolvedPath || "", name)) return "image";
        if (isPdfPath(resolvedPath || "", name)) return "pdf";
        if (isSpreadsheetPath(resolvedPath || "", name)) return "spreadsheet";
        return "file";
    }, [resolvedPath, name, treatAsPdf]);

    const popupVisible = showHoverPreview && (hovered || popupHovered);
    const isLocalObjectPreview =
        Boolean(resolvedPath?.startsWith("blob:")) || Boolean(resolvedPath?.startsWith("data:"));
    const zoomEnabled = popupZoom && (kind === "pdf" || kind === "image");

    useEffect(() => {
        if (!popupVisible) setPopupZoomLevel(1);
    }, [popupVisible]);

    useEffect(() => {
        if (!(hovered || popupHovered)) return;
        const updatePosition = () => {
            const rect = wrapperRef.current?.getBoundingClientRect();
            if (!rect) return;
            const maxPopupWidth = window.innerWidth < 640 ? window.innerWidth - 32 : 360;
            const width = Math.min(maxPopupWidth, Math.max(rect.width * 1.4, 260));
            const preferredLeft = rect.left;
            const left = Math.max(8, Math.min(preferredLeft, window.innerWidth - width - 8));

            const spaceBelow = window.innerHeight - rect.bottom - 16;
            const spaceAbove = rect.top - 16;
            const estimatedHeight = kind === "pdf" ? 320 : 220;

            if (spaceBelow < estimatedHeight && spaceAbove > spaceBelow) {
                const maxHeight = Math.max(160, Math.min(spaceAbove, Math.round(window.innerHeight * 0.6)));
                const bottom = window.innerHeight - rect.top + 8;
                setPopupPosition({
                    left,
                    bottom,
                    width,
                    maxHeight,
                    placement: "top",
                });
            } else {
                const maxHeight = Math.max(160, Math.min(spaceBelow, Math.round(window.innerHeight * 0.6)));
                const top = Math.max(8, rect.bottom + 8);
                setPopupPosition({
                    left,
                    top,
                    width,
                    maxHeight,
                    placement: "bottom",
                });
            }
        };
        updatePosition();
        window.addEventListener("resize", updatePosition);
        window.addEventListener("scroll", updatePosition, true);
        return () => {
            window.removeEventListener("resize", updatePosition);
            window.removeEventListener("scroll", updatePosition, true);
        };
    }, [hovered, popupHovered, kind]);

    const resolvePreviewScrollEl = (target: EventTarget | null) =>
        ((target as HTMLElement | null)?.closest?.("[data-attachment-preview-scroll]") as HTMLElement | null) ||
        previewScrollRef.current;

    useEffect(() => {
        const el = popupRef.current;
        if (!el || !popupVisible || !zoomEnabled) return;

        const onWheel = (e: WheelEvent) => {
            const scrollEl = resolvePreviewScrollEl(e.target);
            const zoomed = popupZoomLevel > 1.02;
            const zoomGesture = e.ctrlKey || e.metaKey || !zoomed;

            if (!zoomGesture && scrollEl) {
                e.preventDefault();
                e.stopPropagation();
                scrollEl.scrollLeft += e.deltaX;
                scrollEl.scrollTop += e.deltaY;
                return;
            }

            if (Math.abs(e.deltaY) < 0.5) return;

            e.preventDefault();
            e.stopPropagation();
            const step = e.deltaY < 0 ? 0.12 : -0.12;
            setPopupZoomLevel((z) => clampZoom(z + step));
        };

        el.addEventListener("wheel", onWheel, { passive: false });
        return () => el.removeEventListener("wheel", onWheel);
    }, [popupVisible, zoomEnabled, popupPosition?.left, popupZoomLevel]);

    useEffect(() => {
        if (!isPanning) return;

        const onMove = (e: MouseEvent) => {
            const session = panSessionRef.current;
            if (!session) return;
            session.scrollEl.scrollLeft = session.sl - (e.clientX - session.x);
            session.scrollEl.scrollTop = session.st - (e.clientY - session.y);
        };

        const onUp = () => {
            panSessionRef.current = null;
            setIsPanning(false);
        };

        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
        return () => {
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
        };
    }, [isPanning]);

    useEffect(() => {
        const popup = popupRef.current;
        if (!popup || !popupVisible || !zoomEnabled) return;

        const onMouseDown = (e: MouseEvent) => {
            if (popupZoomLevel <= 1.02 || e.button !== 0) return;
            const scrollEl = resolvePreviewScrollEl(e.target);
            if (!scrollEl || !popup.contains(scrollEl)) return;
            e.preventDefault();
            panSessionRef.current = {
                x: e.clientX,
                y: e.clientY,
                sl: scrollEl.scrollLeft,
                st: scrollEl.scrollTop,
                scrollEl,
            };
            setIsPanning(true);
        };

        popup.addEventListener("mousedown", onMouseDown);
        return () => popup.removeEventListener("mousedown", onMouseDown);
    }, [popupVisible, zoomEnabled, popupZoomLevel]);

    const previewScrollClassName = `h-full w-full ${popupZoomLevel > 1.02 ? (isPanning ? "cursor-grabbing" : "cursor-grab") : ""}`;

    if (!resolvedPath) return null;

    const openAttachment = () => {
        if (openHref) {
            const target =
                openHref.startsWith("http") || openHref.startsWith("/")
                    ? openHref.startsWith("/")
                        ? `${window.location.origin}${openHref}`
                        : openHref
                    : `${window.location.origin}/${openHref}`;
            window.open(target, "_blank", "noopener,noreferrer");
            return;
        }
        if (!resolvedPath) return;
        openAttachmentWindow(resolvedPath, label);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openAttachment();
        }
    };

    const setZoomFromViewer = useCallback((updater: (prev: number) => number) => {
        setPopupZoomLevel((z) => clampZoom(updater(z)));
    }, []);

    const popupBodyHeight = popupPosition ? Math.max(120, popupPosition.maxHeight - (zoomEnabled ? 36 : 16)) : 200;

    return (
        <>
            <div
                ref={wrapperRef}
                role={interactive ? "button" : undefined}
                tabIndex={interactive ? 0 : undefined}
                onClick={
                    interactive
                        ? (e) => {
                              e.stopPropagation();
                              openAttachment();
                          }
                        : undefined
                }
                onKeyDown={interactive ? handleKeyDown : undefined}
                title={interactive ? `Open ${label}` : undefined}
                className={`group relative inline-flex items-center gap-2 text-left rounded-lg transition-colors ${
                    interactive ? "cursor-pointer hover:bg-gray-50/80" : ""
                } ${className}`.trim()}
                onMouseLeave={scheduleHide}
                onMouseEnter={() => {
                    clearHideTimer();
                    setHovered(true);
                }}
            >
                <div
                    className={`relative flex items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-100 shrink-0 pointer-events-none ${
                        thumbnailClassName || (compact ? "h-9 w-9" : "h-10 w-10")
                    }`.trim()}
                >
                    {kind === "image" ? (
                        <img src={resolvedPath} alt={label} className="h-full w-full object-contain" />
                    ) : kind === "pdf" ? (
                        <div className="w-full h-full bg-white overflow-hidden">
                            <PdfThumbnail url={resolvedPath} width={compact ? 72 : 120} height={compact ? 72 : 120} className="rounded-md" />
                        </div>
                    ) : kind === "spreadsheet" ? (
                        <FileText className="h-4 w-4 text-emerald-600" />
                    ) : (
                        <FileText className="h-4 w-4 text-gray-500" />
                    )}
                    <span
                        className={`absolute inset-0 flex items-center justify-center bg-black/20 text-[10px] font-semibold text-white opacity-0 transition-opacity ${
                            interactive ? "group-hover:opacity-100" : "[.group:hover_&]:opacity-100"
                        }`}
                    >
                        Open
                    </span>
                </div>
                {showName && (
                    <span className="attachment-label min-w-0 flex-1 truncate text-sm font-medium text-gray-700 group-hover:text-[#A00000] group-hover:underline underline-offset-2">
                        {label}
                    </span>
                )}
            </div>
            {popupVisible && popupPosition &&
                createPortal(
                    <div
                        ref={popupRef}
                        className={`fixed z-[100] rounded-xl border border-gray-200 bg-white p-2 shadow-2xl ${popupClassName}`.trim()}
                        style={{
                            left: popupPosition.left,
                            top: popupPosition.top,
                            bottom: popupPosition.bottom,
                            width: popupPosition.width,
                            maxHeight: popupPosition.maxHeight,
                            overflow: "hidden",
                        }}
                        onMouseEnter={() => {
                            clearHideTimer();
                            setPopupHovered(true);
                        }}
                        onMouseLeave={scheduleHide}
                    >
                        {zoomEnabled && (
                            <div className="flex items-center justify-between gap-2 px-1 pb-1.5 text-[10px] font-medium text-gray-500">
                                <span className="min-w-0">
                                    {popupZoomLevel > 1.02
                                        ? "Scroll or drag to pan · Ctrl+scroll to zoom"
                                        : "Scroll to zoom"}
                                </span>
                                <span className="tabular-nums shrink-0">{Math.round(popupZoomLevel * 100)}%</span>
                            </div>
                        )}
                        {kind === "image" ? (
                            zoomEnabled ? (
                                isLocalObjectPreview ? (
                                    <div
                                        ref={previewScrollRef}
                                        data-attachment-preview-scroll
                                        className={previewScrollClassName}
                                        style={{ height: popupBodyHeight, overflow: "auto" }}
                                    >
                                        <div
                                            className="mx-auto flex justify-center items-center p-2 min-h-full transition-transform duration-100"
                                            style={{
                                                width: `${Math.round(100 * popupZoomLevel)}%`,
                                                minWidth: popupZoomLevel > 1 ? `${Math.round(100 * popupZoomLevel)}%` : "100%",
                                            }}
                                        >
                                            <img
                                                src={resolvedPath}
                                                alt={label}
                                                draggable={false}
                                                className="rounded-xl bg-white shadow-xs max-h-[520px] object-contain pointer-events-none select-none"
                                                style={{ width: "auto", maxWidth: "100%", height: "auto" }}
                                            />
                                        </div>
                                    </div>
                                ) : (
                                    <div
                                        style={{ height: popupBodyHeight }}
                                        className={`h-full w-full overflow-hidden ${previewScrollClassName}`}
                                    >
                                        <AuthenticatedImagePreview
                                            url={resolvedPath}
                                            title={label}
                                            zoom={popupZoomLevel}
                                            onZoomChange={setZoomFromViewer}
                                            className="h-full w-full"
                                        />
                                    </div>
                                )
                            ) : (
                                <img
                                    src={resolvedPath}
                                    alt={label}
                                    className="w-full h-auto rounded-lg object-contain bg-gray-50"
                                    style={{ maxHeight: popupBodyHeight }}
                                />
                            )
                        ) : kind === "pdf" ? (
                            zoomEnabled ? (
                                isLocalObjectPreview ? (
                                    <div
                                        ref={previewScrollRef}
                                        data-attachment-preview-scroll
                                        className={`bg-white rounded-lg ${previewScrollClassName}`}
                                        style={{ height: popupBodyHeight, overflow: "auto" }}
                                    >
                                        <div
                                            className="mx-auto flex justify-center p-2 min-h-full"
                                            style={{
                                                width: `${Math.round(100 * popupZoomLevel)}%`,
                                                minWidth: popupZoomLevel > 1 ? `${Math.round(100 * popupZoomLevel)}%` : "100%",
                                            }}
                                        >
                                            <PdfThumbnail
                                                url={resolvedPath}
                                                width={Math.max(240, popupPosition.width - 24)}
                                                height={Math.max(200, popupBodyHeight - 16)}
                                                className="rounded-lg pointer-events-none select-none"
                                            />
                                        </div>
                                    </div>
                                ) : (
                                    <div
                                        style={{ height: popupBodyHeight }}
                                        className={`h-full w-full overflow-hidden bg-white rounded-lg ${previewScrollClassName}`}
                                    >
                                        <PdfBlobViewer
                                            url={resolvedPath}
                                            title={label}
                                            zoom={popupZoomLevel}
                                            onZoomChange={setZoomFromViewer}
                                            className="h-full w-full"
                                            frameStyle={{ minHeight: Math.min(280, popupBodyHeight) }}
                                        />
                                    </div>
                                )
                            ) : (
                                <div
                                    style={{
                                        width: "100%",
                                        height: popupBodyHeight,
                                        overflow: "hidden",
                                        borderRadius: 8,
                                        background: "#fff",
                                    }}
                                >
                                    <PdfThumbnail
                                        url={resolvedPath}
                                        width={Math.max(220, popupPosition.width - 16)}
                                        height={popupBodyHeight}
                                        className="rounded-lg"
                                    />
                                </div>
                            )
                        ) : (
                            <button
                                type="button"
                                onClick={openAttachment}
                                className="flex w-full flex-col items-center justify-center gap-2 rounded-lg bg-gray-50 px-4 py-6 text-center hover:bg-gray-100"
                                style={{ minHeight: Math.min(180, popupBodyHeight) }}
                            >
                                <FileText className={`h-8 w-8 ${kind === "spreadsheet" ? "text-emerald-600" : "text-gray-500"}`} />
                                <p className="text-sm font-semibold text-gray-800 truncate max-w-full">{label}</p>
                                <p className="text-xs text-gray-500">Click to open or download</p>
                            </button>
                        )}
                    </div>,
                    document.body
                )}
        </>
    );
};
