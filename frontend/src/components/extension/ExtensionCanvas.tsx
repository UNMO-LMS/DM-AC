import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Background,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type NodeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { EMBED_READY_MESSAGE, EMBED_SAVED_MESSAGE } from "../../lib/embedMode";
import { readEmbeddedFormDirty } from "./embedFormBridge";
import {
  ExtensionFrameNode,
  EXTENSION_FRAME_WIDTH,
  type ExtensionFrameFlowNode,
} from "./ExtensionFrameNode";
import type { ExtensionCanvasMode, ExtensionFrameKind } from "./extensionCanvas.types";
import { ExtensionFrameRegistryContext } from "./extensionFrameRegistry";
import { quotationService } from "../../api/quotationService";
import { salesOrderService } from "../../api/salesOrderService";
import { readExtensionRecordRevisions } from "./loadQuotationExtensionGraph";
import { ExtensionHowItWorksPanel } from "./ExtensionHowItWorksPanel";
import {
  hasSeenExtensionTour,
  markExtensionTourSeen,
  probeExtensionTourVideo,
} from "../../lib/extensionTourStorage";
import "./extensionCanvas.css";
import { ExtensionThemeToggle } from "./ExtensionThemeToggle";
import { ExtensionViewTabs } from "./ExtensionViewTabs";
import { ExtensionModeToolbar } from "./ExtensionModeToolbar";

const nodeTypes: NodeTypes = {
  frame: ExtensionFrameNode,
};

const QUOTATION_POSITION = { x: 40, y: 36 };
const SALES_ORDER_POSITION = { x: 40 + EXTENSION_FRAME_WIDTH + 80, y: 36 };

type FrameStatus = "loading" | "ready" | "error";

type Props = {
  open: boolean;
  quotationId: number;
  salesOrderId: number;
  onClose: () => void;
};

type StaleWarning = {
  kind: ExtensionFrameKind;
  message: string;
};

function frameSrc(kind: ExtensionFrameKind, id: number): string {
  const path =
    kind === "quotation"
      ? `/app/quotations/edit/${id}?embed=1`
      : `/app/sales-orders/edit/${id}?embed=1`;
  return path;
}

