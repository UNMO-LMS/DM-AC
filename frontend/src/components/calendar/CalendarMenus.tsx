import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CalendarPlus, Check, ChevronRight, Mail, Minus } from "lucide-react";
import { CALENDAR_LAYER_DEFAULTS, type CalendarEventType } from "../../types/calendar.types";
import "./calendarMenus.css";

export type Layers = Record<CalendarEventType, boolean>;

/** Menu fixed position par khulta hai taake koi parent usay kaat na sake. */
function Panel({ anchor, side, className, children }: { anchor: HTMLElement; side?: boolean; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const a = anchor.getBoundingClientRect();
    const w = el.offsetWidth;
    let left = side ? a.right + 3 : a.left;
    if (side && left + w > window.innerWidth - 8) left = a.left - w - 3;
    el.style.left = `${Math.max(8, Math.min(left, window.innerWidth - w - 8))}px`;
    const top = side ? a.top : a.bottom + 4;
    el.style.top = `${Math.max(8, Math.min(top, window.innerHeight - el.offsetHeight - 8))}px`;
  });
  return (
    <div ref={ref} role="menu" className={`cal-dd ${side ? "cal-dd--side" : ""} ${className ?? ""}`}>
      {children}
    </div>
  );
}

export function Dropdown({ open, onOpenChange, label, triggerClass, trigger, className, children }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  label: string;
  triggerClass?: string;
  trigger: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [button, setButton] = useState<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!wrap.current?.contains(e.target as Node)) onOpenChange(false);
    };
    const resize = () => onOpenChange(false);
    document.addEventListener("mousedown", outside);
    window.addEventListener("scroll", outside, true);
    window.addEventListener("resize", resize);
    wrap.current?.querySelector<HTMLElement>(".cal-dd button:not(:disabled)")?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("mousedown", outside);
      window.removeEventListener("scroll", outside, true);
      window.removeEventListener("resize", resize);
    };
  }, [open]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) return;
    // Calendar ke shortcuts (arrows, D, W) menu khula ho to na chalen
    e.stopPropagation();
    if (e.key === "Escape" || e.key === "Tab") {
      onOpenChange(false);
      if (e.key === "Escape") button?.focus();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const panel = (document.activeElement as HTMLElement | null)?.closest(".cal-dd");
    const items = Array.from(panel?.querySelectorAll<HTMLButtonElement>(":scope > button:not(:disabled), :scope > .cal-dd__row > button:not(:disabled)") ?? []);
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
  };

  return (
    <div ref={wrap} className="cal-dd-wrap" onKeyDown={onKeyDown}>
      <button ref={setButton} type="button" className={triggerClass} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => onOpenChange(!open)}>
        {trigger}
      </button>
      {open && button && <Panel anchor={button} className={className}>{children}</Panel>}
    </div>
  );
}

export function NewMenuItems({ onEvent, close }: { onEvent: () => void; close: () => void }) {
  return (
    <>
      <button type="button" role="menuitem" onClick={() => { close(); window.open("/app/mail/compose", "_blank", "noopener"); }}>
        <Mail aria-hidden /> Mail
      </button>
      <button type="button" role="menuitem" onClick={() => { close(); onEvent(); }}>
        <CalendarPlus aria-hidden /> Event
      </button>
    </>
  );
}

export function DayMenuItems({ value, onPick }: { value: number; onPick: (n: number) => void }) {
  return (
    <>
      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
        <button key={n} type="button" role="menuitemradio" aria-checked={value === n} onClick={() => onPick(n)}>
          <Check aria-hidden className="cal-dd__tick" />
          {n} {n === 1 ? "day" : "days"}
        </button>
      ))}
    </>
  );
}

type Option = { label: string; layer?: CalendarEventType; key?: string };

