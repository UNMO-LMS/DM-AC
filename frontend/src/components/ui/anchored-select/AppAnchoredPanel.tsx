import React, { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { FloatingPortal } from "@floating-ui/react";
import {
  claimDropdownOpen,
  releaseDropdownOpen,
} from "../../../lib/dropdownOpenManager";
import { useAppAnchoredFloating, type AnchoredAlign } from "./useAppAnchoredFloating";

export type AppAnchoredPanelProps = {
  anchorRef: RefObject<HTMLElement | null>;
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  maxHeight?: number;
  align?: AnchoredAlign;
  minPanelWidth?: number;
  maxPanelWidth?: number;
  panelRole?: "listbox" | "menu";
  /** Clicks inside matching elements do not close the panel (e.g. nested hover popovers). */
  ignoreOutsideSelector?: string;
  /** Band hone ke baad panel itni ms screen par rakho taake CSS exit animation chal sake (0 = foran hata do). */
  exitMs?: number;
};

/**
 * Portaled anchored panel — positioning via Floating UI only.
 * Used for action menus and custom list content (customer search, DataTable menus, etc.).
 */
export function AppAnchoredPanel({
  anchorRef,
  isOpen,
  onClose,
  children,
  className = "",
  maxHeight = 280,
  align = "left",
  minPanelWidth = 0,
  maxPanelWidth,
  panelRole = "listbox",
  ignoreOutsideSelector,
  exitMs = 0,
}: AppAnchoredPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const instanceId = useId();
  const listboxGrow = panelRole === "listbox" && (maxPanelWidth ?? 420) > 0;

  const { refs, floatingStyles, flipUp, update, x, y, strategy, isPositioned } =
    useAppAnchoredFloating({
    isOpen,
    align,
    maxHeight,
    minPanelWidth,
    maxPanelWidth: maxPanelWidth ?? 420,
    listboxGrow,
  });

  const [anchorReady, setAnchorReady] = useState(false);

  // exit animation: band hone ke baad exitMs tak panel mounted rakhte hain (last position ke sath)
  const shownRef = useRef(false);
  const lastRef = useRef<{ styles: typeof floatingStyles; flipUp: boolean } | null>(null);
  const [, setExitTick] = useState(0);

  useEffect(() => {
    if (isOpen || !shownRef.current) return;
    if (!exitMs) {
      shownRef.current = false;
      return;
    }
    const t = window.setTimeout(() => {
      shownRef.current = false;
      setExitTick((n) => n + 1);
    }, exitMs);
    return () => window.clearTimeout(t);
  }, [isOpen, exitMs]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setAnchorReady(false);
      return;
    }
    const el = anchorRef.current;
    if (!el) {
      setAnchorReady(false);
      return;
    }
    refs.setReference(el);
    update();
    setAnchorReady(true);
  }, [isOpen, anchorRef, refs, update]);

  useEffect(() => {
    if (!import.meta.env.DEV || !isOpen || !anchorReady) return;
    // eslint-disable-next-line no-console
    console.log("[AppAnchoredPanel] position", {
      x,
      y,
      strategy,
      isPositioned,
      floatingStyles,
    });
  }, [isOpen, anchorReady, x, y, strategy, isPositioned, floatingStyles]);

  useEffect(() => {
    if (!isOpen) return;
    claimDropdownOpen(instanceId, onClose);
    return () => releaseDropdownOpen(instanceId);
  }, [isOpen, instanceId, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t)) return;
      if (anchorRef.current?.contains(t)) return;
      if (
        ignoreOutsideSelector &&
        t instanceof Element &&
        t.closest(ignoreOutsideSelector)
      ) {
        return;
      }
      onClose();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [isOpen, onClose, anchorRef, ignoreOutsideSelector]);

  const isShown = isOpen && anchorReady;
  if (isShown) {
    shownRef.current = true;
    lastRef.current = { styles: floatingStyles, flipUp };
  }
  const closing = !isOpen && exitMs > 0 && shownRef.current && lastRef.current !== null;
  if (!isShown && !closing) return null;
  const panelStyles = isShown || !lastRef.current ? floatingStyles : lastRef.current.styles;
  const panelFlipUp = isShown || !lastRef.current ? flipUp : lastRef.current.flipUp;

  return (
    <FloatingPortal>
      <div
        ref={(node) => {
          panelRef.current = node;
          refs.setFloating(node);
        }}
        className={`q-anchored-menu app-anchored-panel ${panelFlipUp ? "q-anchored-menu--flip-up" : ""} ${className}`.trim()}
        style={panelStyles}
        data-closing={closing ? "true" : undefined}
        role={panelRole}
      >
        <div className="q-anchored-menu__enter">
          <div className="q-anchored-menu__scroll">{children}</div>
        </div>
      </div>
    </FloatingPortal>
  );
}
