import React, { useContext } from "react";
import type { Node, NodeProps } from "@xyflow/react";
import type { ExtensionFrameKind } from "./extensionCanvas.types";
import { ExtensionFrameRegistryContext } from "./extensionFrameRegistry";

export const EXTENSION_FRAME_WIDTH = 1440;
export const EXTENSION_FRAME_HEIGHT = 900;

export type ExtensionFrameNodeData = {
  kind: ExtensionFrameKind;
  title: string;
  src: string;
  reloadKey: number;
  hand: boolean;
  status: "loading" | "ready" | "error";
  error: string | null;
  onLoad: () => void;
  onRetry: () => void;
};

export type ExtensionFrameFlowNode = Node<ExtensionFrameNodeData, "frame">;

export const ExtensionFrameNode: React.FC<NodeProps<ExtensionFrameFlowNode>> = ({ data }) => {
  const registry = useContext(ExtensionFrameRegistryContext);
  return (
    <div className="extension-frame-node">
      <div className="extension-frame-node__label">{data.title}</div>
      {data.kind === "quotation" ? (
        <svg className="extension-cable" width="80" height="90" aria-hidden="true">
          <path d="M 0 10 C 34 70, 46 70, 80 10" fill="none" stroke="#8b0000" strokeWidth="3" strokeLinecap="round" />
          <circle cx="0" cy="10" r="7" fill="#fff" stroke="#8b0000" strokeWidth="3" />
          <circle cx="80" cy="10" r="7" fill="#fff" stroke="#8b0000" strokeWidth="3" />
        </svg>
      ) : null}
      <div className="extension-frame-node__viewport">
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
              <p>Loading {data.title}…</p>
            )}
          </div>
        ) : null}
        <iframe
          key={data.reloadKey}
          ref={(node) => registry?.setFrame(data.kind, node)}
          className="extension-frame-node__iframe"
          title={data.title}
          src={data.src}
          width={EXTENSION_FRAME_WIDTH}
          height={EXTENSION_FRAME_HEIGHT}
          onLoad={data.onLoad}
          style={{ pointerEvents: data.hand ? "none" : "auto" }}
        />
        {data.hand ? <div className="extension-frame-node__hand-cover" /> : null}
      </div>
    </div>
  );
};
