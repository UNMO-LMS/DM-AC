import { useState, type FormEvent, type KeyboardEvent } from "react";
import { CaretLeft, CaretRight, CaretDoubleDown, Plus, Trash } from "./tearOffIcons";

export type CalendarNotes = Record<string, string[]>;

interface Props {
  defaultMonth?: Date;
  defaultNotes?: CalendarNotes;
  onNotesChange?: (notes: CalendarNotes) => void;
  accent?: string;
  weekStartsOn?: 0 | 1;
}

const keyOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const shift = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

// Open on today when the shown month is the current one, else on the 1st.
const startDay = (month: Date) => {
  const now = new Date();
  return month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth()
    ? shift(now, 0)
    : new Date(month.getFullYear(), month.getMonth(), 1);
};

export function TearOffCalendar({
  defaultMonth = new Date(),
  defaultNotes = {},
  onNotesChange,
  accent = "#A00000",
  weekStartsOn = 1,
}: Props) {
  const [day, setDay] = useState(() => startDay(defaultMonth));
  const [notes, setNotes] = useState<CalendarNotes>(() => defaultNotes);
  const [draft, setDraft] = useState("");
  const [torn, setTorn] = useState<Date | null>(null);

  const key = keyOf(day);
  const list = notes[key] ?? [];

  const save = (items: string[]) => {
    const next = { ...notes };
    if (items.length) next[key] = items;
    else delete next[key];
    setNotes(next);
    onNotesChange?.(next);
  };

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    save([...list, draft.trim()]);
    setDraft("");
  };

  const tear = () => {
    setTorn(day);
    setDay(shift(day, 1));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.key === "ArrowLeft") setDay(shift(day, -1));
    if (e.key === "ArrowRight") setDay(shift(day, 1));
    if (e.key === "t" || e.key === "T") setDay(shift(new Date(), 0));
  };

  const first = new Date(day.getFullYear(), day.getMonth(), 1);
  const lead = (first.getDay() - weekStartsOn + 7) % 7;
  const cells = Array.from({ length: 42 }, (_, i) => shift(first, i - lead));

  const face = (d: Date) => (
    <>
      <span className="toc-page__month">{d.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</span>
      <b className="toc-page__num">{d.getDate()}</b>
      <span className="toc-page__week">{d.toLocaleDateString("en-GB", { weekday: "long" })}</span>
    </>
  );

  return (
    <div className="toc" style={{ "--toc-accent": accent } as React.CSSProperties} onKeyDown={onKeyDown}>
      <div className="toc__left">
        <div className="toc-pad">
          <div className="toc-page">{face(day)}</div>
          {torn && (
            <div key={keyOf(torn)} className="toc-page toc-page--torn" aria-hidden onAnimationEnd={() => setTorn(null)}>
              {face(torn)}
            </div>
          )}
        </div>
        <div className="toc__nav">
          <button type="button" aria-label="Previous day" onClick={() => setDay(shift(day, -1))}>
            <CaretLeft />
          </button>
          <button type="button" className="toc__tear" onClick={tear}>
            <CaretDoubleDown /> Tear off
          </button>
          <button type="button" aria-label="Next day" onClick={() => setDay(shift(day, 1))}>
            <CaretRight />
          </button>
        </div>
      </div>

      <div className="toc__right">
        <div className="toc-grid">
          {cells.slice(0, 7).map((d) => (
            <span key={d.getDay()}>{d.toLocaleDateString("en-GB", { weekday: "narrow" })}</span>
          ))}
          {cells.map((d) => {
            const k = keyOf(d);
            return (
              <button
                key={k}
                type="button"
                aria-label={d.toDateString()}
                aria-pressed={k === key}
                className={[d.getMonth() !== day.getMonth() && "is-outside", notes[k] && "has-note"].filter(Boolean).join(" ")}
                onClick={() => setDay(d)}
              >
                {d.getDate()}
              </button>
            );
          })}
        </div>

        <form className="toc-form" onSubmit={add}>
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a note for this day" maxLength={200} />
          <button type="submit" aria-label="Add note">
            <Plus />
          </button>
        </form>
        <ul className="toc-notes">
          {list.map((n, i) => (
            <li key={`${i}-${n}`}>
              <span>{n}</span>
              <button type="button" aria-label="Delete note" onClick={() => save(list.filter((_, j) => j !== i))}>
                <Trash />
              </button>
            </li>
          ))}
          {!list.length && <li className="toc-notes__empty">No notes for this day.</li>}
        </ul>
      </div>
    </div>
  );
}

export default TearOffCalendar;
