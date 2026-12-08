import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import type { HoverProfileCardProps } from "./types";

/**
 * Status pill colours, keyed by lowercased status so the parent can pass any
 * casing. Unknown statuses fall back to grey so vendor/other statuses still show.
 */
const STATUS_STYLES: Record<string, { bg: string; text: string }> = {
  active: { bg: "#EAF5F0", text: "#059669" },
  inactive: { bg: "#FEF2F2", text: "#DC2626" },
  new: { bg: "#EFF6FF", text: "#2563EB" },
  pending: { bg: "#FFFBEB", text: "#D97706" },
  draft: { bg: "#F3F4F6", text: "#6B7280" },
};

const CARD_WIDTH = 288;
/** Gap to keep from the right viewport edge when flipping. */
const EDGE_PADDING = 16;

export const HoverProfileCard = ({
  name,
  initials,
  avatarColor = "#A00000",
  profilePicture,
  status,
  fields,
  viewPath,
  viewLabel = "View Profile",
  onViewClick,
  onMouseEnter,
  onMouseLeave,
}: HoverProfileCardProps) => {
  const navigate = useNavigate();
  const triggerRef = useRef<HTMLDivElement>(null);
  // `null` until measured so we never paint a one-frame flash at (0,0).
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();

    const rawLeft = rect.left + window.scrollX;
    // Viewport edge guard: if the card would bleed off the right, flip it left.
    const adjustedLeft =
      rawLeft + CARD_WIDTH > window.innerWidth
        ? Math.max(EDGE_PADDING, window.innerWidth - CARD_WIDTH - EDGE_PADDING)
        : rawLeft;

    setCoords({ top: rect.bottom + window.scrollY + 6, left: adjustedLeft });
  }, []);

  const statusStyle =
    STATUS_STYLES[status?.toLowerCase() ?? ""] ?? { bg: "#F3F4F6", text: "#6B7280" };

  const card = coords && (
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{ position: "absolute", top: coords.top, left: coords.left, zIndex: 9999, width: CARD_WIDTH }}
      className="animate-in fade-in slide-in-from-bottom-2 duration-200 delay-150 fill-mode-both"
    >
      <div
        style={{
          background: "white",
          borderRadius: "12px",
          border: "0.5px solid #E5E7EB",
          boxShadow: "0 10px 25px rgba(0,0,0,0.08), 0 2px 8px rgba(0,0,0,0.04)",
          padding: "16px",
          pointerEvents: "auto",
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "12px" }}>
          {profilePicture ? (
            <img 
              src={profilePicture} 
              alt={name} 
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "50%",
                objectFit: "cover",
                flexShrink: 0,
              }}
            />
          ) : (
            <div
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "50%",
                background: avatarColor,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "white",
                fontWeight: 600,
                fontSize: "14px",
                flexShrink: 0,
              }}
            >
              {initials}
            </div>
          )}
          <div style={{ minWidth: 0 }}>
            <p
              style={{
                fontWeight: 600,
                fontSize: "14px",
                margin: 0,
                color: "#111827",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {name}
            </p>
            {status && (
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 500,
                  padding: "2px 8px",
                  borderRadius: "999px",
                  background: statusStyle.bg,
                  color: statusStyle.text,
                  display: "inline-block",
                  marginTop: "4px",
                }}
              >
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </span>
            )}
          </div>
        </div>

        {/* Divider */}
        <div style={{ borderTop: "0.5px solid #F3F4F6", marginBottom: "12px" }} />

        {/* Dynamic fields */}
        <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "14px" }}>
          {fields.map((field, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
              {field.icon && (
                <span style={{ color: "#9CA3AF", width: "14px", flexShrink: 0, display: "inline-flex" }}>
                  {field.icon}
                </span>
              )}
              <span style={{ color: "#9CA3AF", width: "38px", flexShrink: 0, fontSize: "12px" }}>
                {field.label}
              </span>
              <span
                style={{
                  color: "#374151",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {field.value || "—"}
              </span>
            </div>
          ))}
        </div>

        {/* CTA */}
        <button
          type="button"
          onClick={() => {
            onViewClick?.();
            navigate(viewPath);
          }}
          style={{
            width: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "6px",
            background: "#A00000",
            color: "white",
            border: "none",
            borderRadius: "8px",
            padding: "8px 0",
            fontSize: "13px",
            fontWeight: 500,
            cursor: "pointer",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "#800000")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "#A00000")}
        >
          {viewLabel}
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 12h14M12 5l7 7-7 7" />
          </svg>
        </button>
      </div>
    </div>
  );

  // The trigger fills the row wrapper (inset:0) so we measure the real name row,
  // not a zero-height point. pointer-events:none keeps it from stealing hover.
  return (
    <div ref={triggerRef} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {card && createPortal(card, document.body)}
    </div>
  );
};
