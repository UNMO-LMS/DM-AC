import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { animate, type AnimationPlaybackControls } from "motion/react";
import { ExtensionFrameNode, EXTENSION_FRAME_WIDTH, type ExtensionFrameNodeData } from "./ExtensionFrameNode";
import type { ExtensionCanvasMode, ExtensionFrameKind, ExtensionView } from "./extensionCanvas.types";
import type { ExtensionRecordInfo } from "./loadQuotationExtensionGraph";
import { linkBetween } from "./extensionEdge";
import { ExtensionLoading } from "./ExtensionLoading";
import { ExtensionPageCard, pageTitle } from "./ExtensionPageCard";
import { attachFrameBridge } from "./extensionFrameBridge";
import { EMBED_OPEN_MESSAGE, boardPath } from "../../lib/embedBoard";
import { clearExtensionLog, downloadExtensionLog, extensionLog, startExtensionLog } from "./extensionLog";

type View = { x: number; y: number; s: number };
type Point = { x: number; y: number };
type Frame = { position: Point; data: ExtensionFrameNodeData };

const MIN_SCALE = 0.25;
const MAX_SCALE = 3;
const GRID = 24;
const VIEW_SPRING = { type: "spring", visualDuration: 0.3, bounce: 0 } as const;
const FRICTION = 0.995;
const MIN_FLICK = 0.05;
const STALE_RELEASE = 50;
const VELOCITY_WINDOW = 100;
const BUTTON_ZOOM = 1.5;
const KEY_PAN = 80;
const FIT_PADDING = 32;
const PINCH_SPEED = 0.01;
const WHEEL_SPEED = 0.0015;
const PAGE_SCROLL_GRACE = 250;
const LINE_HEIGHT = 33;
const QUOTATION_POSITION = { x: 0, y: 0 };
const SALES_ORDER_POSITION = { x: EXTENSION_FRAME_WIDTH + 200, y: 0 };
const LAYOUT_KEY = "mrp.extension.layout";
const MOVE_STEP = 24;

type Positions = Record<string, Point>;
type Sizes = Record<string, { width: number; height: number }>;
type PageCard = { key: string; path: string; from: string };
const DEFAULT_POSITIONS: Positions = { quotation: QUOTATION_POSITION, "sales-order": SALES_ORDER_POSITION };

function loadPositions(): Positions {
  try {
    const saved = JSON.parse(window.localStorage.getItem(LAYOUT_KEY) || "null") as Positions | null;
    const valid = (p?: Point) => Boolean(p) && Number.isFinite(p?.x) && Number.isFinite(p?.y);
    if (saved && valid(saved.quotation) && valid(saved["sales-order"])) return saved;
  } catch {
    /* use the default layout */
  }
  return DEFAULT_POSITIONS;
}
const HOME = { x: EXTENSION_FRAME_WIDTH + 100, y: 480 };
const GRID_PAD = 600;
const CONTROLS = "button, a, [data-canvas-toolbar]";

const clampScale = (s: number) => Math.min(Math.max(s, MIN_SCALE), MAX_SCALE);

function zoomAround(view: View, s: number, anchor: Point): View {
  const k = s / view.s;
  return { s, x: anchor.x - (anchor.x - view.x) * k, y: anchor.y - (anchor.y - view.y) * k };
}

function centeredOn(point: Point, s: number, width: number, height: number): View {
  return { s, x: width / 2 - point.x * s, y: height / 2 - point.y * s };
}

function gridImage(minorAlpha: number) {
  return [
    `radial-gradient(circle, color-mix(in oklch, hsl(var(--foreground)) ${minorAlpha}%, transparent) 1px, transparent 1.5px)`,
    "radial-gradient(circle, color-mix(in oklch, hsl(var(--foreground)) 24%, transparent) 1.25px, transparent 1.75px)",
  ].join(", ");
}

function gridState(view: View) {
  const minor = GRID * view.s;
  const major = minor * 4;
  const alpha = Math.round(Math.min(Math.max((minor - 8) / 10, 0), 1) * 16);
  return { alpha, size: `${minor}px ${minor}px, ${major}px ${major}px` };
}

