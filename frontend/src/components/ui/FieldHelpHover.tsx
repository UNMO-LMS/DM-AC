import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";

interface FieldHelpHoverProps {
  text: string;
  label: string;
}

const PANEL_WIDTH = 288;

export function FieldHelpHover({ text, label }: FieldHelpHoverProps) {
  const triggerRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [dark, setDark] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, flip: false });

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    let left = rect.left + window.scrollX;
    if (left + PANEL_WIDTH > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - PANEL_WIDTH - 12);
    }
    const spaceBelow = window.innerHeight - rect.bottom;
    const flip = spaceBelow < 100 && rect.top > spaceBelow;
    setCoords({
      top: flip ? rect.top + window.scrollY - 6 : rect.bottom + window.scrollY + 10,
      left,
      flip,
    });
  }, []);

  const show = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setDark(Boolean(triggerRef.current?.closest(".qci-page")));
    updatePosition();
    setOpen(true);
  }, [updatePosition]);

  const scheduleHide = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 120);
  }, []);

  const cancelHide = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, []);

  const triggerActive = hovering || open;

  return (
    <>
      <span
        ref={triggerRef}
        tabIndex={0}
        role="button"
        aria-label={`Help: ${label}`}
        onMouseEnter={() => {
          setHovering(true);
          show();
        }}
        onMouseLeave={() => {
          setHovering(false);
          scheduleHide();
        }}
        onFocus={show}
        onBlur={scheduleHide}
        className={`inline-flex h-6 w-6 shrink-0 cursor-default items-center justify-center rounded-full border-2 transition-all outline-none focus-visible:ring-2 focus-visible:ring-[#A00000]/40 ${
          triggerActive
            ? "border-[#A00000]/50 bg-gradient-to-br from-red-100 to-red-50 text-[#A00000] shadow-sm"
            : "border-[#A00000]/20 bg-gradient-to-br from-red-50 to-white text-[#A00000]/80 hover:border-[#A00000]/40 hover:from-red-100 hover:to-red-50 hover:text-[#A00000] hover:shadow-sm"
        }`}
      >
        <Info className="h-3.5 w-3.5" strokeWidth={2.75} />
      </span>

      {open &&
        dark &&
        createPortal(
          <div
            role="tooltip"
            onMouseEnter={cancelHide}
            onMouseLeave={scheduleHide}
            style={{
              position: "absolute",
              top: coords.top,
              left: coords.left,
              maxWidth: 240,
              zIndex: 9999,
              transform: coords.flip ? "translateY(-100%)" : undefined,
            }}
            className="rounded-md bg-black px-2.5 py-1.5 text-[11px] leading-snug text-white shadow-lg"
          >
            {text}
          </div>,
          document.body
        )}

      {open &&
        !dark &&
        createPortal(
          <div
            ref={panelRef}
            onMouseEnter={cancelHide}
            onMouseLeave={scheduleHide}
            style={{
              position: "absolute",
              top: coords.top,
              left: coords.left,
              width: PANEL_WIDTH,
              zIndex: 9999,
              transform: coords.flip ? "translateY(-100%)" : undefined,
            }}
            className="overflow-hidden rounded-xl border border-[#A00000]/15 shadow-[0_10px_28px_rgba(160,0,0,0.12)]"
            role="tooltip"
          >
            <div className="h-1 bg-gradient-to-r from-[#A00000] via-[#DC2626] to-[#FCA5A5]" />
            <div className="flex items-start gap-3 bg-gradient-to-br from-[#FFF1F2] via-[#FFF7F7] to-white px-4 py-3.5">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#A00000] to-[#DC2626] shadow-sm">
                <Info className="h-3.5 w-3.5 text-white" strokeWidth={2.75} />
              </div>
              <p className="text-[12px] leading-relaxed text-gray-700">{text}</p>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
