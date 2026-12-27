import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EMBED_READY_MESSAGE, EMBED_SAVED_MESSAGE } from "../../lib/embedMode";
import { readEmbeddedFormDirty } from "./embedFormBridge";
import { ExtensionStage, type ExtensionViewRequest } from "./ExtensionStage";
import type { ExtensionCanvasMode, ExtensionFrameKind, ExtensionView } from "./extensionCanvas.types";
import { ExtensionFrameRegistryContext } from "./extensionFrameRegistry";
import { quotationService } from "../../api/quotationService";
import { salesOrderService } from "../../api/salesOrderService";
import {
  readExtensionRecordInfo,
  readExtensionRecordRevisions,
  type ExtensionRecordInfo,
} from "./loadQuotationExtensionGraph";
import { ExtensionHowItWorksPanel } from "./ExtensionHowItWorksPanel";
import {
  hasSeenExtensionTour,
  markExtensionTourSeen,
  probeExtensionTourVideo,
} from "../../lib/extensionTourStorage";
import "./extensionCanvas.css";
import { ExtensionThemeToggle } from "./ExtensionThemeToggle";
import { ExtensionViewTabs } from "./ExtensionViewTabs";
import { ExtensionAddPage } from "./ExtensionAddPage";
import { ExtensionModeToolbar } from "./ExtensionModeToolbar";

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
  const [viewRequest, setViewRequest] = useState<ExtensionViewRequest | null>(null);
  const [activeView, setActiveView] = useState<ExtensionView | null>("fit");
  const [pageTabs, setPageTabs] = useState<{ key: string; title: string }[]>([]);
  const [openRequest, setOpenRequest] = useState<{ path: string; nonce: number } | null>(null);
  const openFromMenu = useCallback(
    (path: string) => setOpenRequest((previous) => ({ path, nonce: (previous?.nonce ?? 0) + 1 })),
    []
  );
  const [records, setRecords] = useState<{ quotation: ExtensionRecordInfo; salesOrder: ExtensionRecordInfo } | null>(null);
  const [savedTick, setSavedTick] = useState(0);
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
      setSavedTick((value) => value + 1);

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
      }, 90000),
      window.setTimeout(() => {
        if (salesOrderStatus === "loading") {
          setSalesOrderStatus("error");
          setSalesOrderError("The sales order screen timed out.");
        }
      }, 90000),
    ];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [open, quotationReloadKey, salesOrderReloadKey, quotationStatus, salesOrderStatus]);

  const showView = useCallback((view: ExtensionView) => {
    setActiveView(view);
    setViewRequest((previous) => ({ view, nonce: (previous?.nonce ?? 0) + 1 }));
  }, []);
  const clearActiveView = useCallback(() => setActiveView(null), []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void readExtensionRecordInfo(quotationId, salesOrderId)
      .then((info) => {
        if (!cancelled) setRecords(info);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, quotationId, salesOrderId, quotationReloadKey, salesOrderReloadKey, savedTick]);

  useEffect(() => {
    if (!open) return;
    const onShortcut = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      const key = event.key.toLowerCase();
      if (key === "1" || key === "f") showView("fit");
      else if (key === "2") showView("quotation");
      else if (key === "3") showView("sales-order");
      else if (key === "h") setMode("hand");
      else if (key === "e") setMode("edit");
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [open, showView]);

  const requestClose = useCallback(() => {
    const frames = Array.from(document.querySelectorAll<HTMLIFrameElement>(".extension-canvas-overlay iframe"));
    if (frames.some((frame) => readEmbeddedFormDirty(frame))) {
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
        <div className="xc-tabsbar">
          <ExtensionViewTabs value={activeView} pages={pageTabs} onChange={showView} />
          <ExtensionAddPage onOpen={openFromMenu} />
        </div>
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
            <ExtensionStage
              quotationId={quotationId}
              salesOrderId={salesOrderId}
              mode={mode}
              records={records}
              viewRequest={viewRequest}
              onShowView={showView}
              openRequest={openRequest}
              onPagesChange={setPageTabs}
              onModeChange={setMode}
              onUserMove={clearActiveView}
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
        </ExtensionFrameRegistryContext.Provider>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ExtensionCanvas;
