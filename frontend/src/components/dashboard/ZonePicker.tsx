import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { findPlaces, fold, loadPlaces, type Place } from "./cityIndex";
import "./zonePicker.css";

type Row = { id: string; city: string; country: string; zone: string; sure: boolean };

const SUGGESTED: [string, string, string][] = [
  ["London", "United Kingdom", "Europe/London"],
  ["Islamabad", "Pakistan", "Asia/Karachi"],
  ["Rawalpindi", "Pakistan", "Asia/Karachi"],
  ["Karachi", "Pakistan", "Asia/Karachi"],
  ["Dubai", "United Arab Emirates", "Asia/Dubai"],
  ["New York", "United States", "America/New_York"],
];

export const zoneName = (zone: string) => zone.split("/").pop()?.replace(/_/g, " ") ?? zone;
const toRow = (city: string, country: string, zone: string, sure = true): Row => ({ id: `${city}|${country}|${zone}`, city, country, zone, sure });

function timeIn(zone: string) {
  try {
    return new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
  } catch {
    return "";
  }
}

type Props = { zone: string; city: string; zones: string[]; onSave: (zone: string, city: string) => void };

export function ZonePicker({ zone, city, zones, onSave }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const label = city || zoneName(zone);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const toggle = () => {
    if (!open) {
      setQuery("");
      setActive(0);
      setFailed(false);
      loadPlaces().then(setPlaces).catch(() => setFailed(true));
    }
    setOpen(!open);
  };

  const { rows, total } = useMemo(() => {
    const q = fold(query).trim();
    if (!q) {
      const rows = SUGGESTED.map(([c, k, z]) => toRow(c, k, z));
      return { rows, total: rows.length };
    }
    const found = places ? findPlaces(places, q) : { rows: [], total: 0 };
    const cities = found.rows.map((p) => toRow(p.city, p.country, p.zone, p.sure));
    // countries or zones missing from the city file can still be picked by zone name
    const extra = zones
      .filter((z) => fold(z.replace(/_/g, " ")).includes(q))
      .slice(0, 10)
      .map((z) => toRow(zoneName(z), z.split("/")[0], z));
    return { rows: [...cities, ...extra], total: found.total + extra.length };
  }, [query, places, zones]);

  const chosen = rows[Math.min(active, rows.length - 1)];
  const save = (row: Row | undefined) => {
    if (!row) return;
    onSave(row.zone, row.city);
    setOpen(false);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, rows.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter" && e.target instanceof HTMLInputElement) save(chosen);
  };

  const loading = !places && !failed && query.trim() !== "";

  return (
    <div className="dr-zone" ref={root} onKeyDown={onKeyDown}>
      <button type="button" className="dr-zone-btn" aria-expanded={open} aria-label={`Clock city: ${label}`} onClick={toggle}>
        <span>{label}</span> &#9662;
      </button>
      {open && (
        <div className="dr-zone-pop">
          <input autoFocus aria-label="Search city or country" placeholder="Search city or country" value={query}
            onChange={(e) => { setQuery(e.target.value); setActive(0); }} />
          <p className="dr-zone-note" role="status">
            {failed ? "City list could not load. Zone names still work."
              : loading ? "Loading cities..."
              : !query.trim() ? "Suggested"
              : total > rows.length ? `${rows.length} of ${total.toLocaleString("en-GB")} shown. Type more to narrow.`
              : `${total} found`}
          </p>
          <ul ref={list} role="listbox">
            {rows.map((r) => (
              <li key={r.id}>
                <button type="button" role="option" aria-selected={r === chosen} onClick={() => setActive(rows.indexOf(r))} onDoubleClick={() => save(r)}>
                  <span className="dr-zone-place">
                    <b>{r.city}</b>
                    <small>{r.country}{r.sure ? "" : " (time zone approximate)"}</small>
                  </span>
                  <span className="dr-zone-time">{timeIn(r.zone)}</span>
                </button>
              </li>
            ))}
            {!rows.length && !loading && <li className="dr-zone-none">No city matches. Check the spelling or type the country.</li>}
          </ul>
          <button type="button" className="dr-zone-save" disabled={!chosen} onClick={() => save(chosen)}>
            {chosen ? `Save ${chosen.city}` : "Save"}
          </button>
        </div>
      )}
    </div>
  );
}
