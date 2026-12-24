# change1.ps1 - Calendar: TearOffCalendar crash fix + page UI polish (frontend only)
# Run from Code2 folder:  powershell -ExecutionPolicy Bypass -File .\change1.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
$dir = Join-Path $root 'frontend/src/components/calendar'
$pageDir = Join-Path $root 'frontend/src/pages/calendar'
$pagePath = Join-Path $pageDir 'CalendarView.tsx'
if (-not (Test-Path $pagePath)) { throw 'CalendarView.tsx nahi mili. Script Code2 folder se chalayen.' }
$utf8 = New-Object System.Text.UTF8Encoding($false)

# Pehle sab check, phir likhna: koi anchor na mile to kuch change nahi hota.
$raw = [IO.File]::ReadAllText($pagePath, $utf8)
$page = $raw.Replace("`r`n", "`n")
$done = $page.Contains('calendarPage.css')
$edits = @(
  @('import { TearOffPanel } from "../../components/calendar/TearOffPanel";',
    "import { TearOffPanel } from `"../../components/calendar/TearOffPanel`";`nimport `"./calendarPage.css`";"),
  @('<div className="p-4 sm:p-6 flex flex-col max-w-[1800px]', '<div className="calx p-4 sm:p-6 flex flex-col max-w-[1800px]'),
  @('<div className={wide ? "hidden" : "w-full lg:w-[280px] shrink-0"}>', '<div className={wide ? "hidden" : "calx-side w-full lg:w-[280px] shrink-0"}>'),
  @('<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4 shrink-0">', '<div className="calx-stats grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4 shrink-0">'),
  @('<div className="flex-1 flex flex-col min-w-0 basis-0 bg-white', '<div className="calx-board flex-1 flex flex-col min-w-0 basis-0 bg-white')
)
if (-not $done) {
  foreach ($e in $edits) {
    if (($page.Split([string[]]@($e[0]), [StringSplitOptions]::None).Length - 1) -ne 1) {
      throw "CalendarView.tsx expected code se match nahi karti: $($e[0]). Kuch change nahi kiya."
    }
    $page = $page.Replace($e[0], $e[1])
  }
}

Write-Host '[Module 1: TearOffCalendar.tsx (vite parse error fix)]'
$comp = @'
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
'@
[IO.File]::WriteAllText((Join-Path $dir 'TearOffCalendar.tsx'), $comp + "`n", $utf8)