type Api = {
  zoomBy: (factor: number) => void;
  fit: () => void;
  reset: () => void;
  show: (view: string) => void;
  scale: () => number;
};

type FrameStatus = "loading" | "ready" | "error";

export type ExtensionViewRequest = { view: ExtensionView; nonce: number };

type Props = {
  quotationId: number;
  salesOrderId: number;
  mode: ExtensionCanvasMode;
  records: { quotation: ExtensionRecordInfo; salesOrder: ExtensionRecordInfo } | null;
  viewRequest: ExtensionViewRequest | null;
  onShowView: (view: ExtensionView) => void;
  onModeChange: (mode: ExtensionCanvasMode) => void;
  onUserMove: () => void;
  openRequest: { path: string; nonce: number } | null;
  onPagesChange: (pages: { key: string; title: string }[]) => void;
  quotationReloadKey: number;
  salesOrderReloadKey: number;
  quotationStatus: FrameStatus;
  salesOrderStatus: FrameStatus;
  quotationError: string | null;
  salesOrderError: string | null;
  onQuotationLoad: () => void;
  onSalesOrderLoad: () => void;
  onQuotationRetry: () => void;
  onSalesOrderRetry: () => void;
};

function frameSrc(kind: ExtensionFrameKind, id: number): string {
  const base = kind === "quotation" ? "/app/quotations/edit" : "/app/sales-orders/edit";
  return `${base}/${id}?embed=1`;
}

