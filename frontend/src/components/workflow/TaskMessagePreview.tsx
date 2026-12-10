import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Props = {
  message: string;
  compact?: boolean;
  className?: string;
};

export function TaskMessagePreview({ message, compact = false, className = "" }: Props) {
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; above: boolean } | null>(null);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const tooltipId = useId();

  const updatePosition = () => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(360, Math.max(240, rect.width + 48));
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
    const spaceBelow = window.innerHeight - rect.bottom;
    const above = spaceBelow < 120;
    const top = above ? rect.top - 8 : rect.bottom + 8;
    setPos({ top, left, width, above });
  };

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const showPopup = open || hover;

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className={`text-left w-full font-medium text-gray-900 hover:text-[#A00000] transition-colors cursor-pointer ${compact ? "text-sm line-clamp-2" : "text-sm line-clamp-2"} ${className}`}
        aria-expanded={open}
        aria-describedby={showPopup ? tooltipId : undefined}
        onMouseEnter={() => {
          updatePosition();
          setHover(true);
        }}
        onMouseLeave={() => setHover(false)}
        onClick={() => {
          updatePosition();
          setOpen((v) => !v);
        }}
      >
        {message}
      </button>

      {showPopup && pos
        ? createPortal(
            <div
              ref={popoverRef}
              id={tooltipId}
              role="tooltip"
              className={`fixed z-[9999] rounded-lg border shadow-lg px-3 py-2.5 text-sm leading-snug ${
                open
                  ? "bg-white border-gray-200 text-gray-800"
                  : "bg-gray-900 border-gray-800 text-white pointer-events-none"
              }`}
              style={{
                top: pos.top,
                left: pos.left,
                width: pos.width,
                maxWidth: "min(360px, calc(100vw - 16px))",
                transform: pos.above ? "translateY(-100%)" : undefined,
              }}
              onMouseEnter={() => setHover(true)}
              onMouseLeave={() => {
                if (!open) setHover(false);
              }}
            >
              {message}
              {open ? (
                <p className="text-[11px] text-gray-400 mt-2 border-t border-gray-100 pt-2">
                  Click the message again to close
                </p>
              ) : null}
            </div>,
            document.body
          )
        : null}
    </>
  );
}