Write-Host '[Module 2: tearOff.css (popup styling)]'
$tocCss = @'
.toc-host { position: fixed; inset: 0; z-index: 400; display: flex; overflow: auto; padding: 16px; background: rgba(15,8,10,.6); outline: none; }
.toc-host__box { width: 100%; max-width: 720px; margin: auto; }
.toc-host__close { display: block; margin: 0 0 8px auto; padding: 6px 14px; border-radius: 99px; background: #fff; color: #111; font-size: 13px; font-weight: 600; cursor: pointer; }
.toc { display: flex; flex-wrap: wrap; gap: 24px; padding: 24px; border-radius: 24px; background: #fff; color: #111827; }
.toc button { cursor: pointer; }
.toc__left, .toc__right { flex: 1 1 280px; min-width: 0; }
.toc-pad { position: relative; }
.toc-page { display: flex; flex-direction: column; align-items: center; padding: 34px 16px 22px; border: 1px solid #e5e7eb; border-top: 14px solid var(--toc-accent); border-radius: 16px; background: #fff; box-shadow: 0 6px 0 -3px #f3f4f6, 0 14px 24px -12px rgba(0,0,0,.25); }
.toc-page--torn { position: absolute; inset: 0; pointer-events: none; transform-origin: top left; animation: toc-tear .6s ease-in forwards; }
.toc-page__month { font-size: 13px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #6b7280; }
.toc-page__num { font-size: 110px; line-height: 1.05; letter-spacing: -.04em; color: var(--toc-accent); }
.toc-page__week { font-size: 18px; font-weight: 600; }
.toc__nav { display: flex; justify-content: center; gap: 8px; margin-top: 18px; }
.toc__nav button, .toc-form button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 38px; height: 38px; border: 1px solid #e5e7eb; border-radius: 99px; font-size: 13px; font-weight: 600; }
.toc__nav button:hover { background: #f9fafb; }
.toc__nav .toc__tear, .toc__nav .toc__tear:hover { padding: 0 18px; border-color: var(--toc-accent); background: var(--toc-accent); color: #fff; }
.toc-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; text-align: center; font-size: 12px; }
.toc-grid span { font-weight: 700; color: #9ca3af; }
.toc-grid button { position: relative; height: 32px; border-radius: 8px; }
.toc-grid button:hover { background: #f3f4f6; }
.toc-grid button.is-outside { color: #c4c8cf; }
.toc-grid button.has-note::after { content: ""; position: absolute; bottom: 3px; left: calc(50% - 2px); width: 4px; height: 4px; border-radius: 99px; background: var(--toc-accent); }
.toc-grid button[aria-pressed="true"] { background: var(--toc-accent); color: #fff; }
.toc-grid button[aria-pressed="true"]::after { background: #fff; }
.toc-form { display: flex; gap: 8px; margin-top: 14px; }
.toc-form input { flex: 1; min-width: 0; padding: 0 14px; border: 1px solid #e5e7eb; border-radius: 99px; font-size: 13px; outline: none; }
.toc-form input:focus { border-color: var(--toc-accent); }
.toc-notes { max-height: 130px; margin-top: 10px; overflow-y: auto; font-size: 13px; }
.toc-notes li { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 4px; border-bottom: 1px solid #f3f4f6; }
.toc-notes li span { min-width: 0; overflow-wrap: anywhere; }
.toc-notes__empty { color: #9ca3af; }
@keyframes toc-tear { to { transform: translate(30px, 120px) rotate(18deg); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .toc-page--torn { animation-duration: .01s; } }
'@
[IO.File]::WriteAllText((Join-Path $dir 'tearOff.css'), $tocCss + "`n", $utf8)

Write-Host '[Module 3: calendarPage.css (cards, borders, toolbar)]'
$pageCss = @'
/* Calendar page polish. Visual only, everything is scoped under .calx */
@property --calx-angle { syntax: "<angle>"; inherits: false; initial-value: 0deg; }

/* Cards: slow moving border, a different colour and speed on each one */
.calx-stats > div, .calx-side aside > div.bg-white, .calx-board + div > div.bg-white { position: relative; }
.calx-stats > div::before, .calx-side aside > div.bg-white::before, .calx-board + div > div.bg-white::before {
  content: ""; position: absolute; inset: -1px; padding: 1.5px; border-radius: inherit; pointer-events: none;
  background: conic-gradient(from var(--calx-angle), transparent 0 55%, var(--calx-c, #a00000) 75%, transparent 95%);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor; mask-composite: exclude;
  animation: calx-spin var(--calx-speed, 24s) linear infinite;
}
.calx-stats > div:nth-child(1) { --calx-c: #a00000; --calx-speed: 22s; }
.calx-stats > div:nth-child(2) { --calx-c: #f97316; --calx-speed: 28s; }
.calx-stats > div:nth-child(3) { --calx-c: #3b82f6; --calx-speed: 25s; }
.calx-stats > div:nth-child(4) { --calx-c: #a855f7; --calx-speed: 32s; }
.calx-stats > div:nth-child(even)::before { animation-direction: reverse; }
.calx-side aside > div.bg-white:nth-of-type(2) { --calx-c: #0d9488; --calx-speed: 30s; }
.calx-side aside > div.bg-white:nth-of-type(3) { --calx-c: #6366f1; --calx-speed: 36s; }
.calx-board + div > div.bg-white:nth-of-type(2) { --calx-c: #db2777; --calx-speed: 34s; }
.calx-board + div > div.bg-white:nth-of-type(3) { --calx-c: #ca8a04; --calx-speed: 27s; }
@keyframes calx-spin { to { --calx-angle: 360deg; } }

/* Summary cards */
.calx-stats > div { overflow: hidden; background-image: linear-gradient(135deg, transparent 55%, color-mix(in srgb, var(--calx-c) 9%, transparent)); transition: transform .2s, box-shadow .2s; }
.calx-stats > div:hover { transform: translateY(-3px); box-shadow: 0 12px 24px -12px color-mix(in srgb, var(--calx-c) 45%, transparent); }
.calx-stats span.text-2xl { font-size: 28px; font-variant-numeric: tabular-nums; }

/* Main calendar card and toolbar */
.calx-board { box-shadow: 0 18px 40px -28px rgba(16,24,40,.35); }
.calx-board > header { padding-bottom: 14px; border-bottom: 1px solid rgba(148,163,184,.25); }
.calx-board > header h2 { font-size: 22px; font-weight: 800; letter-spacing: -.02em; }
.calx-board > header button { transition: background-color .15s, color .15s, transform .15s; }
.calx-board > header button:not(:disabled):active { transform: scale(.94); }
.calx-board > header input { transition: width .2s, border-color .2s, box-shadow .2s; }
.calx-board > header input:focus { width: 14rem; box-shadow: 0 0 0 3px rgba(160,0,0,.12); }

@media (prefers-reduced-motion: reduce) {
  .calx-stats > div::before, .calx-side aside > div.bg-white::before, .calx-board + div > div.bg-white::before { animation: none; }
  .calx-stats > div, .calx-board > header button, .calx-board > header input { transition: none; }
}
'@
[IO.File]::WriteAllText((Join-Path $pageDir 'calendarPage.css'), $pageCss + "`n", $utf8)

Write-Host '[Module 4: CalendarView.tsx (sirf classNames + css import)]'
if ($done) { Write-Host '  Pehle se applied, skip.' } else {
  if ($raw.Contains("`r`n")) { $page = $page.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($pagePath, $page, $utf8)
}
Write-Host 'Done. http://localhost:4000/app/calendar refresh karein.' -ForegroundColor Green