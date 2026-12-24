import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TearOffCalendar, type CalendarNotes } from "./TearOffCalendar";
import "./tearOff.css";

const KEY = "ampracore.tearOffNotes";

function loadNotes(): CalendarNotes {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

export function TearOffPanel({ month }: { month: Date }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) dialog.current?.focus();
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="h-9 px-3 rounded-lg border border-gray-200 bg-white text-[13px] font-semibold text-gray-700 hover:bg-gray-50">
        Tear-off
      </button>
      {open &&
        createPortal(
          <div
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-label="Tear-off calendar"
            tabIndex={-1}
            className="toc-host"
            onKeyDown={(e) => {
              // Keep arrow keys and "t" away from the calendar page behind.
              e.stopPropagation();
              if (e.key === "Escape" && !e.defaultPrevented) setOpen(false);
            }}
          >
            <div className="toc-host__box">
              <button type="button" className="toc-host__close" onClick={() => setOpen(false)}>
                Close
              </button>
              <TearOffCalendar
                defaultMonth={month}
                defaultNotes={loadNotes()}
                onNotesChange={(n) => {
                  try {
                    localStorage.setItem(KEY, JSON.stringify(n));
                  } catch {
                    /* storage full or blocked */
                  }
                }}
                accent="#A00000"
                weekStartsOn={1}
              />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}