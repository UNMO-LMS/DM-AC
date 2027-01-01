import "./openSkeleton.css";

export type Opening = "" | "welcome" | "chat" | "support";

export function ProgressBar({ support }: { support?: boolean }) {
  return <div className={`os-bar ${support ? "os-support" : ""}`} aria-hidden />;
}

/** Placeholder shaped like the screen that is about to open. */
export function ChatSkeleton({ kind }: { kind: Exclude<Opening, ""> }) {
  return (
    <div className={`os-panel os-${kind}`} role="status" aria-label="Opening chat">
      <ProgressBar support={kind === "support"} />
      {kind === "welcome" ? (
        <div className="os-welcome">
          <i className="os-block os-badge" />
          <i className="os-block os-title" />
          <i className="os-block os-title os-short" />
          <i className="os-block os-line" />
          <i className="os-block os-box" />
          <div className="os-cards">
            <i className="os-block" /><i className="os-block" /><i className="os-block" />
          </div>
        </div>
      ) : (
        <div className="os-thread">
          <i className="os-block os-mine" />
          <i className="os-block os-reply" />
          <i className="os-block os-mine os-short" />
          <i className="os-block os-reply os-short" />
        </div>
      )}
    </div>
  );
}

export function ListSkeleton({ support }: { support?: boolean }) {
  return (
    <div className={`os-list ${support ? "os-list-support" : ""}`} role="status" aria-label="Loading chats">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="os-row">
          <i className="os-block os-dot" />
          <span><i className="os-block" /><i className="os-block os-short" /></span>
        </div>
      ))}
    </div>
  );
}