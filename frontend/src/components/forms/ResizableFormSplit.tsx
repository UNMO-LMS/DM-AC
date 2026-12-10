import React, { useCallback, useEffect, useRef, useState } from "react";

const DEFAULT_RIGHT = 340;
const MIN_RIGHT = 280;
const MAX_RIGHT = 560;

interface Props {
  storageKey: string;
  defaultRightWidth?: number;
  left: React.ReactNode;
  right: React.ReactNode;
  className?: string;
}

export const ResizableFormSplit: React.FC<Props> = ({
  storageKey,
  defaultRightWidth = DEFAULT_RIGHT,
  left,
  right,
  className = "",
}) => {
  const [rightWidth, setRightWidth] = useState(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      const n = raw ? Number(raw) : defaultRightWidth;
      if (Number.isFinite(n)) return Math.min(MAX_RIGHT, Math.max(MIN_RIGHT, n));
    } catch {
      /* ignore */
    }
    return defaultRightWidth;
  });
  const draggingRef = useRef(false);
  const startXRef = useRef(0);
  const startWidthRef = useRef(rightWidth);

  const onPointerMove = useCallback((e: PointerEvent) => {
    if (!draggingRef.current) return;
    const delta = startXRef.current - e.clientX;
    const next = Math.min(MAX_RIGHT, Math.max(MIN_RIGHT, startWidthRef.current + delta));
    setRightWidth(next);
  }, []);

  const onPointerUp = useCallback(() => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    try {
      localStorage.setItem(storageKey, String(rightWidth));
    } catch {
      /* ignore */
    }
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
  }, [onPointerMove, rightWidth]);

  useEffect(() => {
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [onPointerMove, onPointerUp]);

  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    draggingRef.current = true;
    startXRef.current = e.clientX;
    startWidthRef.current = rightWidth;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  const stickyTopClass = "top-4";
  const stickyMaxH = "max-h-[calc(100dvh-5rem)]";

  return (
    <div className={`flex flex-col xl:flex-row xl:items-start gap-6 xl:gap-0 min-w-0 isolate ${className}`}>
      <div className="relative z-10 min-w-0 w-full xl:flex-1 space-y-4">{left}</div>

      {/* Sticky column: stays in view while the main form scrolls; scrolls inside only if taller than viewport */}
      <div
        className={`hidden xl:flex sticky ${stickyTopClass} self-start items-start shrink-0 ${stickyMaxH} z-0`}
      >
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize sidebar"
          onPointerDown={startDrag}
          className="flex w-2 shrink-0 cursor-col-resize group self-stretch items-center justify-center touch-none min-h-[5rem]"
          title="Drag to resize sidebar"
        >
          <div className="w-1 h-16 rounded-full bg-gray-200 group-hover:bg-[#A00000]/40 group-active:bg-[#A00000]/60 transition-colors" />
        </div>
        <aside
          style={{ width: rightWidth, maxWidth: "42vw" }}
          className={`min-w-0 ${stickyMaxH} overflow-y-auto overflow-x-hidden overscroll-y-contain scrollbar-hidden pb-20`}
        >
          <div className="space-y-5 min-w-0">{right}</div>
        </aside>
      </div>

      <div className="xl:hidden w-full min-w-0 space-y-5">{right}</div>
    </div>
  );
};
