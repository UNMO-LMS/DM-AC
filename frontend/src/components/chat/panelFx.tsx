// chat-panel-fx: shimmer placeholder and word-by-word text reveal for the details panel
import React, { useEffect, useState } from "react";

/** Style that delays an element's reveal; className is optional. */
export const fx = (delay: number, className?: string) => ({
  ...(className ? { className } : {}),
  style: { "--tc-delay": `${delay}ms` } as React.CSSProperties,
});

/** False for a short moment after the panel opens or the chat changes, so the shimmer shows. */
export function usePanelReady(key: string | number | undefined, ms = 550): boolean {
  const [readyKey, setReadyKey] = useState<string | number | undefined>(undefined);
  useEffect(() => {
    const timer = window.setTimeout(() => setReadyKey(key), ms);
    return () => window.clearTimeout(timer);
  }, [key, ms]);
  return key !== undefined && readyKey === key;
}

/** Each word fades in out of a blur, one after another. */
export const Words: React.FC<{ text: string; delay?: number }> = ({ text, delay = 0 }) => (
  <>
    {text.split(" ").map((word, i) => (
      <React.Fragment key={`${word}-${i}`}>
        {i > 0 && " "}
        <span className="tc-word" style={fx(delay + i * 70).style}>{word}</span>
      </React.Fragment>
    ))}
  </>
);

export const PanelSkeleton: React.FC = () => (
  <div className="tc-sk-wrap" role="status" aria-label="Loading details">
    <span className="tc-sk w-16 h-16 rounded-full" />
    <span className="tc-sk w-28 h-3.5" />
    <span className="tc-sk w-20 h-2.5" />
    {[0, 1, 2].map((card) => (
      <div key={card} className="tc-sk-card">
        <span className="tc-sk w-16 h-2.5" />
        {[0, 1].map((row) => (
          <div key={row} className="flex items-center gap-2">
            <span className="tc-sk w-8 h-8 rounded-full shrink-0" />
            <span className="tc-sk flex-1 h-2.5" />
          </div>
        ))}
      </div>
    ))}
  </div>
);

