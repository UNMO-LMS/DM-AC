import { useEffect } from "react";
import { createPortal } from "react-dom";
import { CommentPanel } from "../CommentPanel";

interface CommentDrawerProps {
  open: boolean;
  onClose: () => void;
  entityId: number | string;
  entityType: string;
  title?: string;
  onCountChange?: (count: number) => void;
}

/**
 * Slide-over drawer for the edit page. Wraps the same CommentPanel used on the
 * view page, so the comment UX is identical in both places.
 */
export const CommentDrawer = ({
  open,
  onClose,
  entityId,
  entityType,
  title = "Comments",
  onCountChange,
}: CommentDrawerProps) => {
  // Close on Escape for keyboard users.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <>
      <div
        onClick={onClose}
        style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.15)", zIndex: 1000 }}
      />
      <div
        style={{
          position: "fixed",
          right: 0,
          top: 0,
          bottom: 0,
          width: 360,
          maxWidth: "100vw",
          background: "white",
          zIndex: 1001,
          boxShadow: "-4px 0 24px rgba(0,0,0,0.08)",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "0.5px solid #F3F4F6",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexShrink: 0,
          }}
        >
          <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: "#111827" }}>{title}</h3>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "none", border: "none", cursor: "pointer", fontSize: 18, color: "#9CA3AF" }}
          >
            ✕
          </button>
        </div>
        <div style={{ flex: 1, minHeight: 0 }}>
          <CommentPanel entityId={entityId} entityType={entityType} onCountChange={onCountChange} />
        </div>
      </div>
    </>,
    document.body
  );
};