function ExtensionCanvasInner({
  quotationId,
  salesOrderId,
  mode,
  quotationReloadKey,
  salesOrderReloadKey,
  quotationStatus,
  salesOrderStatus,
  quotationError,
  salesOrderError,
  onQuotationLoad,
  onSalesOrderLoad,
  onQuotationRetry,
  onSalesOrderRetry,
}: {
  quotationId: number;
  salesOrderId: number;
  mode: ExtensionCanvasMode;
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
}) {
  const { setViewport, getViewport, zoomIn, zoomOut, fitView } = useReactFlow();
  const handLayerRef = useRef<HTMLDivElement | null>(null);
  const hand = mode === "hand";
  const openedRef = useRef(false);

  const nodes = useMemo<ExtensionFrameFlowNode[]>(
    () => [
      {
        id: "quotation-frame",
        type: "frame",
        position: QUOTATION_POSITION,
        data: {
          kind: "quotation",
          title: "Quotation",
          src: frameSrc("quotation", quotationId),
          reloadKey: quotationReloadKey,
          hand,
          status: quotationStatus,
          error: quotationError,
          onLoad: onQuotationLoad,
          onRetry: onQuotationRetry,
        },
        draggable: false,
        selectable: false,
      },
      {
        id: "sales-order-frame",
        type: "frame",
        position: SALES_ORDER_POSITION,
        data: {
          kind: "sales-order",
          title: "Sales Order",
          src: frameSrc("sales-order", salesOrderId),
          reloadKey: salesOrderReloadKey,
          hand,
          status: salesOrderStatus,
          error: salesOrderError,
          onLoad: onSalesOrderLoad,
          onRetry: onSalesOrderRetry,
        },
        draggable: false,
        selectable: false,
      },
    ],
    [
      hand,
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
    ]
  );

  useEffect(() => {
    if (openedRef.current) return;
    openedRef.current = true;
    const applyOpeningView = () => {
      const stage = document.querySelector(".extension-canvas-stage");
      const width = stage?.clientWidth || window.innerWidth;
      const zoom = Math.min(0.8, Math.max(0.35, width / (EXTENSION_FRAME_WIDTH + 280)));
      void setViewport({ x: 16, y: 12, zoom }, { duration: 0 });
    };
    const frame = window.requestAnimationFrame(applyOpeningView);
    const timer = window.setTimeout(applyOpeningView, 80);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [setViewport]);

  useEffect(() => {
    const onToolbar = (event: Event) => {
      const action = (event as CustomEvent<string>).detail;
      window.cancelAnimationFrame(glideRef.current);
      if (action === "in") zoomIn({ duration: 300 });
      if (action === "out") zoomOut({ duration: 300 });
      if (action === "fit") void fitView({ padding: 0.12, duration: 200 });
      if (action === "quotation" || action === "sales-order") void fitView({ nodes: [{ id: `${action}-frame` }], padding: 0.06, duration: 250 });
    };
    window.addEventListener("mrp-extension-zoom", onToolbar);
    return () => window.removeEventListener("mrp-extension-zoom", onToolbar);
  }, [fitView, zoomIn, zoomOut]);

  const panRef = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const glideRef = useRef(0);
  const trailRef = useRef<{ t: number; x: number; y: number }[]>([]);
  useEffect(() => () => window.cancelAnimationFrame(glideRef.current), []);

  useEffect(() => {
    const layer = handLayerRef.current;
    if (!layer || !hand) return;
    let target = 0;
    let frame = 0;
    let pointerX = 0;
    let pointerY = 0;
    const step = () => {
      const view = getViewport();
      const eased = view.zoom + (target - view.zoom) * 0.22;
      const done = Math.abs(target - eased) < 0.001;
      const zoom = done ? target : eased;
      const k = zoom / view.zoom;
      void setViewport({ x: pointerX - (pointerX - view.x) * k, y: pointerY - (pointerY - view.y) * k, zoom });
      frame = done ? 0 : window.requestAnimationFrame(step);
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      window.cancelAnimationFrame(glideRef.current);
      const bounds = layer.getBoundingClientRect();
      pointerX = event.clientX - bounds.left;
      pointerY = event.clientY - bounds.top;
      const base = frame ? target : getViewport().zoom;
      const speed = event.ctrlKey ? 0.01 : 0.0015;
      target = Math.min(1.4, Math.max(0.25, base * Math.exp(-event.deltaY * speed)));
      if (!frame) frame = window.requestAnimationFrame(step);
    };
    layer.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.cancelAnimationFrame(frame);
      layer.removeEventListener("wheel", onWheel);
    };
  }, [getViewport, hand, setViewport]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={[]}
      nodeTypes={nodeTypes}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      panOnDrag={hand}
      panOnScroll
      zoomOnScroll
      zoomOnPinch
      defaultViewport={{ x: 16, y: 12, zoom: 0.55 }}
      minZoom={0.25}
      maxZoom={1.4}
      proOptions={{ hideAttribution: true }}
      deleteKeyCode={null}
      onMoveStart={() => undefined}
    >
      <Background id="minor" gap={24} size={1.2} color="#64748b" />
      <Background id="major" gap={96} size={2.6} color="#94a3b8" />
      {hand && quotationStatus !== "error" && salesOrderStatus !== "error" ? (
        <div
          ref={handLayerRef}
          className="extension-canvas-hand-layer"
          onPointerDown={(event) => {
            window.cancelAnimationFrame(glideRef.current);
            event.currentTarget.setPointerCapture(event.pointerId);
            const viewport = getViewport();
            panRef.current = { x: event.clientX, y: event.clientY, vx: viewport.x, vy: viewport.y };
            trailRef.current = [{ t: event.timeStamp, x: event.clientX, y: event.clientY }];
          }}
          onPointerMove={(event) => {
            if (!panRef.current) return;
            const trail = trailRef.current;
            trail.push({ t: event.timeStamp, x: event.clientX, y: event.clientY });
            while (trail.length > 2 && event.timeStamp - trail[0].t > 100) trail.shift();
            void setViewport({
              x: panRef.current.vx + (event.clientX - panRef.current.x),
              y: panRef.current.vy + (event.clientY - panRef.current.y),
              zoom: getViewport().zoom,
            });
          }}
          onPointerUp={(event) => {
            if (!panRef.current) return;
            panRef.current = null;
            const first = trailRef.current[0];
            const last = trailRef.current[trailRef.current.length - 1];
            const time = last.t - first.t;
            if (time <= 0 || event.timeStamp - last.t > 50) return;
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
            let speedX = (last.x - first.x) / time;
            let speedY = (last.y - first.y) / time;
            let before = performance.now();
            const glide = (now: number) => {
              const dt = Math.max(0, Math.min(now - before, 32));
              before = now;
              const view = getViewport();
              void setViewport({ x: view.x + speedX * dt, y: view.y + speedY * dt, zoom: view.zoom });
              speedX *= 0.995 ** dt;
              speedY *= 0.995 ** dt;
              if (Math.hypot(speedX, speedY) > 0.01) glideRef.current = window.requestAnimationFrame(glide);
            };
            glideRef.current = window.requestAnimationFrame(glide);
          }}
          onPointerCancel={() => {
            panRef.current = null;
          }}
        />
      ) : null}
    </ReactFlow>
  );
}

