import { createPortal } from "react-dom";
import { useLayoutEffect, useState, type ReactNode, type RefObject } from "react";

type Props = {
  anchorRef: RefObject<HTMLElement | null>;
  isOpen: boolean;
  children: ReactNode;
  /** Preferred horizontal alignment relative to the anchor. */
  align?: "left" | "right";
  className?: string;
};

/**
 * Renders a dropdown into document.body so table overflow / stacking contexts
 * cannot clip or bury it.
 */
export function DropdownPortal({
  anchorRef,
  isOpen,
  children,
  align = "right",
  className = "",
}: Props) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!isOpen || !anchorRef.current) {
      setPos(null);
      return;
    }

    const update = () => {
      const el = anchorRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const width = 144; // ~w-36
      const left =
        align === "right"
          ? Math.max(8, rect.right - width)
          : Math.min(rect.left, window.innerWidth - width - 8);
      const top = Math.min(rect.bottom + 4, window.innerHeight - 8);
      setPos({ top, left });
    };

    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [isOpen, anchorRef, align]);

  if (!isOpen || !pos) return null;

  return createPortal(
    <div className={`fixed z-[9999] ${className}`} style={{ top: pos.top, left: pos.left }}>
      {children}
    </div>,
    document.body
  );
}