export function ExtensionStage(props: Props) {
  const {
    quotationId, salesOrderId, mode, records, viewRequest, onShowView, onUserMove,
    quotationReloadKey, salesOrderReloadKey, quotationStatus, salesOrderStatus,
    quotationError, salesOrderError, onQuotationLoad, onSalesOrderLoad,
    onQuotationRetry, onSalesOrderRetry, openRequest, onPagesChange,
  } = props;
  const hand = mode === "hand";
  const viewport = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const zoomLabel = useRef<HTMLSpanElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const movedRef = useRef(false);
  const onUserMoveRef = useRef(onUserMove);
  const [engineReady, setEngineReady] = useState(false);
  const [positions, setPositions] = useState<Positions>(loadPositions);
  const [sizes, setSizes] = useState<Sizes>({});
  const [active, setActive] = useState<string>("quotation");
  const [pages, setPages] = useState<PageCard[]>([]);
  const pagesRef = useRef<PageCard[]>([]);
  const cardDrag = useRef<{ kind: string; x: number; y: number; from: Point; moved: boolean } | null>(null);

  useEffect(() => {
    onUserMoveRef.current = onUserMove;
  }, [onUserMove]);

  useEffect(() => {
    const vp = viewport.current;
    const layer = world.current;
    const zoomText = zoomLabel.current;
    const gridLayer = gridRef.current;
    if (!vp || !layer || !zoomText || !gridLayer) return;
    let gridScale = -1;
    let settle = 0;
    const reduce = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = vp.clientWidth;
    let height = vp.clientHeight;
    let view = centeredOn(HOME, 1, width, height);
    let gridAlpha = -1;
    let percent = -1;

    // The dots are painted for one scale, then moved and stretched by the GPU.
    const paintGrid = () => {
      gridScale = view.s;
      const minor = GRID * view.s;
      const major = minor * 4;
      const { alpha, size } = gridState(view);
      if (alpha !== gridAlpha) {
        gridLayer.style.backgroundImage = gridImage(alpha);
        gridAlpha = alpha;
      }
      gridLayer.style.backgroundSize = size;
      gridLayer.style.backgroundPosition = `${GRID_PAD - minor / 2}px ${GRID_PAD - minor / 2}px, ${GRID_PAD - major / 2}px ${GRID_PAD - major / 2}px`;
    };
    const placeGrid = () => {
      const k = view.s / gridScale;
      const major = GRID * 4 * view.s;
      const offsetX = (((view.x % major) + major) % major) + GRID_PAD * (1 - k);
      const offsetY = (((view.y % major) + major) % major) + GRID_PAD * (1 - k);
      gridLayer.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0) scale(${k})`;
    };

    const paint = () => {
      vp.dataset.moving = "";
      window.clearTimeout(settle);
      settle = window.setTimeout(() => {
        delete vp.dataset.moving;
        paintGrid();
        placeGrid();
      }, 350);
      layer.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.s})`;
      const ratio = view.s / gridScale;
      if (gridScale <= 0 || ratio < 0.8 || ratio > 1.5) paintGrid();
      placeGrid();
      const next = Math.round(view.s * 100);
      if (next !== percent) {
        zoomText.textContent = `${next}%`;
        percent = next;
      }
    };

    const moved = () => {
      movedRef.current = true;
      onUserMoveRef.current();
    };

    let flight: { controls: AnimationPlaybackControls; target: View } | null = null;
    const stopFlight = () => {
      flight?.controls.stop();
      flight = null;
    };

    let coast = 0;
    const stopMomentum = () => {
      cancelAnimationFrame(coast);
      coast = 0;
    };
    const startMomentum = (vx: number, vy: number) => {
      let last = performance.now();
      const step = (now: number) => {
        const dt = Math.max(0, Math.min(now - last, 32));
        last = now;
        view = { ...view, x: view.x + vx * dt, y: view.y + vy * dt };
        paint();
        const decay = FRICTION ** dt;
        vx *= decay;
        vy *= decay;
        coast = Math.hypot(vx, vy) > 0.01 ? requestAnimationFrame(step) : 0;
      };
      coast = requestAnimationFrame(step);
    };

    const flyTo = (target: View, anchor?: Point) => {
      stopMomentum();
      stopFlight();
      if (reduce()) {
        view = target;
        paint();
        return;
      }
      const from = view;
      const scaleAt = (p: number) => from.s * (target.s / from.s) ** p;
      const fromCenter = { x: (width / 2 - from.x) / from.s, y: (height / 2 - from.y) / from.s };
      const toCenter = { x: (width / 2 - target.x) / target.s, y: (height / 2 - target.y) / target.s };
      const controls = animate(0, 1, {
        ...VIEW_SPRING,
        onUpdate: (p) => {
          const s = scaleAt(p);
          view = anchor
            ? zoomAround(from, s, anchor)
            : centeredOn(
                {
                  x: fromCenter.x + (toCenter.x - fromCenter.x) * p,
                  y: fromCenter.y + (toCenter.y - fromCenter.y) * p,
                },
                s,
                width,
                height
              );
          paint();
        },
        onComplete: () => {
          view = target;
          paint();
          flight = null;
        },
      });
      flight = { controls, target };
    };

    const zoomTo = (factor: number, anchor: Point) => {
      const base = flight?.target ?? view;
      const s = clampScale(base.s * factor);
      if (s === view.s && !flight) return;
      moved();
      flyTo(zoomAround(view, s, anchor), anchor);
    };

    const center = () => ({ x: width / 2, y: height / 2 });

    const fit = () => {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const el of layer.querySelectorAll<HTMLElement>(".xc-item")) {
        minX = Math.min(minX, el.offsetLeft);
        minY = Math.min(minY, el.offsetTop);
        maxX = Math.max(maxX, el.offsetLeft + el.offsetWidth);
        maxY = Math.max(maxY, el.offsetTop + el.offsetHeight);
      }
      if (minX === Infinity) return;
      const s = clampScale(
        Math.min((width - FIT_PADDING * 2) / (maxX - minX), (height - FIT_PADDING * 2) / (maxY - minY), 1)
      );
      flyTo(centeredOn({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, s, width, height));
    };

    const reset = () => flyTo(centeredOn(HOME, 1, width, height));

    // Both screens, or one screen filled to the width and aligned to its top.
    const show = (target: string) => {
      if (target === "fit") return fit();
      const card = layer.querySelector<HTMLElement>(`[data-kind="${target}"]`);
      if (!card) return;
      const position = { x: card.offsetLeft, y: card.offsetTop };
      const s = clampScale(Math.min(1, (width - FIT_PADDING * 2) / EXTENSION_FRAME_WIDTH));
      flyTo({ s, x: width / 2 - (position.x + EXTENSION_FRAME_WIDTH / 2) * s, y: FIT_PADDING - position.y * s });
    };

    const panBy = (dx: number, dy: number) => {
      moved();
      const base = flight?.target ?? view;
      flyTo({ ...base, x: base.x + dx, y: base.y + dy });
    };

    api.current = { zoomBy: (factor) => zoomTo(factor, center()), fit, reset, show, scale: () => view.s };

    const pointers = new Map<number, Point>();
    let samples: { t: number; x: number; y: number }[] = [];
    let pinched = false;
    let travel = 0;
    let lastPanEnd = -Infinity;
    let origin: Point = { x: 0, y: 0 };

    const local = (e: { clientX: number; clientY: number }) => ({ x: e.clientX - origin.x, y: e.clientY - origin.y });

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if ((e.target as Element).closest(CONTROLS)) return;
      stopMomentum();
      // A press on a card belongs to the card: it moves the card, not the canvas.
      if ((e.target as Element).closest(".xc-item")) {
        stopFlight();
        return;
      }
      stopFlight();
      if (pointers.size === 0) {
        const rect = vp.getBoundingClientRect();
        origin = { x: rect.left, y: rect.top };
        pinched = false;
        travel = 0;
      }
      vp.setPointerCapture(e.pointerId);
      const p = local(e);
      pointers.set(e.pointerId, p);
      if (pointers.size > 1) pinched = true;
      samples = [{ t: e.timeStamp, ...p }];
      vp.dataset.dragging = "";
    };

    const onPointerMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const next = local(e);
      travel += Math.abs(next.x - prev.x) + Math.abs(next.y - prev.y);
      if (travel > 4) moved();
      if (pointers.size === 1) {
        view = { ...view, x: view.x + next.x - prev.x, y: view.y + next.y - prev.y };
        samples.push({ t: e.timeStamp, ...next });
        while (samples.length > 2 && e.timeStamp - samples[0].t > VELOCITY_WINDOW) samples.shift();
      } else {
        let other = prev;
        for (const [id, p] of pointers) {
          if (id !== e.pointerId) {
            other = p;
            break;
          }
        }
        const before = Math.hypot(prev.x - other.x, prev.y - other.y);
        const after = Math.hypot(next.x - other.x, next.y - other.y);
        const midBefore = { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 };
        const midAfter = { x: (next.x + other.x) / 2, y: (next.y + other.y) / 2 };
        const s = clampScale(view.s * (before > 0 ? after / before : 1));
        const zoomed = zoomAround(view, s, midBefore);
        view = { s, x: zoomed.x + midAfter.x - midBefore.x, y: zoomed.y + midAfter.y - midBefore.y };
      }
      pointers.set(e.pointerId, next);
      paint();
    };

    const onPointerEnd = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      if (pointers.size > 0) {
        const [remaining] = pointers.values();
        samples = [{ t: e.timeStamp, ...remaining }];
        return;
      }
      delete vp.dataset.dragging;
      if (travel > 4) lastPanEnd = e.timeStamp;
      if (pinched || reduce() || e.type === "pointercancel") return;
      const first = samples[0];
      const last = samples[samples.length - 1];
      if (!first || !last || e.timeStamp - last.t > STALE_RELEASE) return;
      const dt = last.t - first.t;
      if (dt <= 0) return;
      const vx = (last.x - first.x) / dt;
      const vy = (last.y - first.y) / dt;
      if (Math.hypot(vx, vy) > MIN_FLICK) startMomentum(vx, vy);
    };

    let pageScrolledAt = -Infinity;
    const onPageScroll = () => {
      pageScrolledAt = performance.now();
    };

    const onWheel = (e: WheelEvent) => {
      const zoom = e.ctrlKey || e.metaKey;
      if (!zoom && performance.now() - pageScrolledAt < PAGE_SCROLL_GRACE) return;
      e.preventDefault();
      stopMomentum();
      moved();
      const rect = vp.getBoundingClientRect();
      const anchor = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      const unit = e.deltaMode === 1 ? LINE_HEIGHT : 1;
      let dx = e.deltaX * unit;
      let dy = e.deltaY * unit;
      const notch = e.deltaMode === 1 || (dx === 0 && Math.abs(dy) >= 40 && Number.isInteger(dy));
      if (zoom) {
        if (notch) {
          zoomTo(Math.exp(-dy * WHEEL_SPEED), anchor);
          return;
        }
        stopFlight();
        view = zoomAround(view, clampScale(view.s * Math.exp(-dy * PINCH_SPEED)), anchor);
        paint();
        return;
      }
      if (e.shiftKey && dx === 0) [dx, dy] = [dy, 0];
      if (notch) {
        panBy(-dx, -dy);
        return;
      }
      stopFlight();
      view = { ...view, x: view.x - dx, y: view.y - dy };
      paint();
    };

    const onDoubleClick = (e: MouseEvent) => {
      if ((e.target as Element).closest(CONTROLS)) return;
      if (e.timeStamp - lastPanEnd < 400) return;
      const rect = vp.getBoundingClientRect();
      zoomTo(e.shiftKey ? 0.5 : 2, { x: e.clientX - rect.left, y: e.clientY - rect.top });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target !== vp || e.metaKey || e.ctrlKey || e.altKey) return;
      const pan = e.shiftKey ? KEY_PAN * 3 : KEY_PAN;
      const actions: Record<string, () => void> = {
        ArrowLeft: () => panBy(pan, 0),
        ArrowRight: () => panBy(-pan, 0),
        ArrowUp: () => panBy(0, pan),
        ArrowDown: () => panBy(0, -pan),
        "+": () => zoomTo(BUTTON_ZOOM, center()),
        "=": () => zoomTo(BUTTON_ZOOM, center()),
        "-": () => zoomTo(1 / BUTTON_ZOOM, center()),
        _: () => zoomTo(1 / BUTTON_ZOOM, center()),
        "0": reset,
      };
      const action = actions[e.key];
      if (!action) return;
      e.preventDefault();
      action();
    };

    const resize = new ResizeObserver(() => {
      const w = vp.clientWidth;
      const h = vp.clientHeight;
      if (w === width && h === height) return;
      view = { ...view, x: view.x + (w - width) / 2, y: view.y + (h - height) / 2 };
      width = w;
      height = h;
      paint();
    });

    // Pan requests coming from inside a form (middle or Space drag).
    const onFramePan = (event: Event) => {
      const by = (event as CustomEvent<Point>).detail;
      stopMomentum();
      stopFlight();
      moved();
      view = { ...view, x: view.x + by.x, y: view.y + by.y };
      paint();
    };
    vp.addEventListener("xc-pan", onFramePan);

    paint();
    resize.observe(vp);
    vp.addEventListener("pointerdown", onPointerDown);
    vp.addEventListener("pointermove", onPointerMove);
    vp.addEventListener("pointerup", onPointerEnd);
    vp.addEventListener("pointercancel", onPointerEnd);
    vp.addEventListener("wheel", onWheel, { passive: false });
    vp.addEventListener("dblclick", onDoubleClick);
    vp.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onPageScroll, { passive: true, capture: true });
    vp.focus({ preventScroll: true });
    setEngineReady(true);
    return () => {
      window.removeEventListener("scroll", onPageScroll, { capture: true });
      window.clearTimeout(settle);
      resize.disconnect();
      stopMomentum();
      stopFlight();
      api.current = null;
      vp.removeEventListener("xc-pan", onFramePan);
      vp.removeEventListener("pointerdown", onPointerDown);
      vp.removeEventListener("pointermove", onPointerMove);
      vp.removeEventListener("pointerup", onPointerEnd);
      vp.removeEventListener("pointercancel", onPointerEnd);
      vp.removeEventListener("wheel", onWheel);
      vp.removeEventListener("dblclick", onDoubleClick);
      vp.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (viewRequest) api.current?.show(viewRequest.view);
  }, [viewRequest]);

  // Fit both screens on open, and once more after they load, unless the user already moved.
  const bothReady = quotationStatus === "ready" && salesOrderStatus === "ready";
  useEffect(() => {
    if (!engineReady || movedRef.current) return;
    const timer = window.setTimeout(() => {
      if (!movedRef.current) api.current?.fit();
    }, bothReady ? 1500 : 80);
    return () => window.clearTimeout(timer);
  }, [bothReady, engineReady]);

  const nodes = useMemo<Frame[]>(() => {
    const frame = (
      kind: ExtensionFrameKind,
      position: { x: number; y: number },
      data: Omit<ExtensionFrameNodeData, "kind" | "hand" | "onFocus">
    ): Frame => ({ position, data: { ...data, kind, hand, onFocus: onShowView } });
    return [
      frame("quotation", QUOTATION_POSITION, {
        title: "Quotation",
        src: frameSrc("quotation", quotationId),
        reloadKey: quotationReloadKey,
        status: quotationStatus,
        error: quotationError,
        recordNumber: records?.quotation.number ?? "",
        recordStatus: records?.quotation.status ?? "",
        onLoad: onQuotationLoad,
        onRetry: onQuotationRetry,
      }),
      frame("sales-order", SALES_ORDER_POSITION, {
        title: "Sales Order",
        src: frameSrc("sales-order", salesOrderId),
        reloadKey: salesOrderReloadKey,
        status: salesOrderStatus,
        error: salesOrderError,
        recordNumber: records?.salesOrder.number ?? "",
        recordStatus: records?.salesOrder.status ?? "",
        hold: quotationStatus === "loading",
        onLoad: onSalesOrderLoad,
        onRetry: onSalesOrderRetry,
      }),
    ];
  }, [
    hand,
    onShowView,
    records,
    onQuotationLoad,
    onQuotationRetry,
    onSalesOrderLoad,
    onSalesOrderRetry,
    quotationError,
    quotationId,
    quotationReloadKey,
    quotationStatus,
    salesOrderError,
    salesOrderId,
    salesOrderReloadKey,
    salesOrderStatus,
  ]);

  // Track each card's real size so the lines stay attached.
  useEffect(() => {
    const cards = world.current?.querySelectorAll<HTMLElement>(".xc-item");
    if (!cards) return;
    const observer = new ResizeObserver(() => {
      const next: Sizes = {};
      cards.forEach((card) => {
        next[card.dataset.kind as string] = { width: card.offsetWidth, height: card.offsetHeight };
      });
      setSizes(next);
    });
    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [pages]);

  // Forms load and reload on their own, so hook each new document as it appears.
  useEffect(() => {
    const stage = viewport.current;
    if (!stage) return;
    const hooked = new Map<Document, () => void>();
    const timer = window.setInterval(() => {
      stage.querySelectorAll("iframe").forEach((iframe) => {
        const doc = iframe.contentDocument;
        if (!doc || hooked.has(doc) || iframe.contentWindow?.location.href === "about:blank") return;
        hooked.set(doc, attachFrameBridge(iframe, stage));
      });
    }, 500);
    return () => {
      window.clearInterval(timer);
      hooked.forEach((detach) => detach());
    };
  }, []);

  const activeRef = useRef("quotation");
  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    onPagesChange(pages.map((page) => ({ key: page.key, title: pageTitle(page.path) })));
  }, [onPagesChange, pages]);

  // Put a page on the board, linked to the card it came from. Already open: go to it.
  const openPage = useCallback(
    (path: string, from: string) => {
      const record = path.split("?")[0];
      const existing =
        record === `/quotations/edit/${quotationId}`
          ? "quotation"
          : record === `/sales-orders/edit/${salesOrderId}`
            ? "sales-order"
            : pagesRef.current.find((page) => page.path.split("?")[0] === record)?.key;
      movedRef.current = true;
      if (existing) {
        setActive(existing);
        onShowView(existing);
        return;
      }
      const key = `page-${Date.now()}`;
      const cards = Array.from(world.current?.querySelectorAll<HTMLElement>(".xc-item") ?? []);
      const right = Math.max(...cards.map((card) => card.offsetLeft + card.offsetWidth));
      const top = cards.find((card) => card.dataset.kind === from)?.offsetTop ?? 0;
      pagesRef.current = [...pagesRef.current, { key, path, from }];
      setPositions((current) => ({ ...current, [key]: { x: right + 200, y: top } }));
      setPages(pagesRef.current);
      setActive(key);
      extensionLog("OPEN", `${pageTitle(path)} from ${from}`);
      window.setTimeout(() => onShowView(key), 80);
    },
    [onShowView, quotationId, salesOrderId]
  );

  // A card asked to open another page.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.data?.type !== EMBED_OPEN_MESSAGE) return;
      const path = boardPath(String(event.data.path || ""));
      const source = Array.from(viewport.current?.querySelectorAll("iframe") ?? []).find(
        (iframe) => iframe.contentWindow === event.source
      );
      const from = source?.closest<HTMLElement>(".xc-item")?.dataset.kind;
      if (path && from) openPage(path, from);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [openPage]);

  // The "+" menu: link the new page to the card in use.
  const handledOpen = useRef(0);
  useEffect(() => {
    if (!openRequest || openRequest.nonce === handledOpen.current) return;
    handledOpen.current = openRequest.nonce;
    const from = activeRef.current;
    const known = from === "quotation" || from === "sales-order" || pagesRef.current.some((page) => page.key === from);
    openPage(openRequest.path, known ? from : "quotation");
  }, [openPage, openRequest]);

  const closePage = (key: string) => {
    // Cards opened from this one move up to its parent, so no line is left dangling.
    const closed = pagesRef.current.find((page) => page.key === key);
    pagesRef.current = pagesRef.current
      .filter((page) => page.key !== key)
      .map((page) => (page.from === key && closed ? { ...page, from: closed.from } : page));
    setPages(pagesRef.current);
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(LAYOUT_KEY, JSON.stringify(positions));
      } catch {
        /* the layout is just not remembered */
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [positions]);

  const moveCard = (kind: string, point: Point) =>
    setPositions((current) => ({ ...current, [kind]: point }));

  const startCardDrag = (kind: string, event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as Element).closest(CONTROLS)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setActive(kind);
    cardDrag.current = { kind, x: event.clientX, y: event.clientY, from: positions[kind], moved: false };
  };

  const dragCard = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = cardDrag.current;
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    if (!drag.moved) {
      drag.moved = true;
      if (viewport.current) viewport.current.dataset.carding = "";
      movedRef.current = true;
      onUserMove();
    }
    const scale = api.current?.scale() ?? 1;
    moveCard(drag.kind, { x: drag.from.x + dx / scale, y: drag.from.y + dy / scale });
  };

  const endCardDrag = () => {
    delete viewport.current?.dataset.carding;
    cardDrag.current = null;
  };

  const nudgeCard = (kind: string, event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const by = moves[event.key];
    if (!by) return;
    event.preventDefault();
    const step = MOVE_STEP * (event.shiftKey ? 4 : 1);
    movedRef.current = true;
    moveCard(kind, { x: positions[kind].x + by[0] * step, y: positions[kind].y + by[1] * step });
  };

  useEffect(() => (viewport.current ? startExtensionLog(viewport.current) : undefined), []);
  useEffect(() => extensionLog("MODE", mode), [mode]);
  useEffect(() => extensionLog("FRAME", `quotation ${quotationStatus} ${quotationError ?? ""}`), [quotationStatus, quotationError]);
  useEffect(() => extensionLog("FRAME", `sales-order ${salesOrderStatus} ${salesOrderError ?? ""}`), [salesOrderStatus, salesOrderError]);

  const tidy = () => {
    setPositions({
      ...DEFAULT_POSITIONS,
      ...Object.fromEntries(
        pages.map((page, index) => [page.key, { x: (index + 2) * (EXTENSION_FRAME_WIDTH + 200), y: 0 }])
      ),
    });
    window.setTimeout(() => onShowView("fit"), 50);
  };

  const links = [{ key: "sales-order", from: "quotation" }, ...pages].flatMap(({ key, from }) => {
    if (!sizes[from] || !sizes[key] || !positions[from] || !positions[key]) return [];
    return [{ key, ...linkBetween({ ...positions[from], ...sizes[from] }, { ...positions[key], ...sizes[key] }) }];
  });

  return (
    <div
      ref={viewport}
      className="xc-viewport"
      role="region"
      aria-roledescription="canvas"
      aria-label="Quotation and sales order canvas"
      tabIndex={0}
    >
      <div ref={gridRef} className="xc-grid" aria-hidden="true" />
      <div ref={world} className="xc-world">
        {links.map((link) => (
          <Fragment key={link.key}>
            <svg className="xc-edge" width="1" height="1" aria-hidden="true">
              <path className="xc-edge__line" d={link.path} />
              <path className="xc-edge__arrow" d={link.arrow} />
              <circle className="xc-edge__dot" cx={link.from.x} cy={link.from.y} r="9" />
            </svg>
            <span className="xc-edge-label" style={{ left: link.label.x, top: link.label.y }}>
              Linked
            </span>
          </Fragment>
        ))}
        {nodes.map((node) => {
          const kind = node.data.kind;
          return (
            <div
              key={kind}
              data-kind={kind}
              className={`xc-item${active === kind ? " is-active" : ""}`}
              style={{ left: positions[kind].x, top: positions[kind].y }}
              tabIndex={0}
              aria-label={`${node.data.title} card. Arrow keys move it.`}
              onPointerDown={(event) => startCardDrag(kind, event)}
              onPointerMove={dragCard}
              onPointerUp={endCardDrag}
              onPointerCancel={endCardDrag}
              onKeyDown={(event) => nudgeCard(kind, event)}
            >
              <ExtensionFrameNode data={node.data} />
            </div>
          );
        })}
        {pages.map((page) => (
          <div
            key={page.key}
            data-kind={page.key}
            className={`xc-item${active === page.key ? " is-active" : ""}`}
            style={{ left: positions[page.key]?.x ?? 0, top: positions[page.key]?.y ?? 0 }}
            tabIndex={0}
            aria-label={`${pageTitle(page.path)} card. Arrow keys move it.`}
            onPointerDown={(event) => startCardDrag(page.key, event)}
            onPointerMove={dragCard}
            onPointerUp={endCardDrag}
            onPointerCancel={endCardDrag}
            onKeyDown={(event) => nudgeCard(page.key, event)}
          >
            <ExtensionPageCard
              path={page.path}
              hand={hand}
              onFocus={() => {
                setActive(page.key);
                onShowView(page.key);
              }}
              onClose={() => closePage(page.key)}
            />
          </div>
        ))}
      </div>

      <ExtensionLoading quotationStatus={quotationStatus} salesOrderStatus={salesOrderStatus} />

      <p className="xc-hint">{hand ? "Drag a card to move it, drag the background or scroll to pan" : "Scroll to pan, Ctrl + scroll to zoom, Space or middle drag to move"}</p>

      <div data-canvas-toolbar className="xc-toolbar">
        <button type="button" aria-label="Zoom out" className="xc-tool" onClick={() => api.current?.zoomBy(1 / BUTTON_ZOOM)}>
          <ToolIcon d="M5 12h14" />
        </button>
        <button
          type="button"
          aria-label="Reset zoom"
          className="xc-tool xc-tool--zoom"
          onClick={() => {
            movedRef.current = true;
            api.current?.reset();
          }}
        >
          <span ref={zoomLabel}>100%</span>
        </button>
        <button type="button" aria-label="Zoom in" className="xc-tool" onClick={() => api.current?.zoomBy(BUTTON_ZOOM)}>
          <ToolIcon d="M5 12h14M12 5v14" />
        </button>
        <span aria-hidden="true" className="xc-divider" />
        <button type="button" className="xc-tool xc-tool--fit" onClick={() => onShowView("fit")}>
          Fit
        </button>
        <button type="button" className="xc-tool xc-tool--fit" title="Put the cards back in a row" onClick={tidy}>
          Tidy
        </button>
        <button
          type="button"
          className="xc-tool xc-tool--fit"
          title="Download log (.txt). Shift + click clears it."
          onClick={(event) => (event.shiftKey ? clearExtensionLog() : downloadExtensionLog())}
        >
          Log
        </button>
      </div>
    </div>
  );
}

function ToolIcon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
