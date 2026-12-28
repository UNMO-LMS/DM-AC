import { useEffect, useRef, useState } from "react";
import { ExternalLink, Maximize2, X } from "lucide-react";
import { readEmbeddedFormDirty } from "./embedFormBridge";
import { EXTENSION_FRAME_HEIGHT, EXTENSION_FRAME_WIDTH } from "./ExtensionFrameNode";

export function pageTitle(path: string): string {
  const parts = path.split("?")[0].split("/").filter(Boolean);
  const name = (parts[0] || "page").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const id = parts.slice(1).reverse().find((part) => /^\d+$/.test(part));
  return id ? `${name} #${id}` : name;
}

type Props = { path: string; hand: boolean; onFocus: () => void; onClose: () => void };

// A page opened from another card.
export function ExtensionPageCard({ path, hand, onFocus, onClose }: Props) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [height, setHeight] = useState(EXTENSION_FRAME_HEIGHT);
  const src = `/app${path}${path.includes("?") ? "&" : "?"}embed=1`;

  useEffect(() => {
    let growths = 0;
    const timer = window.setInterval(() => {
      const scroller = frame.current?.contentDocument?.querySelector<HTMLElement>(".dash-content");
      if (!scroller || growths >= 4) return;
      const overflow = scroller.scrollHeight - scroller.clientHeight;
      if (overflow <= 8) return;
      growths += 1;
      setHeight((value) => Math.min(2400, value + overflow));
    }, 1200);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="extension-frame-node">
      <div className="extension-frame-node__header">
        <span className="extension-frame-node__title">{pageTitle(path)}</span>
        <div className="extension-frame-node__actions">
          <button type="button" title="Focus this screen" onClick={onFocus}>
            <Maximize2 size={18} />
          </button>
          <a href={`/app${path}`} target="_blank" rel="noreferrer" title="Open in a new tab">
            <ExternalLink size={18} />
          </a>
          <button
            type="button"
            title="Close this card"
            onClick={() => {
              if (readEmbeddedFormDirty(frame.current) && !window.confirm("Unsaved changes will be lost. Close?")) return;
              onClose();
            }}
          >
            <X size={18} />
          </button>
        </div>
      </div>
      <div className="extension-frame-node__viewport" style={{ height }}>
        {loaded ? null : (
          <div className="extension-frame-node__state">
            <span className="extension-frame-node__spinner" aria-hidden="true" />
            <p>Loading {pageTitle(path)}{"\u2026"}</p>
          </div>
        )}
        <iframe
          ref={frame}
          className="extension-frame-node__iframe"
          title={pageTitle(path)}
          src={src}
          width={EXTENSION_FRAME_WIDTH}
          height={height}
          onLoad={() => setLoaded(true)}
          style={{ height, pointerEvents: hand ? "none" : "auto" }}
        />
      </div>
    </div>
  );
}