const GROUPS: { label: string; options: Option[] }[] = [
  { label: "Categories", options: [{ label: "Tasks", layer: "task" }, { label: "Absences", layer: "absence" }, { label: "Reminders", layer: "reminder" }] },
  { label: "Show as", options: [{ label: "Scheduled", key: "status:scheduled" }, { label: "In progress", key: "status:in_progress" }, { label: "Completed", key: "status:completed" }, { label: "Overdue", key: "status:overdue" }, { label: "Cancelled", key: "status:cancelled" }] },
  { label: "Recurrence", options: [{ label: "One-time", key: "repeat:no" }, { label: "Repeating", key: "repeat:yes" }] },
  { label: "In-person", options: [{ label: "In person", key: "place:inperson" }, { label: "Online", key: "place:online" }, { label: "No location", key: "place:none" }] },
  { label: "Priority", options: [{ label: "Urgent", key: "priority:urgent" }, { label: "Medium", key: "priority:medium" }, { label: "Low", key: "priority:low" }, { label: "Not set", key: "priority:none" }] },
  { label: "Duration", options: [{ label: "Full day", key: "length:full" }, { label: "Timed", key: "length:timed" }] },
];

const Box = ({ on, mixed }: { on: boolean; mixed?: boolean }) => (
  <span className={`cal-dd__box ${on ? "is-on" : ""} ${mixed ? "is-on is-mixed" : ""}`} aria-hidden>
    {mixed ? <Minus /> : <Check />}
  </span>
);

export function FilterMenuItems({ layers, onLayers, hidden, onHidden }: {
  layers: Layers;
  onLayers: (next: Layers) => void;
  hidden: string[];
  onHidden: (next: string[]) => void;
}) {
  const [sub, setSub] = useState<{ label: string; row: HTMLElement } | null>(null);
  const active = hidden.length > 0 || Object.values(layers).some((v) => !v);
  const isOn = (o: Option) => (o.layer ? layers[o.layer] : !hidden.includes(o.key!));

  const set = (options: Option[], on: boolean) => {
    const nextLayers = { ...layers };
    let nextHidden = hidden;
    options.forEach((o) => {
      if (o.layer) nextLayers[o.layer] = on;
      else nextHidden = on ? nextHidden.filter((k) => k !== o.key) : [...new Set([...nextHidden, o.key!])];
    });
    onLayers(nextLayers);
    onHidden(nextHidden);
  };

  const single = (label: string, layer: CalendarEventType) => (
    <button type="button" role="menuitemcheckbox" aria-checked={layers[layer]} onMouseEnter={() => setSub(null)} onClick={() => set([{ label, layer }], !layers[layer])}>
      <Box on={layers[layer]} /> {label}
    </button>
  );

  return (
    <>
      <button type="button" role="menuitem" className="cal-dd__clear" disabled={!active} onClick={() => { onLayers({ ...CALENDAR_LAYER_DEFAULTS }); onHidden([]); }}>
        Clear filters
      </button>
      <hr />
      {single("Appointments", "appointment")}
      {single("Meetings", "event")}
      <button type="button" role="menuitemcheckbox" aria-checked={false} disabled title="Poll holds are not available in this app">
        <Box on={false} /> Poll holds
      </button>
      {GROUPS.map((g) => {
        const all = g.options.every(isOn);
        const open = sub?.label === g.label;
        const show = (row: HTMLElement) => setSub({ label: g.label, row });
        return (
          <div key={g.label} className="cal-dd__row" onMouseEnter={(e) => show(e.currentTarget)}>
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={open}
              onClick={(e) => {
                const box = (e.target as HTMLElement).closest(".cal-dd__box");
                if (box) set(g.options, !all);
                else show(e.currentTarget.parentElement!);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") {
                  const row = e.currentTarget.parentElement!;
                  show(row);
                  setTimeout(() => row.querySelector<HTMLElement>(".cal-dd--side button")?.focus(), 0);
                }
              }}
            >
              <Box on={all} mixed={!all && g.options.some(isOn)} /> {g.label}
              <ChevronRight className="cal-dd__more" aria-hidden />
            </button>
            {open && (
              <div onKeyDown={(e) => {
                if (e.key === "ArrowLeft") {
                  e.currentTarget.parentElement?.querySelector<HTMLElement>(":scope > button")?.focus();
                  setSub(null);
                }
              }}>
                <Panel anchor={sub.row} side>
                  {g.options.map((o) => (
                    <button key={o.label} type="button" role="menuitemcheckbox" aria-checked={isOn(o)} onClick={() => set([o], !isOn(o))}>
                      <Box on={isOn(o)} /> {o.label}
                    </button>
                  ))}
                </Panel>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
