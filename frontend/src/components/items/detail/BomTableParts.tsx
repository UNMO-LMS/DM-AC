import { useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FilePlus2, Loader2, StickyNote, X } from "lucide-react";

const KEY = "bom-col-widths";
const EDGE = 9; // px from the right edge of a header cell

function load(): number[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    return Array.isArray(v) && v.length === 15 ? v : null;
  } catch {
    return null;
  }
}

function store(v: number[] | null) {
  try {
    if (v) localStorage.setItem(KEY, JSON.stringify(v));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: widths last until reload */
  }
}

// Drag the right edge of a column heading to resize; double click the edge to reset.
export function useBomColumnWidths() {
  const [widths, setWidths] = useState<number[] | null>(load);

  const hit = (e: MouseEvent<HTMLElement>) => {
    const cells = Array.from(e.currentTarget.children) as HTMLElement[];
    const index = cells.slice(0, -1).findIndex((c) => {
      const right = c.getBoundingClientRect().right;
      return e.clientX >= right - EDGE && e.clientX <= right + 2;
    });
    return { cells, index };
  };

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    const { cells, index } = hit(e);
    if (index < 0) return;
    e.preventDefault();
    const start = cells.map((c) => c.getBoundingClientRect().width);
    const x = e.clientX;
    let next = start;
    const move = (ev: globalThis.PointerEvent) => {
      next = start.map((w, i) => (i === index ? Math.max(32, Math.round(w + ev.clientX - x)) : w));
      setWidths(next);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      store(next);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const onDoubleClick = (e: MouseEvent<HTMLElement>) => {
    if (hit(e).index < 0) return;
    setWidths(null);
    store(null);
  };

  const gridStyle = widths
    ? ({
        "--bom-cols": widths.map((w) => `${w}px`).join(" "),
        minWidth: widths.reduce((a, b) => a + b, 0),
      } as CSSProperties)
    : undefined;

  return { gridStyle, headProps: { onPointerDown, onDoubleClick } };
}

export type BomAction = {
  label: string;
  icon: ReactNode;
  enabled: boolean;
  onClick: () => void;
  tone?: "danger" | "ok";
  active?: boolean;
  offHint?: string;
};

export function BomRowActions({ actions }: { actions: BomAction[] }) {
  return (
    <>
      {actions.map((a) => (
        <button
          key={a.label}
          type="button"
          className="bom-act"
          data-tone={a.tone}
          data-active={a.active}
          disabled={!a.enabled}
          onClick={a.onClick}
          aria-label={a.label}
          title={a.enabled ? a.label : a.offHint || `${a.label} is not available for this line`}
        >
          {a.icon}
        </button>
      ))}
    </>
  );
}

export function BomNote({
  name,
  note,
  disabled,
  onSave,
}: {
  name: string;
  note: string;
  disabled: boolean;
  onSave: (note: string) => Promise<boolean>;
}) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const close = () => setPos(null);

  const open = (e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setDraft(note);
    setPos({
      top: Math.max(8, Math.min(r.bottom + 6, window.innerHeight - 236)),
      left: Math.max(8, Math.min(r.right - 260, window.innerWidth - 268)),
    });
  };

  const save = async () => {
    setSaving(true);
    const ok = await onSave(draft.trim());
    setSaving(false);
    if (ok) close();
  };

  return (
    <>
      <button
        type="button"
        className="bom-act bom-note-btn"
        data-filled={Boolean(note)}
        disabled={disabled && !note}
        onClick={open}
        aria-label={note ? `View note for ${name}` : `Add note for ${name}`}
        title={note || (disabled ? "Notes cannot be edited in exploded view" : "Add note")}
      >
        {note ? <StickyNote /> : <FilePlus2 />}
      </button>
      {pos &&
        createPortal(
          <div
            className="bom-note-backdrop"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && draft === note) close();
            }}
          >
            <div className="bom-note" style={pos} role="dialog" aria-label={`Note for ${name}`}>
              <div className="bom-note-head">
                <span>{name}</span>
                <button type="button" onClick={close} aria-label="Close note">
                  <X size={14} />
                </button>
              </div>
              <textarea
                autoFocus
                rows={6}
                value={draft}
                readOnly={disabled}
                placeholder="Write a note"
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") close();
                }}
              />
              <div className="bom-note-foot">
                <button type="button" onClick={close}>
                  Cancel
                </button>
                {!disabled && (
                  <button type="button" className="primary" onClick={save} disabled={saving || draft.trim() === note}>
                    {saving && <Loader2 size={13} className="animate-spin" />}
                    Save
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