const ExtensionCanvas: React.FC<Props> = ({ open, quotationId, salesOrderId, onClose }) => {
  const [mode, setMode] = useState<ExtensionCanvasMode>("hand");
  const [helpPanelOpen, setHelpPanelOpen] = useState(false);
  const [videoAvailable, setVideoAvailable] = useState<boolean | null>(null);
  const [quotationReloadKey, setQuotationReloadKey] = useState(0);
  const [salesOrderReloadKey, setSalesOrderReloadKey] = useState(0);
  const [quotationStatus, setQuotationStatus] = useState<FrameStatus>("loading");
  const [salesOrderStatus, setSalesOrderStatus] = useState<FrameStatus>("loading");
  const [quotationError, setQuotationError] = useState<string | null>(null);
  const [salesOrderError, setSalesOrderError] = useState<string | null>(null);
  const [staleWarning, setStaleWarning] = useState<StaleWarning | null>(null);
  const quotationFrameRef = useRef<HTMLIFrameElement | null>(null);
  const salesOrderFrameRef = useRef<HTMLIFrameElement | null>(null);
  const revisionsRef = useRef({ quotation: "", salesOrder: "" });
  const revisionsReadyRef = useRef(false);

  const setQuotationFrame = useCallback((node: HTMLIFrameElement | null) => {
    quotationFrameRef.current = node;
  }, []);
  const setSalesOrderFrame = useCallback((node: HTMLIFrameElement | null) => {
    salesOrderFrameRef.current = node;
  }, []);

  const inspectFrame = useCallback((kind: ExtensionFrameKind) => {
    const frame = kind === "quotation" ? quotationFrameRef.current : salesOrderFrameRef.current;
    try {
      const href = frame?.contentWindow?.location.href || "";
      if (!href || href === "about:blank") return;
      const expectedId = kind === "quotation" ? quotationId : salesOrderId;
      if (!href.includes(`/edit/${expectedId}`)) {
        const message = kind === "quotation" ? "The quotation screen could not be loaded." : "The sales order screen could not be loaded.";
        if (kind === "quotation") {
          setQuotationStatus("error");
          setQuotationError(message);
        } else {
          setSalesOrderStatus("error");
          setSalesOrderError(message);
        }
        return;
      }
      if (href.includes("/login")) {
        const message = "Sign-in is required to open this screen.";
        if (kind === "quotation") {
          setQuotationStatus("error");
          setQuotationError(message);
        } else {
          setSalesOrderStatus("error");
          setSalesOrderError(message);
        }
      }
    } catch {
      const message = "This screen could not be loaded.";
      if (kind === "quotation") {
        setQuotationStatus("error");
        setQuotationError(message);
      } else {
        setSalesOrderStatus("error");
        setSalesOrderError(message);
      }
    }
  }, [quotationId, salesOrderId]);

  const markReady = useCallback((kind: ExtensionFrameKind) => {
    void (async () => {
      const frame = kind === "quotation" ? quotationFrameRef.current : salesOrderFrameRef.current;
      const expectedId = kind === "quotation" ? quotationId : salesOrderId;
      const href = frame?.contentWindow?.location.href || "";
      if (!href.includes(`/edit/${expectedId}`)) {
        const message = kind === "quotation" ? "The quotation screen could not be loaded." : "The sales order screen could not be loaded.";
        if (kind === "quotation") {
          setQuotationStatus("error");
          setQuotationError(message);
        } else {
          setSalesOrderStatus("error");
          setSalesOrderError(message);
        }
        return;
      }
      try {
        if (kind === "quotation") await quotationService.getById(quotationId);
        else await salesOrderService.getById(salesOrderId);
        if (kind === "quotation") {
          setQuotationStatus("ready");
          setQuotationError(null);
        } else {
          setSalesOrderStatus("ready");
          setSalesOrderError(null);
        }
      } catch {
        const message = kind === "quotation" ? "The quotation screen could not be loaded." : "The sales order screen could not be loaded.";
        if (kind === "quotation") {
          setQuotationStatus("error");
          setQuotationError(message);
        } else {
          setSalesOrderStatus("error");
          setSalesOrderError(message);
        }
      }
    })();
  }, [quotationId, salesOrderId]);

  useEffect(() => {
    if (!open) {
      setHelpPanelOpen(false);
      setVideoAvailable(null);
      return;
    }
    let cancelled = false;
    void probeExtensionTourVideo().then((available) => {
      if (cancelled) return;
      setVideoAvailable(available);
      if (available && !hasSeenExtensionTour()) {
        setHelpPanelOpen(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const closeHelpPanel = useCallback(
    (markSeen: boolean) => {
      setHelpPanelOpen(false);
      if (markSeen && videoAvailable) {
        markExtensionTourSeen();
      }
    },
    [videoAvailable]
  );

  const toggleHelpPanel = useCallback(() => {
    if (helpPanelOpen) {
      closeHelpPanel(videoAvailable === true);
    } else {
      setHelpPanelOpen(true);
    }
  }, [closeHelpPanel, helpPanelOpen, videoAvailable]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void readExtensionRecordRevisions(quotationId, salesOrderId)
      .then((revisions) => {
        if (!cancelled) {
          revisionsRef.current = revisions;
          revisionsReadyRef.current = true;
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, quotationId, salesOrderId, quotationReloadKey, salesOrderReloadKey]);

  useEffect(() => {
    if (!open) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string } | null;
      if (!data?.type) return;

      if (data.type === EMBED_READY_MESSAGE) {
        if (event.source === quotationFrameRef.current?.contentWindow) markReady("quotation");
        if (event.source === salesOrderFrameRef.current?.contentWindow) markReady("sales-order");
        return;
      }

      if (data.type !== EMBED_SAVED_MESSAGE) return;
      const savedQuotation = event.source === quotationFrameRef.current?.contentWindow;
      const savedSalesOrder = event.source === salesOrderFrameRef.current?.contentWindow;
      if (!savedQuotation && !savedSalesOrder) return;

      void (async () => {
        try {
          const next = await readExtensionRecordRevisions(quotationId, salesOrderId);
          const previous = revisionsRef.current;
          const hadBaseline = revisionsReadyRef.current;
          revisionsRef.current = next;
          revisionsReadyRef.current = true;
          if (!hadBaseline) return;

          const refreshOther = (kind: ExtensionFrameKind) => {
            const frame = kind === "quotation" ? quotationFrameRef.current : salesOrderFrameRef.current;
            if (readEmbeddedFormDirty(frame)) {
              setStaleWarning({
                kind,
                message:
                  kind === "quotation"
                    ? "The quotation changed and this screen has unsaved edits."
                    : "The sales order changed and this screen has unsaved edits.",
              });
              return;
            }
            setStaleWarning(null);
            if (kind === "quotation") {
              setQuotationStatus("loading");
              setQuotationReloadKey((value) => value + 1);
            } else {
              setSalesOrderStatus("loading");
              setSalesOrderReloadKey((value) => value + 1);
            }
          };

          if (savedQuotation && next.salesOrder && next.salesOrder !== previous.salesOrder) {
            refreshOther("sales-order");
          }
          if (savedSalesOrder && next.quotation && next.quotation !== previous.quotation) {
            refreshOther("quotation");
          }
        } catch {
          /* keep the frames as they are if the revision check fails */
        }
      })();
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [markReady, open, quotationId, salesOrderId]);

  useEffect(() => {
    if (!open) return;
    const timers = [
      window.setTimeout(() => {
        if (quotationStatus === "loading") {
          setQuotationStatus("error");
          setQuotationError("The quotation screen timed out.");
        }
      }, 20000),
      window.setTimeout(() => {
        if (salesOrderStatus === "loading") {
          setSalesOrderStatus("error");
          setSalesOrderError("The sales order screen timed out.");
        }
      }, 20000),
    ];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [open, quotationReloadKey, salesOrderReloadKey, quotationStatus, salesOrderStatus]);

  const requestClose = useCallback(() => {
    const quotationDirty = readEmbeddedFormDirty(quotationFrameRef.current);
    const salesOrderDirty = readEmbeddedFormDirty(salesOrderFrameRef.current);
    if (quotationDirty || salesOrderDirty) {
      const ok = window.confirm("One of these screens has unsaved changes. Close without saving?");
      if (!ok) return;
    }
    if (videoAvailable) {
      markExtensionTourSeen();
    }
    setHelpPanelOpen(false);
    onClose();
  }, [onClose, videoAvailable]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, requestClose]);

  const retryQuotation = useCallback(() => {
    setQuotationError(null);
    setQuotationStatus("loading");
    setQuotationReloadKey((value) => value + 1);
  }, []);
  const retrySalesOrder = useCallback(() => {
    setSalesOrderError(null);
    setSalesOrderStatus("loading");
    setSalesOrderReloadKey((value) => value + 1);
  }, []);

  const onQuotationLoad = useCallback(() => inspectFrame("quotation"), [inspectFrame]);
  const onSalesOrderLoad = useCallback(() => inspectFrame("sales-order"), [inspectFrame]);

  if (!open) return null;

  return createPortal(
    <div className="extension-canvas-overlay" role="dialog" aria-modal="true" aria-label="Extension">
      <div className="extension-canvas-toolbar">
        <h2>Extension</h2>
        <ExtensionViewTabs />
        <div className="extension-canvas-toolbar__actions">
          <button
            type="button"
            className="extension-canvas-help-trigger"
            aria-label="How it works"
            aria-expanded={helpPanelOpen}
            title="How it works"
            onClick={toggleHelpPanel}
          >
            ?
          </button>
          <div className="extension-canvas-zoom">
            <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("mrp-extension-zoom", { detail: "out" }))}>
              Zoom out
            </button>
            <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("mrp-extension-zoom", { detail: "in" }))}>
              Zoom in
            </button>
            <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("mrp-extension-zoom", { detail: "fit" }))}>
              Fit view
            </button>
          </div>
          <ExtensionModeToolbar value={mode} onChange={setMode} />
          <ExtensionThemeToggle />
          <button type="button" className="extension-canvas-close" onClick={requestClose}>
            Close
          </button>
        </div>
      </div>
      {staleWarning ? (
        <div className="extension-canvas-banner">
          <span>{staleWarning.message}</span>
          <button
            type="button"
            onClick={() => {
              const kind = staleWarning.kind;
              setStaleWarning(null);
              if (kind === "quotation") retryQuotation();
              else retrySalesOrder();
            }}
          >
            Refresh
          </button>
        </div>
      ) : null}
      <div className="extension-canvas-body">
        {helpPanelOpen ? (
          <ExtensionHowItWorksPanel
            videoAvailable={videoAvailable === true}
            onSkip={() => closeHelpPanel(videoAvailable === true)}
            onVideoError={() => setVideoAvailable(false)}
          />
        ) : null}
        <div className={`extension-canvas-stage${mode === "hand" ? " is-hand" : " is-edit"}`}>
        <ExtensionFrameRegistryContext.Provider
          value={{
            setFrame: (kind, node) => {
              if (kind === "quotation") setQuotationFrame(node);
              else setSalesOrderFrame(node);
            },
          }}
        >
          <ReactFlowProvider>
            <ExtensionCanvasInner
              quotationId={quotationId}
              salesOrderId={salesOrderId}
              mode={mode}
              quotationReloadKey={quotationReloadKey}
              salesOrderReloadKey={salesOrderReloadKey}
              quotationStatus={quotationStatus}
              salesOrderStatus={salesOrderStatus}
              quotationError={quotationError}
              salesOrderError={salesOrderError}
              onQuotationLoad={onQuotationLoad}
              onSalesOrderLoad={onSalesOrderLoad}
              onQuotationRetry={retryQuotation}
              onSalesOrderRetry={retrySalesOrder}
            />
          </ReactFlowProvider>
        </ExtensionFrameRegistryContext.Provider>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ExtensionCanvas;
