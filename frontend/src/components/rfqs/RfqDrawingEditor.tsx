import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronUp,
  Circle,
  Italic,
  Maximize2,
  Minus,
  ZoomIn,
  ZoomOut,
  Pentagon,
  Redo2,
  Spline,
  Square,
  Type,
  Underline,
  Undo2,
  ArrowLeftRight,
} from "lucide-react";
import toast from "react-hot-toast";
import { SpotlightButton } from "../ui/button-2";
import { showConfirmModal } from "../ui/ConfirmModal";
import { api } from "../../lib/api";
import { fetchAuthenticatedArrayBuffer } from "../../lib/fetchAuthenticatedBlob";
import { normalizeUploadPath } from "../../lib/itemDetailUtils";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  isRasterDrawingPath,
  type RfqDrawShape,
  type RfqItemDrawing,
  type RfqPoint,
  type RfqShapeFill,
  type RfqTextAlign,
  type RfqTextBg,
} from "./rfqItemModel";
import {
  drawPolygonDraft,
  drawShapes,
  hitTestShapes,
  normalizeClosedShape,
  translateShape,
} from "./rfqDrawingCanvas";
import { applyMarksToPdf, markedPdfFileName, pdfFileFromBytes, renderAnnotationOverlay } from "./rfqPdfAnnotate";

if (typeof window !== "undefined" && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;
}

