import React, { useRef, useState, useCallback, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  FLOATING_PANEL_SIDEBAR_INSET,
  placeFixedPanelBesideAnchor,
  placeFixedPanelBelowAnchor,
} from "../../../lib/floatingPanelPosition";

interface HoverPopoverProps {
  trigger: React.ReactNode;
  children: React.ReactNode;
  width?: number;
  className?: string;
  /** `right` opens beside the trigger (for menus near the left edge). */
  placement?: "below" | "right" | "auto";
}

export const HoverPopover: React.FC<HoverPopoverProps> = ({
  trigger,
  children,
  width = 260,
  className,
  placement = "below",
}) => {
  const triggerRef = useRef<HTMLSpanElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; flip: boolean }>({
    top: 0,
    left: 0,
    flip: false,
  });

  const show = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const useRight =
      placement === "right" ||
      (placement === "auto" && rect.left < FLOATING_PANEL_SIDEBAR_INSET + 40);

    if (useRight) {
      const { top, left } = placeFixedPanelBesideAnchor(rect, width, true);
      setCoords({ top, left, flip: false });
    } else {
      const { top, left } = placeFixedPanelBelowAnchor(rect, width, 220);
      setCoords({ top, left, flip: false });
    }
    setOpen(true);
  }, [width, placement]);

  const scheduleClose = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  }, []);

  const cancelClose = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);

  useEffect(() => {
    if (!open) return;
    const update = () => show();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open, show]);

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={show}
        onMouseLeave={scheduleClose}
        className="inline-flex w-full"
      >
        {trigger}
      </span>
      {open &&
        createPortal(
          <div
            data-hover-popover-panel="true"
            onMouseEnter={cancelClose}
            onMouseLeave={scheduleClose}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width,
              zIndex: 10000,
              transform: coords.flip ? "translateY(-100%)" : undefined,
            }}
            className={`rounded-xl border border-[#E5E7EB] bg-white shadow-[0_12px_30px_rgba(0,0,0,0.12)] p-4 ${className ?? ""}`}
          >
            {children}
          </div>,
          document.body
        )}
    </>
  );
};
