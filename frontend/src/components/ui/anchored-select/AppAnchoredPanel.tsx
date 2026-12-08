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

  if (!isOpen || !anchorReady) return null;

  return (
    <FloatingPortal>
      <div
        ref={(node) => {
          panelRef.current = node;
          refs.setFloating(node);
        }}
        className={`q-anchored-menu app-anchored-panel ${flipUp ? "q-anchored-menu--flip-up" : ""} ${className}`.trim()}
        style={floatingStyles}
        role={panelRole}
      >
        <div className="q-anchored-menu__enter">
          <div className="q-anchored-menu__scroll">{children}</div>
        </div>
      </div>
    </FloatingPortal>
  );
}