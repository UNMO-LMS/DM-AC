import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { ExternalLink, Maximize2, RotateCw } from "lucide-react";
import type { ExtensionFrameKind } from "./extensionCanvas.types";
import { ExtensionFrameRegistryContext } from "./extensionFrameRegistry";
import { readEmbeddedFormDirty } from "./embedFormBridge";

export const EXTENSION_FRAME_WIDTH = 1440;
export const EXTENSION_FRAME_HEIGHT = 900;
const MAX_FRAME_HEIGHT = 2400;
const MAX_GROWTHS = 4;

export type ExtensionFrameNodeData = {
  kind: ExtensionFrameKind;
  title: string;
  src: string;
  reloadKey: number;
  hand: boolean;
  status: "loading" | "ready" | "error";
  error: string | null;
  recordNumber: string;
  recordStatus: string;
  onLoad: () => void;
  onRetry: () => void;
  onFocus: (kind: ExtensionFrameKind) => void;
};

export const ExtensionFrameNode: React.FC<{ data: ExtensionFrameNodeData }> = ({ data }) => {
  const registry = useContext(ExtensionFrameRegistryContext);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const growthsRef = useRef(0);
  const [height, setHeight] = useState(EXTENSION_FRAME_HEIGHT);
  const [dirty, setDirty] = useState(false);

  const attach = useCallback(
    (node: HTMLIFrameElement | null) => {
      frameRef.current = node;
      registry?.setFrame(data.kind, node);
    },
    [data.kind, registry]
  );

  useEffect(() => {
    growthsRef.current = 0;
    setHeight(EXTENSION_FRAME_HEIGHT);
  }, [data.reloadKey]);

  // Grow the frame to fit its form, and mirror the unsaved state on the header.
  useEffect(() => {
    if (data.status !== "ready") {
      setDirty(false);
      return;
    }
    const sync = () => {
      setDirty(readEmbeddedFormDirty(frameRef.current));
      try {
        const scroller = frameRef.current?.contentDocument?.querySelector<HTMLElement>(".dash-content");
        if (!scroller || growthsRef.current >= MAX_GROWTHS) return;
        const overflow = scroller.scrollHeight - scroller.clientHeight;
        if (overflow <= 8) return;
        growthsRef.current += 1;
        setHeight((value) => Math.min(MAX_FRAME_HEIGHT, value + overflow));
      } catch {
        /* keep the default height */
      }
    };
    const timer = window.setInterval(sync, 1200);
    return () => window.clearInterval(timer);
  }, [data.status, data.reloadKey]);

  return (
    <div className="extension-frame-node">
      <div className="extension-frame-node__header">
        <span className="extension-frame-node__title">{data.title}</span>
        {data.recordNumber ? <span className="extension-frame-node__number">{data.recordNumber}</span> : null}
        {data.recordStatus ? <span className="extension-frame-node__pill">{data.recordStatus}</span> : null}
        {dirty ? <span className="extension-frame-node__pill is-dirty">Unsaved changes</span> : null}
        <div className="extension-frame-node__actions nodrag nopan">
          <button type="button" onClick={() => data.onFocus(data.kind)} title="Focus this screen">
            <Maximize2 size={18} />
          </button>
          <button
            type="button"
            title="Reload this screen"
            onClick={() => {
              if (readEmbeddedFormDirty(frameRef.current) && !window.confirm("Unsaved changes will be lost. Reload?")) return;
              data.onRetry();
            }}
          >
            <RotateCw size={18} />
          </button>
          <a href={data.src.replace("?embed=1", "")} target="_blank" rel="noreferrer" title="Open in a new tab">
            <ExternalLink size={18} />
          </a>
        </div>
      </div>
      {data.kind === "quotation" ? (
        <svg className="extension-cable" width="80" height="90" aria-hidden="true">
          <path className="extension-cable__wire" d="M 0 10 C 34 70, 46 70, 80 10" />
          <circle cx="0" cy="10" r="7" />
          <circle cx="80" cy="10" r="7" />
          <text x="40" y="78" textAnchor="middle">Linked</text>
        </svg>
      ) : null}
      <div className="extension-frame-node__viewport" style={{ height }}>
        {data.status !== "ready" ? (
          <div className="extension-frame-node__state">
            {data.status === "error" ? (
              <>
                <p>{data.error || "This screen could not be loaded."}</p>
                <button type="button" className="nodrag nopan" onClick={data.onRetry}>
                  Retry
                </button>
              </>
            ) : (
              <>
                <span className="extension-frame-node__spinner" aria-hidden="true" />
                <p>Loading {data.title}{"\u2026"}</p>
              </>
            )}
          </div>
        ) : null}
        <iframe
          key={data.reloadKey}
          ref={attach}
          className="extension-frame-node__iframe"
          title={data.title}
          src={data.src}
          width={EXTENSION_FRAME_WIDTH}
          height={height}
          onLoad={data.onLoad}
          style={{ height, pointerEvents: data.hand ? "none" : "auto" }}
        />
        {data.hand && data.status === "ready" ? <div className="extension-frame-node__hand-cover" /> : null}
      </div>
    </div>
  );
};