async function uploadDrawingFile(file: File): Promise<string> {
  const form = new FormData();
  form.append("entityType", "RFQ");
  form.append("file", file);
  const res = await api.post("/api/uploads", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  const path = res.data?.filePath || res.data?.path || null;
  if (!path) throw new Error("Marked drawing could not be saved.");
  return path;
}

type DrawTool = "text" | "rect" | "ellipse" | "line" | "arrow" | "polygon" | "freehand";

interface StyleState {
  fontFamily: string;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  align: RfqTextAlign;
  fill: RfqShapeFill;
  textBg: RfqTextBg;
  textBgColor: string;
}

const FILL_OPTIONS: { id: RfqShapeFill; label: string }[] = [
  { id: "none", label: "Outline" },
  { id: "highlight", label: "Highlight" },
  { id: "solid", label: "Solid" },
];

function canFillShape(type: string): boolean {
  return type === "rect" || type === "ellipse" || type === "polygon";
}

const FONTS = ["Poppins", "Inter", "Arial", "Georgia", "Courier New"];
const SIZES = [10, 12, 14, 16, 18, 24, 32, 48];

function clampEditorZoom(value: number): number {
  return Math.min(4, Math.max(0.25, Math.round(value * 100) / 100));
}

function logicalFontSize(screenPx: number, zoom: number): number {
  return screenPx / Math.max(zoom, 0.2);
}

function logicalStroke(zoom: number): number {
  return Math.max(2, 2.5 / Math.max(zoom, 0.2));
}

function nearestSize(value: number): number {
  return SIZES.reduce((best, size) => (Math.abs(size - value) < Math.abs(best - value) ? size : best), SIZES[0]);
}

const SHAPE_TOOLS: { id: DrawTool; label: string; icon: React.ReactNode }[] = [
  { id: "rect", label: "Rectangle", icon: <Square className="w-6 h-6" strokeWidth={1.5} /> },
  { id: "ellipse", label: "Circle", icon: <Circle className="w-6 h-6" strokeWidth={1.5} /> },
  { id: "line", label: "Line", icon: <Minus className="w-6 h-6 rotate-90" strokeWidth={1.5} /> },
  { id: "arrow", label: "Arrow", icon: <ArrowLeftRight className="w-6 h-6" strokeWidth={1.5} /> },
  { id: "polygon", label: "Polygon", icon: <Pentagon className="w-6 h-6" strokeWidth={1.5} /> },
  { id: "freehand", label: "Freehand", icon: <Spline className="w-6 h-6" strokeWidth={1.5} /> },
];

function newId(): string {
  return `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function blankShape(type: DrawTool, at: RfqPoint, style: StyleState): RfqDrawShape {
  return {
    id: newId(),
    type,
    color: style.color,
    x: at.x,
    y: at.y,
    w: 0,
    h: 0,
    points: type === "line" || type === "arrow" || type === "freehand" ? [at, at] : [],
    text: "",
    fontFamily: style.fontFamily,
    fontSize: style.fontSize,
    bold: style.bold,
    italic: style.italic,
    underline: style.underline,
    align: style.align,
    strokeWidth: 2,
    fill: canFillShape(type) ? style.fill : "none",
    textBg: type === "text" ? style.textBg : "none",
    textBgColor: style.textBgColor,
  };
}

interface Props {
  itemLabel: string;
  itemSubtitle: string;
  drawing: RfqItemDrawing;
  onCancel: () => void;
  onSave: (drawing: RfqItemDrawing) => void;
}

export const RfqDrawingEditor: React.FC<Props> = ({
  itemLabel,
  itemSubtitle,
  drawing,
  onCancel,
  onSave,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shapesRef = useRef<RfqDrawShape[]>(drawing.shapes.map((s) => ({ ...s, points: s.points.map((p) => ({ ...p })) })));
  const [shapes, setShapes] = useState<RfqDrawShape[]>(shapesRef.current);
  const [past, setPast] = useState<RfqDrawShape[][]>([]);
  const [future, setFuture] = useState<RfqDrawShape[][]>([]);
  const [draft, setDraft] = useState<RfqDrawShape | null>(null);
  const [polygonDraft, setPolygonDraft] = useState<RfqPoint[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tool, setTool] = useState<DrawTool | null>(null);
  const [style, setStyle] = useState<StyleState>({
    fontFamily: "Poppins",
    fontSize: 14,
    color: "#111111",
    bold: false,
    italic: false,
    underline: false,
    align: "left",
    fill: "none",
    textBg: "none",
    textBgColor: "#ffffff",
  });
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const stageScrollRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const zoomAnchorRef = useRef<{ clientX: number; clientY: number; logicalX: number; logicalY: number } | null>(null);
  const fittedKeyRef = useRef<string | null>(null);
  const [textOpen, setTextOpen] = useState(true);
  const [shapesOpen, setShapesOpen] = useState(true);
  const [textEditId, setTextEditId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pdfPages, setPdfPages] = useState<{ pageNum: number; thumbUrl: string; width: number; height: number }[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const pdfBytesRef = useRef<Uint8Array | null>(null);
  const [logical, setLogical] = useState({ w: 1200, h: 800 });
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [imageState, setImageState] = useState<"none" | "loading" | "ready" | "failed">("none");
  const initialJson = useRef(JSON.stringify(drawing.shapes));
  const dragRef = useRef<
    | null
    | { kind: "move"; id: string; start: RfqPoint; origin: RfqDrawShape[]; moved: boolean; clientX: number; clientY: number }
    | { kind: "draw"; origin: RfqDrawShape[] }
  >(null);
  const textInputRef = useRef<HTMLInputElement>(null);
  const textBaselineRef = useRef<RfqDrawShape[] | null>(null);
  const draftRef = useRef<RfqDrawShape | null>(null);

  const raster = isRasterDrawingPath(drawing.path, drawing.name);
  const isPdf = /\.pdf(?:[?#]|$)/i.test(`${drawing.name} ${drawing.path}`);
  const fileUrl = normalizeUploadPath(drawing.path);
  const previewUrl = raster ? fileUrl : null;

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    if (!textEditId) return;
    const node = textInputRef.current;
    if (!node) return;
    node.focus();
    const end = node.value.length;
    node.setSelectionRange(end, end);
  }, [textEditId]);

  useEffect(() => {
    if (isPdf) return;
    if (!raster) {
      setImage(null);
      setImageState("none");
      setLogical({ w: 1200, h: 800 });
      return;
    }
    const src = normalizeUploadPath(drawing.path);
    if (!src) {
      setImageState("failed");
      return;
    }
    setImageState("loading");
    const img = new Image();
    img.onload = () => {
      const max = 2200;
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      setLogical({
        w: Math.max(1, Math.round(img.naturalWidth * scale)),
        h: Math.max(1, Math.round(img.naturalHeight * scale)),
      });
      setImage(img);
      setImageState("ready");
    };
    img.onerror = () => {
      setImage(null);
      setImageState("failed");
      setLogical({ w: 1200, h: 800 });
    };
    img.src = src;
  }, [drawing.path, raster, isPdf]);

  useEffect(() => {
    if (!isPdf || !fileUrl) return;
    let cancelled = false;
    let loadingTask: { destroy?: () => Promise<void> } | null = null;
    setImage(null);
    setImageState("loading");
    setPdfPages([]);
    setCurrentPage(1);

    const load = async () => {
      const data = await fetchAuthenticatedArrayBuffer(fileUrl.split("#")[0]);
      if (cancelled) return;
      const bytes = new Uint8Array(data.slice(0));
      pdfBytesRef.current = bytes;
      const task = pdfjsLib.getDocument({ data: bytes.slice(0) });
      loadingTask = task;
      const pdf = await task.promise;
      const totalPages = pdf.numPages || 1;

      const renderPage = async (pageNum: number, maxW: number) => {
        const page = await pdf.getPage(pageNum);
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(2, maxW / base.width);
        const viewport = page.getViewport({ scale });
        const sheet = document.createElement("canvas");
        sheet.width = Math.round(viewport.width);
        sheet.height = Math.round(viewport.height);
        const sheetCtx = sheet.getContext("2d");
        if (!sheetCtx) throw new Error("Could not draw the PDF page.");
        await page.render({ canvasContext: sheetCtx, viewport, canvas: sheet }).promise;
        return { dataUrl: sheet.toDataURL("image/png"), width: sheet.width, height: sheet.height };
      };

      const first = await renderPage(1, 1800);
      if (cancelled) return;
      const img = new Image();
      img.onload = () => {
        if (cancelled) return;
        setLogical({ w: first.width, h: first.height });
        setImage(img);
        setImageState("ready");
      };
      img.src = first.dataUrl;

      const thumbs: { pageNum: number; thumbUrl: string; width: number; height: number }[] = [];
      for (let p = 1; p <= totalPages; p += 1) {
        if (cancelled) return;
        const t = await renderPage(p, 240);
        const full = p === 1 ? first : await renderPage(p, 1800);
        thumbs.push({ pageNum: p, thumbUrl: t.dataUrl, width: full.width, height: full.height });
      }
      if (!cancelled) setPdfPages(thumbs);
    };

    void load().catch(() => {
      if (!cancelled) setImageState("failed");
    });

    return () => {
      cancelled = true;
      void loadingTask?.destroy?.();
    };
  }, [isPdf, fileUrl]);

  useEffect(() => {
    if (!isPdf || !pdfBytesRef.current || currentPage < 1) return;
    let cancelled = false;
    let loadingTask: { destroy?: () => Promise<void> } | null = null;
    const loadPage = async () => {
      const task = pdfjsLib.getDocument({ data: pdfBytesRef.current!.slice(0) });
      loadingTask = task;
      const pdf = await task.promise;
      if (currentPage > pdf.numPages) return;
      const page = await pdf.getPage(currentPage);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(2, 1800 / base.width);
      const viewport = page.getViewport({ scale });
      const sheet = document.createElement("canvas");
      sheet.width = Math.round(viewport.width);
      sheet.height = Math.round(viewport.height);
      const sheetCtx = sheet.getContext("2d");
      if (!sheetCtx) return;
      await page.render({ canvasContext: sheetCtx, viewport, canvas: sheet }).promise;
      if (cancelled) return;
      const img = new Image();
      img.onload = () => {
        if (cancelled) return;
        setLogical({ w: sheet.width, h: sheet.height });
        setImage(img);
        setImageState("ready");
      };
      img.src = sheet.toDataURL("image/png");
    };
    void loadPage().catch(() => undefined);
    return () => {
      cancelled = true;
      void loadingTask?.destroy?.();
    };
  }, [isPdf, currentPage]);

  const paint = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nextW = Math.max(1, Math.round(logical.w * dpr));
    const nextH = Math.max(1, Math.round(logical.h * dpr));
    if (canvas.width !== nextW || canvas.height !== nextH) {
      canvas.width = nextW;
      canvas.height = nextH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, logical.w, logical.h);
    if (image || !fileUrl || raster) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, logical.w, logical.h);
    }
    if (image) ctx.drawImage(image, 0, 0, logical.w, logical.h);
    const pageShapes = shapes.filter((s) => ((s as any).page ?? 1) === currentPage);
    const visible = draft ? [...pageShapes, draft] : pageShapes;
    drawShapes(ctx, visible, selectedId, textEditId);
    if (polygonDraft.length) drawPolygonDraft(ctx, polygonDraft, style.color, logicalStroke(zoom));
  };

  useEffect(() => {
    paint();
  });

  const zoomAround = (next: number, clientX: number, clientY: number) => {
    const prev = zoomRef.current;
    if (next === prev) return;
    const sheet = sheetRef.current;
    if (sheet) {
      const sheetRect = sheet.getBoundingClientRect();
      zoomAnchorRef.current = {
        clientX,
        clientY,
        logicalX: (clientX - sheetRect.left) / prev,
        logicalY: (clientY - sheetRect.top) / prev,
      };
    }
    zoomRef.current = next;
    setZoom(next);
  };

  useLayoutEffect(() => {
    const anchor = zoomAnchorRef.current;
    if (!anchor) return;
    zoomAnchorRef.current = null;
    const node = stageScrollRef.current;
    const sheet = sheetRef.current;
    if (!node || !sheet) return;
    const sheetRect = sheet.getBoundingClientRect();
    node.scrollLeft += sheetRect.left + anchor.logicalX * zoom - anchor.clientX;
    node.scrollTop += sheetRect.top + anchor.logicalY * zoom - anchor.clientY;
  }, [zoom]);

  useEffect(() => {
    if (isPdf && imageState !== "ready") return;
    if (raster && imageState !== "ready" && imageState !== "failed") return;
    const node = stageScrollRef.current;
    if (!node || node.clientWidth < 40 || node.clientHeight < 40) return;
    const key = `${drawing.path}:${logical.w}x${logical.h}`;
    if (fittedKeyRef.current === key) return;
    const pad = 80;
    const fit = Math.min(
      Math.max(200, node.clientWidth - pad) / logical.w,
      Math.max(200, node.clientHeight - pad) / logical.h,
    );
    fittedKeyRef.current = key;
    const next = clampEditorZoom(fit);
    zoomRef.current = next;
    setZoom(next);
  }, [drawing.path, imageState, isPdf, raster, logical.w, logical.h]);

  useEffect(() => {
    const node = stageScrollRef.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const next = clampEditorZoom(zoomRef.current * (event.deltaY < 0 ? 1.1 : 1 / 1.1));
      zoomAround(next, event.clientX, event.clientY);
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, []);

  const remember = (before: RfqDrawShape[]) => {
    setPast((p) => [...p.slice(-39), before]);
    setFuture([]);
  };

  const commit = (next: RfqDrawShape[], before = shapesRef.current) => {
    remember(before);
    shapesRef.current = next;
    setShapes(next);
  };

  const undo = () => {
    setPast((p) => {
      if (!p.length) return p;
      const previous = p[p.length - 1];
      setFuture((f) => [shapesRef.current, ...f]);
      shapesRef.current = previous;
      setShapes(previous);
      setSelectedId(null);
      return p.slice(0, -1);
    });
  };

  const redo = () => {
    setFuture((f) => {
      if (!f.length) return f;
      const next = f[0];
      setPast((p) => [...p.slice(-39), shapesRef.current]);
      shapesRef.current = next;
      setShapes(next);
      setSelectedId(null);
      return f.slice(1);
    });
  };

  const applyStyle = (patch: Partial<StyleState>) => {
    const nextStyle = { ...style, ...patch };
    setStyle(nextStyle);
    if (!selectedId) return;
    const current = shapesRef.current;
    const selected = current.find((s) => s.id === selectedId);
    if (!selected) return;
    const updated: RfqDrawShape = {
      ...selected,
      color: nextStyle.color,
      fill: canFillShape(selected.type) ? nextStyle.fill : selected.fill,
      ...(selected.type === "text"
        ? {
            fontFamily: nextStyle.fontFamily,
            fontSize: logicalFontSize(nextStyle.fontSize, zoomRef.current),
            bold: nextStyle.bold,
            italic: nextStyle.italic,
            underline: nextStyle.underline,
            align: nextStyle.align,
            textBg: nextStyle.textBg,
            textBgColor: nextStyle.textBgColor,
          }
        : {}),
    };
    commit(current.map((s) => (s.id === selectedId ? updated : s)));
  };

  const finishPolygon = () => {
    if (polygonDraft.length < 3) {
      setPolygonDraft([]);
      return;
    }
    const shape = blankShape("polygon", polygonDraft[0], style);
    (shape as any).page = currentPage;
    shape.strokeWidth = logicalStroke(zoomRef.current);
    shape.points = polygonDraft;
    commit([...shapesRef.current, shape]);
    setSelectedId(shape.id);
    setPolygonDraft([]);
  };

  const pointFromClient = (clientX: number, clientY: number): RfqPoint => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const width = rect.width || 1;
    const height = rect.height || 1;
    return {
      x: ((clientX - rect.left) / width) * logical.w,
      y: ((clientY - rect.top) / height) * logical.h,
    };
  };

  const eventPoint = (event: { clientX: number; clientY: number }): RfqPoint => pointFromClient(event.clientX, event.clientY);

  const rememberTextStyle = (shape: RfqDrawShape) => {
    setStyle((current) => ({
      ...current,
      fontFamily: shape.fontFamily,
      fontSize: nearestSize(shape.fontSize * zoomRef.current),
      color: shape.color,
      bold: shape.bold,
      italic: shape.italic,
      underline: shape.underline,
      align: shape.align,
      textBg: shape.textBg === "solid" ? "solid" : "none",
      textBgColor: shape.textBgColor || "#ffffff",
    }));
  };

  const insertText = (at?: RfqPoint) => {
    let point = at;
    if (!point) {
      const node = stageScrollRef.current;
      if (node) {
        const view = node.getBoundingClientRect();
        point = pointFromClient(view.left + view.width / 2, view.top + view.height / 2);
      } else {
        point = { x: logical.w / 2, y: logical.h / 2 };
      }
    }
    const font = logicalFontSize(style.fontSize, zoomRef.current);
    point = {
      x: Math.min(Math.max(16, point.x), Math.max(16, logical.w - 24)),
      y: Math.min(Math.max(font + 12, point.y), Math.max(font + 12, logical.h - 12)),
    };
    const shape = blankShape("text", point, style);
    (shape as any).page = currentPage;
    shape.fontSize = font;
    shape.strokeWidth = logicalStroke(zoomRef.current);
    const before = shapesRef.current;
    const next = [...before, shape];
    textBaselineRef.current = before;
    shapesRef.current = next;
    setShapes(next);
    setSelectedId(shape.id);
    setTool("text");
    setPolygonDraft([]);
    window.setTimeout(() => {
      if (dragRef.current) return;
      textBaselineRef.current = before;
      setTextEditId(shape.id);
    }, 30);
  };

  const openTextEditor = (id: string) => {
    const shape = shapesRef.current.find((item) => item.id === id && item.type === "text");
    if (!shape) return;
    textBaselineRef.current = shapesRef.current.map((item) => ({ ...item, points: item.points.map((p) => ({ ...p })) }));
    rememberTextStyle(shape);
    setSelectedId(id);
    window.setTimeout(() => {
      if (dragRef.current) return;
      setTextEditId(id);
    }, 30);
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (textEditId) return;
    const point = eventPoint(event);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return;
    const hit = hitTestShapes(ctx, shapesRef.current, point);

    if (tool === "polygon" && !hit) {
      if (polygonDraft.length >= 3) {
        const first = polygonDraft[0];
        if (Math.hypot(point.x - first.x, point.y - first.y) < Math.max(16, 18 / zoomRef.current)) {
          finishPolygon();
          return;
        }
      }
      setPolygonDraft((prev) => [...prev, point]);
      return;
    }

    if (hit) {
      setSelectedId(hit.id);
      if (hit.type === "text") rememberTextStyle(hit);
      else setStyle((current) => ({ ...current, color: hit.color, fill: hit.fill || "none" }));
      dragRef.current = {
        kind: "move",
        id: hit.id,
        start: point,
        origin: shapesRef.current.map((shape) => ({ ...shape, points: shape.points.map((p) => ({ ...p })) })),
        moved: false,
        clientX: event.clientX,
        clientY: event.clientY,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      trackGesture(event.pointerId);
      return;
    }

    setSelectedId(null);
    if (!tool) return;

    if (tool === "text") {
      insertText(point);
      return;
    }

    const shape = blankShape(tool, point, style);
    shape.fontSize = logicalFontSize(style.fontSize, zoomRef.current);
    shape.strokeWidth = logicalStroke(zoomRef.current);
    draftRef.current = shape;
    setDraft(shape);
    dragRef.current = { kind: "draw", origin: shapesRef.current };
    event.currentTarget.setPointerCapture(event.pointerId);
    trackGesture(event.pointerId);
  };

  const trackGesture = (pointerId: number) => {
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      onPointerMove(ev as unknown as React.PointerEvent<HTMLCanvasElement>);
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      onPointerUp();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const point = eventPoint(event);
    if (drag.kind === "move") {
      if (!drag.moved) {
        const travel = Math.hypot(event.clientX - drag.clientX, event.clientY - drag.clientY);
        if (travel < 4) return;
        drag.moved = true;
      }
      const dx = point.x - drag.start.x;
      const dy = point.y - drag.start.y;
      const next = drag.origin.map((shape) =>
        shape.id === drag.id ? translateShape(shape, dx, dy) : shape
      );
      shapesRef.current = next;
      setShapes(next);
      return;
    }
    const current = draftRef.current;
    if (!current) return;
    let next = current;
    if (current.type === "freehand") {
      const last = current.points[current.points.length - 1];
      if (last && Math.hypot(point.x - last.x, point.y - last.y) < 1.5) return;
      next = { ...current, points: [...current.points, point] };
    } else if (current.type === "line" || current.type === "arrow") {
      next = { ...current, points: [current.points[0], point], w: point.x - current.x, h: point.y - current.y };
    } else {
      next = { ...current, w: point.x - current.x, h: point.y - current.y };
    }
    draftRef.current = next;
    setDraft(next);
  };

  const onPointerUp = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    if (drag.kind === "move") {
      if (!drag.moved) {
        const shape = drag.origin.find((item) => item.id === drag.id);
        if (shape?.type === "text") openTextEditor(shape.id);
        return;
      }
      remember(drag.origin);
      return;
    }
    const drawn = draftRef.current;
    draftRef.current = null;
    setDraft(null);
    if (!drawn) return;
    const shape = { ...normalizeClosedShape(drawn), page: currentPage } as RfqDrawShape;
    const tooSmall =
      (shape.type === "rect" || shape.type === "ellipse") && (shape.w < 4 || shape.h < 4);
    const shortLine =
      (shape.type === "line" || shape.type === "arrow") &&
      shape.points.length >= 2 &&
      Math.hypot(shape.points[1].x - shape.points[0].x, shape.points[1].y - shape.points[0].y) < 4;
    const shortFreehand = shape.type === "freehand" && shape.points.length < 3;
    if (tooSmall || shortLine || shortFreehand) return;
    commit([...shapesRef.current, shape], drag.origin);
    setSelectedId(shape.id);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT");
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        if (typing) return;
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
        if (typing) return;
        event.preventDefault();
        redo();
      } else if ((event.key === "Delete" || event.key === "Backspace") && selectedId && !typing) {
        event.preventDefault();
        commit(shapesRef.current.filter((s) => s.id !== selectedId));
        setSelectedId(null);
      } else if (event.key === "Enter" && polygonDraft.length >= 3 && !typing) {
        event.preventDefault();
        finishPolygon();
      } else if (event.key === "Escape") {
        setPolygonDraft([]);
        setTextEditId(null);
        setDraft(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const requestClose = () => {
    const dirty = JSON.stringify(shapesRef.current) !== initialJson.current || polygonDraft.length > 0;
    if (dirty) {
      showConfirmModal({
        title: "Discard drawing changes?",
        message: "Your unsaved drawing annotations will be lost.",
        confirmText: "Discard",
        cancelText: "Keep editing",
        type: "warning",
        onConfirm: onCancel,
      });
      return;
    }
    onCancel();
  };

  const handleSave = async () => {
    if (polygonDraft.length >= 3) finishPolygon();
    setSaving(true);
    try {
      const finalShapes = shapesRef.current.filter((s) => s.type !== "text" || s.text.trim());
      let annotatedPath: string | null = drawing.annotatedPath || null;
      const canFlatten = finalShapes.length > 0 && ((!raster && !isPdf) || Boolean(image));
      if (finalShapes.length === 0) {
        annotatedPath = null;
      } else if (isPdf) {
        if (!fileUrl || !image) throw new Error("The PDF page is still loading. Wait for it, then save again.");
        const byPage = new Map<number, RfqDrawShape[]>();
        for (const s of finalShapes) {
          const p = (s as any).page ?? 1;
          const arr = byPage.get(p) || [];
          arr.push(s);
          byPage.set(p, arr);
        }
        const overlays = new Map<number, Uint8Array>();
        for (const [p, pShapes] of byPage.entries()) {
          const dims = pdfPages.find((pp) => pp.pageNum === p);
          const w = dims?.width || logical.w;
          const h = dims?.height || logical.h;
          overlays.set(p, await renderAnnotationOverlay(pShapes, w, h));
        }
        const source = await fetchAuthenticatedArrayBuffer(fileUrl.split("#")[0]);
        const pdfBytes = await applyMarksToPdf(source, overlays);
        annotatedPath = await uploadDrawingFile(pdfFileFromBytes(pdfBytes, markedPdfFileName(drawing.name)));
      } else if (!canFlatten) {
        toast.error("The drawing image is unavailable, so marks were saved without a flattened copy.");
      } else {
        const exportCanvas = document.createElement("canvas");
        exportCanvas.width = logical.w;
        exportCanvas.height = logical.h;
        const ctx = exportCanvas.getContext("2d");
        if (!ctx) throw new Error("Could not export the drawing.");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, logical.w, logical.h);
        if (image) ctx.drawImage(image, 0, 0, logical.w, logical.h);
        drawShapes(ctx, finalShapes, null);
        const blob = await new Promise<Blob | null>((resolve) => exportCanvas.toBlob(resolve, "image/png"));
        if (!blob) throw new Error("Could not export the drawing.");
        const file = new File([blob], `marked-${Date.now()}.png`, { type: "image/png" });
        annotatedPath = await uploadDrawingFile(file);
      }
      onSave({ ...drawing, shapes: finalShapes, annotatedPath });
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message ||
        (err as { message?: string })?.message ||
        "Could not save the drawing.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const toggleFullscreen = () => {
    const node = rootRef.current;
    if (!node) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void node.requestFullscreen();
  };

  const editingShape = textEditId ? shapes.find((s) => s.id === textEditId) : null;

  return createPortal(
    <div ref={rootRef} className="fixed inset-0 z-[1000] flex flex-col bg-white">
      <header className="flex items-center justify-between gap-4 border-b border-gray-200 px-5 py-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-gray-900">Edit Drawing</h2>
          <p className="text-xs text-gray-500 truncate">
            {itemLabel}
            {itemSubtitle ? ` - ${itemSubtitle}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={undo} disabled={!past.length || saving} className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40" aria-label="Undo">
            <Undo2 className="w-4 h-4" />
          </button>
          <button type="button" onClick={redo} disabled={!future.length || saving} className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40" aria-label="Redo">
            <Redo2 className="w-4 h-4" />
          </button>
          <div className="flex h-9 items-center rounded-lg border border-gray-200 bg-white" title="Use the buttons or the mouse wheel to zoom">
            <button
              type="button"
              onClick={() => {
                const node = stageScrollRef.current;
                const rect = node?.getBoundingClientRect();
                zoomAround(
                  clampEditorZoom(zoomRef.current / 1.15),
                  (rect?.left ?? 0) + (rect?.width ?? 0) / 2,
                  (rect?.top ?? 0) + (rect?.height ?? 0) / 2,
                );
              }}
              className="flex h-9 w-9 items-center justify-center text-gray-600 hover:bg-gray-50"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="w-12 text-center text-sm font-medium text-gray-700">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => {
                const node = stageScrollRef.current;
                const rect = node?.getBoundingClientRect();
                zoomAround(
                  clampEditorZoom(zoomRef.current * 1.15),
                  (rect?.left ?? 0) + (rect?.width ?? 0) / 2,
                  (rect?.top ?? 0) + (rect?.height ?? 0) / 2,
                );
              }}
              className="flex h-9 w-9 items-center justify-center text-gray-600 hover:bg-gray-50"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>
          <button type="button" onClick={toggleFullscreen} className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50" aria-label="Fullscreen">
            <Maximize2 className="w-4 h-4" />
          </button>
          <SpotlightButton
            type="button"
            variant="secondary"
            onClick={requestClose}
            disabled={saving}
            className="h-9 px-4 rounded-lg border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </SpotlightButton>
          <SpotlightButton
            type="button"
            variant="primary"
            onClick={() => void handleSave()}
            disabled={saving || imageState === "loading"}
            className="h-9 px-4 bg-[#a00000] text-white rounded-lg text-sm font-semibold hover:bg-[#8a0000] transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <span>{saving ? "Saving..." : "Save Drawing"}</span>
          </SpotlightButton>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[300px] shrink-0 flex-col overflow-y-auto border-r border-gray-200 bg-white px-4 py-4">
          <button type="button" onClick={() => setTextOpen((v) => !v)} className="flex items-center justify-between py-1 text-sm font-semibold text-gray-800">
            <span className="inline-flex items-center gap-2">
              <Type className="w-4 h-4" /> Text
            </span>
            <ChevronUp className={`w-4 h-4 text-gray-400 transition-transform ${textOpen ? "" : "rotate-180"}`} />
          </button>
          {textOpen && (
            <div className="mt-3 space-y-3">
              <button
                type="button"
                onClick={() => insertText()}
                className={`flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold ${
                  tool === "text" ? "bg-[#F8D0D0] text-[#C81E1E]" : "bg-[#FDECEC] text-[#C81E1E]"
                }`}
              >
                <Type className="w-4 h-4" /> Add Text
              </button>
              <div className="grid grid-cols-[1fr_72px_44px] gap-2">
                <label className="block text-[11px] font-medium text-gray-500">
                  Font
                  <select
                    value={style.fontFamily}
                    onChange={(e) => applyStyle({ fontFamily: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-2 py-2 text-sm text-gray-800"
                  >
                    {FONTS.map((font) => (
                      <option key={font} value={font}>
                        {font}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-[11px] font-medium text-gray-500">
                  Size
                  <select
                    value={style.fontSize}
                    onChange={(e) => applyStyle({ fontSize: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-2 py-2 text-sm text-gray-800"
                  >
                    {SIZES.map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-[11px] font-medium text-gray-500">
                  Color
                  <span className="mt-1 flex h-[38px] items-center justify-center rounded-lg border border-gray-200">
                    <input
                      type="color"
                      value={style.color}
                      onChange={(e) => applyStyle({ color: e.target.value })}
                      className="h-6 w-6 cursor-pointer rounded-full border-0 bg-transparent p-0"
                      aria-label="Color"
                    />
                  </span>
                </label>
              </div>
              <div className="flex gap-2">
                <div className="flex flex-1 rounded-lg border border-gray-200 p-1">
                  <StyleToggle active={style.bold} label="Bold" onClick={() => applyStyle({ bold: !style.bold })}>
                    <Bold className="w-4 h-4" />
                  </StyleToggle>
                  <StyleToggle active={style.italic} label="Italic" onClick={() => applyStyle({ italic: !style.italic })}>
                    <Italic className="w-4 h-4" />
                  </StyleToggle>
                  <StyleToggle active={style.underline} label="Underline" onClick={() => applyStyle({ underline: !style.underline })}>
                    <Underline className="w-4 h-4" />
                  </StyleToggle>
                </div>
                <div className="flex flex-1 rounded-lg border border-gray-200 p-1">
                  <StyleToggle active={style.align === "left"} label="Align left" onClick={() => applyStyle({ align: "left" })}>
                    <AlignLeft className="w-4 h-4" />
                  </StyleToggle>
                  <StyleToggle active={style.align === "center"} label="Align center" onClick={() => applyStyle({ align: "center" })}>
                    <AlignCenter className="w-4 h-4" />
                  </StyleToggle>
                  <StyleToggle active={style.align === "right"} label="Align right" onClick={() => applyStyle({ align: "right" })}>
                    <AlignRight className="w-4 h-4" />
                  </StyleToggle>
                </div>
              </div>
              <div>
                <p className="text-[11px] font-medium text-gray-500">Background</p>
                <div className="mt-1 flex items-center gap-2">
                  <div className="flex flex-1 rounded-lg border border-gray-200 p-1">
                    <button
                      type="button"
                      onClick={() => applyStyle({ textBg: "none" })}
                      className={`h-8 flex-1 rounded-md text-[11px] font-semibold ${
                        style.textBg === "none" ? "bg-gray-100 text-gray-900" : "text-gray-500 hover:bg-gray-50"
                      }`}
                    >
                      Transparent
                    </button>
                    <button
                      type="button"
                      onClick={() => applyStyle({ textBg: "solid" })}
                      className={`h-8 flex-1 rounded-md text-[11px] font-semibold ${
                        style.textBg === "solid" ? "bg-gray-100 text-gray-900" : "text-gray-500 hover:bg-gray-50"
                      }`}
                    >
                      Solid
                    </button>
                  </div>
                  {style.textBg === "solid" && (
                    <label className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-gray-200" title="Background color">
                      <input
                        type="color"
                        value={style.textBgColor}
                        onChange={(e) => applyStyle({ textBgColor: e.target.value })}
                        className="h-6 w-6 cursor-pointer rounded-full border-0 bg-transparent p-0"
                        aria-label="Background color"
                      />
                    </label>
                  )}
                </div>
              </div>
            </div>
          )}

          <button type="button" onClick={() => setShapesOpen((v) => !v)} className="mt-6 flex items-center justify-between py-1 text-sm font-semibold text-gray-800">
            <span className="inline-flex items-center gap-2">
              <Square className="w-4 h-4" /> Shapes
            </span>
            <ChevronUp className={`w-4 h-4 text-gray-400 transition-transform ${shapesOpen ? "" : "rotate-180"}`} />
          </button>
          {shapesOpen && (
            <>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {SHAPE_TOOLS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    setTool(entry.id);
                    if (entry.id !== "polygon") setPolygonDraft([]);
                  }}
                  className={`flex flex-col items-center justify-center gap-2 rounded-xl border bg-white px-2 py-4 text-[11px] font-medium ${
                    tool === entry.id ? "border-[#E11D48] text-[#C81E1E]" : "border-gray-200 text-gray-500 hover:border-gray-300"
                  }`}
                >
                  {entry.icon}
                  {entry.label}
                </button>
              ))}
            </div>
            <div className="mt-3">
              <p className="text-[11px] font-medium text-gray-500">Fill</p>
              <div className="mt-1 flex rounded-lg border border-gray-200 p-1">
                {FILL_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => applyStyle({ fill: option.id })}
                    className={`h-8 flex-1 rounded-md text-[11px] font-semibold ${
                      style.fill === option.id ? "bg-gray-100 text-gray-900" : "text-gray-500 hover:bg-gray-50"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-gray-400">Rectangle, circle, and polygon. Highlight stays see-through.</p>
            </div>
            </>
          )}
          <p className="mt-4 text-[11px] leading-relaxed text-gray-400">
            {tool === "polygon"
              ? "Click the page to add points. Click the first point or press Enter to close the polygon."
              : tool === "text"
                ? "Drag text to move it. Click it to edit. Font, size, color, and style apply to the selected text."
                : tool
                  ? "Drag on the page to draw. Click a mark to select it, then drag to move it. Delete removes it."
                  : "Choose Add Text or a shape, then use it on the page. Delete removes the selection."}
            {isPdf
              ? " Marks are written onto the PDF. The emailed file stays a PDF."
              : !raster
                ? " This file stays attached. Marks are saved as a separate image."
                : ""}
          </p>
        </aside>

        <div className="relative min-w-0 flex-1 bg-[#f6f7f9]">
          <div ref={stageScrollRef} className="absolute inset-0 overflow-auto">
            <div className="flex min-h-full min-w-full items-center justify-center p-8">
            <div ref={sheetRef} className="relative shrink-0" style={{ width: logical.w * zoom, height: logical.h * zoom }}>
              <canvas
                ref={canvasRef}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                className="relative z-0 block bg-white shadow-sm"
                style={{ width: "100%", height: "100%", touchAction: "none", cursor: tool ? "crosshair" : "default" }}
              />
              {editingShape && (
                <input
                  ref={textInputRef}
                  defaultValue={editingShape.text}
                  placeholder="Text"
                  onPointerDown={(event) => {
                    event.stopPropagation();
                    const id = editingShape.id;
                    const origin = shapesRef.current.map((shape) => ({ ...shape, points: shape.points.map((p) => ({ ...p })) }));
                    const start = pointFromClient(event.clientX, event.clientY);
                    const clientX = event.clientX;
                    const clientY = event.clientY;
                    let moved = false;
                    const move = (ev: PointerEvent) => {
                      if (Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < 5) return;
                      if (!moved) {
                        moved = true;
                        textInputRef.current?.blur();
                      }
                      const point = pointFromClient(ev.clientX, ev.clientY);
                      const next = origin.map((shape) =>
                        shape.id === id ? translateShape(shape, point.x - start.x, point.y - start.y) : shape
                      );
                      shapesRef.current = next;
                      setShapes(next);
                    };
                    const up = () => {
                      window.removeEventListener("pointermove", move);
                      window.removeEventListener("pointerup", up);
                      if (moved) remember(origin);
                    };
                    window.addEventListener("pointermove", move);
                    window.addEventListener("pointerup", up);
                  }}
                  onChange={(e) => {
                    const value = e.target.value;
                    const next = shapesRef.current.map((s) => (s.id === editingShape.id ? { ...s, text: value } : s));
                    shapesRef.current = next;
                    setShapes(next);
                  }}
                  onBlur={(e) => {
                    const value = e.target.value.trim();
                    const id = editingShape.id;
                    const baseline = textBaselineRef.current;
                    setTextEditId(null);
                    const current = shapesRef.current;
                    const next = value
                      ? current.map((s) => (s.id === id ? { ...s, text: value } : s))
                      : current.filter((s) => s.id !== id);
                    if (!value) setSelectedId((sel) => (sel === id ? null : sel));
                    if (baseline && JSON.stringify(baseline) !== JSON.stringify(next)) remember(baseline);
                    shapesRef.current = next;
                    setShapes(next);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  }}
                  className="absolute z-20 cursor-move border border-dashed border-[#E11D48] px-1 outline-none"
                  style={{
                    left: editingShape.x * zoom,
                    top: (editingShape.y - editingShape.fontSize) * zoom,
                    fontSize: Math.max(12, editingShape.fontSize * zoom),
                    fontFamily: editingShape.fontFamily,
                    color: editingShape.color,
                    backgroundColor: editingShape.textBg === "solid" ? editingShape.textBgColor || "#ffffff" : "transparent",
                    fontWeight: editingShape.bold ? 700 : 400,
                    fontStyle: editingShape.italic ? "italic" : "normal",
                    textDecoration: editingShape.underline ? "underline" : "none",
                    textAlign: editingShape.align,
                    minWidth: 140,
                  }}
                />
              )}
            </div>
            </div>
          </div>
          {isPdf && pdfPages.length > 1 ? (
            <div className="absolute bottom-4 left-4 right-4 flex items-center gap-2 overflow-x-auto pb-1">
              {pdfPages.map((p) => {
                const isActive = p.pageNum === currentPage;
                return (
                  <button
                    key={p.pageNum}
                    type="button"
                    onClick={() => {
                      setTextEditId(null);
                      setSelectedId(null);
                      setCurrentPage(p.pageNum);
                    }}
                    className={`relative h-[68px] w-[92px] shrink-0 overflow-hidden rounded-md bg-white shadow-sm cursor-pointer transition-all ${
                      isActive
                        ? "border-2 border-[#E11D48] ring-2 ring-[#E11D48]/25"
                        : "border border-gray-200 hover:border-gray-400"
                    }`}
                    title={`Page ${p.pageNum}`}
                  >
                    <img src={p.thumbUrl} alt={`Page ${p.pageNum}`} className="h-full w-full object-contain" />
                    <span className="absolute bottom-0.5 right-1 rounded bg-black/65 px-1 text-[9px] font-semibold text-white">
                      {p.pageNum}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="pointer-events-none absolute bottom-4 left-4 h-[68px] w-[92px] overflow-hidden rounded-md border-2 border-[#E11D48] bg-white shadow-sm">
              {previewUrl || image?.src ? (
                <img src={previewUrl || image?.src} alt="" className="h-full w-full object-contain" />
              ) : (
                <div className="flex h-full items-center justify-center px-1 text-center text-[10px] font-bold text-gray-400">
                  {(drawing.name.split(".").pop() || "FILE").slice(0, 4).toUpperCase()}
                </div>
              )}
            </div>
          )}
          {imageState === "loading" && (
            <div className="absolute left-1/2 top-6 -translate-x-1/2 rounded-full bg-white px-3 py-1 text-xs font-medium text-gray-500 shadow">
              Loading drawing...
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

function StyleToggle({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={`flex h-8 flex-1 items-center justify-center rounded-md ${active ? "bg-gray-100 text-gray-900" : "text-gray-500 hover:bg-gray-50"}`}
    >
      {children}
    </button>
  );
}
