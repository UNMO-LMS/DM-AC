# change10.ps1  -  Module 8: MOJIBAKE FIX + date picker ko dropdown wali animation
# 1) Mojibake fix: calendar ke prev / next arrows ("a-euro-1 a-euro-o") aur currency symbols (GBP / EUR dropdown) - ab \u escapes, kisi bhi PowerShell mein sahi.
# 2) Date picker popover mein great-ui dropdown wali animation: panel spring (220/28) se height khulta hai,
#    header / weekdays / har week row / footer 45ms stagger se scale 0.8 -> 1 + slide + fade, band par ulte stagger se.
# FRONTEND ONLY. change9 ke baad chalao.
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change10.ps1
# Safe to run twice. Backups: *.bak-change10
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-F($p) { if (-not (Test-Path $p)) { throw "Code2 folder se chalao (file nahi mili: $p)" }; [IO.File]::ReadAllText($p) }
function Write-F($p, $t) { [IO.File]::WriteAllText($p, (($t.TrimEnd()) -replace "`r?`n", "`r`n") + "`r`n", $utf8) }

$dir    = Join-Path $root "frontend/src/components/quotations/design"
$antsel = Join-Path $dir "QuotationAntSelect.tsx"
$dpTsx  = Join-Path $dir "QDatePicker.tsx"
$dpCss  = Join-Path $dir "date-picker.css"

# ================================================================ 1) currency symbols (mojibake fix)
$t = Read-F $antsel
$n = $t
$n = [regex]::Replace($n, '(GBP:\s*)"[^"\r\n]*"', ('${1}"' + '\' + 'u00a3"'))
$n = [regex]::Replace($n, '(EUR:\s*)"[^"\r\n]*"', ('${1}"' + '\' + 'u20ac"'))
if ($n -ne $t) {
  Copy-Item $antsel "$antsel.bak-change10" -Force
  Write-F $antsel $n
  Write-Host "[1] QuotationAntSelect.tsx: currency symbols fixed" -ForegroundColor Green
} else {
  Write-Host "[1] currency symbols already fine - skip" -ForegroundColor DarkGray
}

# ================================================================ 2) QDatePicker.tsx (rewrite: escapes + animation)
$tsx = @'
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, type Variants } from "motion/react";
import { QFieldShell } from "./QField";
import "./animated-select.css";
import "./date-picker.css";

type Props = {
  label: string;
  /** yyyy-mm-dd or "" */
  value: string;
  readOnly?: boolean;
  onChange?: (value: string) => void;
  hasError?: boolean;
  errorText?: string;
};

type Geo = { left: number; top: number; bottom: number; vh: number; vw: number; below: number; above: number };

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WEEK_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const cx = (...a: Array<string | false | null | undefined>) => a.filter(Boolean).join(" ");
const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

function parseIso(s: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || "");
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
}

/* great-ui animated select springs: panel 220/28, items 220/26 with 45ms stagger, reverse on close */
const popVariants: Variants = {
  hidden: {
    opacity: 0,
    height: 0,
    transition: { type: "spring", stiffness: 220, damping: 28, staggerChildren: 0.02, staggerDirection: -1 },
  },
  show: {
    opacity: 1,
    height: "auto",
    transition: { type: "spring", stiffness: 220, damping: 28, staggerChildren: 0.045, delayChildren: 0.05 },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: -14, scale: 0.8 },
  show: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 220, damping: 26 } },
};

function CalendarIcon() {
  return (
    <svg aria-hidden="true" fill="none" height="1em" viewBox="0 0 13 14" width="1em" xmlns="http://www.w3.org/2000/svg">
      <path
        clipRule="evenodd"
        d="M3.75 4.5A.75.75 0 0 1 3 3.75v-.748a1.5 1.5 0 0 0-1.5 1.5v1h10v-1a1.5 1.5 0 0 0-1.5-1.5v.75a.75.75 0 1 1-1.5 0v-.75h-4v.747a.75.75 0 0 1-.75.75ZM8.5 1.501h-4V.75a.75.75 0 0 0-1.5 0v.752a3 3 0 0 0-3 3v6a3 3 0 0 0 3 3h7a3 3 0 0 0 3-3v-6a3 3 0 0 0-3-3v-.75a.75.75 0 0 0-1.5 0v.75Zm-7 5.5v3.5a1.5 1.5 0 0 0 1.5 1.5h7a1.5 1.5 0 0 0 1.5-1.5v-3.5h-10Z"
        fill="currentColor"
        fillRule="evenodd"
      />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg aria-hidden="true" width="1em" height="1em" viewBox="0 0 16 16">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M2.97 5.47a.75.75 0 0 1 1.06 0L8 9.44l3.97-3.97a.75.75 0 1 1 1.06 1.06l-4.5 4.5a.75.75 0 0 1-1.06 0l-4.5-4.5a.75.75 0 0 1 0-1.06"
        clipRule="evenodd"
      />
    </svg>
  );
}

/** Quotation date field: label inside the box, HeroUI-style segments + animated calendar popover. */
export function QDatePicker({ label, value, readOnly = false, onChange, hasError = false, errorText }: Props) {
  const parsed = parseIso(value);
  const today = useMemo(() => {
    const t = new Date();
    return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() };
  }, []);

  const [open, setOpen] = useState(false);
  const [settled, setSettled] = useState(false);
  const [yearMode, setYearMode] = useState(false);
  const [view, setView] = useState<{ y: number; m: number }>(() => ({
    y: parsed?.y ?? today.y,
    m: parsed?.m ?? today.m,
  }));
  const [geo, setGeo] = useState<Geo | null>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const openPicker = () => {
    if (readOnly) return;
    setView({ y: parsed?.y ?? today.y, m: parsed?.m ?? today.m });
    setYearMode(false);
    setSettled(false);
    setOpen(true);
  };

  const place = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    setGeo({ left: r.left, top: r.top, bottom: r.bottom, vh, vw, below: vh - r.bottom - 16, above: r.top - 16 });
  }, []);

  useLayoutEffect(() => {
    if (!open) return undefined;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const shiftMonth = (delta: number) => {
    setView((v) => {
      const idx = v.y * 12 + (v.m - 1) + delta;
      return { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
    });
  };

  const choose = (y: number, m: number, d: number) => {
    onChange?.(toIso(y, m, d));
    setOpen(false);
  };

  // calendar cells for the viewed month
  const cells = useMemo(() => {
    const first = new Date(view.y, view.m - 1, 1).getDay();
    const dim = new Date(view.y, view.m, 0).getDate();
    const prevDim = new Date(view.y, view.m - 1, 0).getDate();
    const rows = Math.ceil((first + dim) / 7);
    const out: Array<{ day: number; outside: boolean }> = [];
    for (let i = 0; i < rows * 7; i += 1) {
      const day = i - first + 1;
      if (day < 1) out.push({ day: prevDim + day, outside: true });
      else if (day > dim) out.push({ day: day - dim, outside: true });
      else out.push({ day, outside: false });
    }
    return out;
  }, [view]);

  const years = useMemo(() => Array.from({ length: 25 }, (_, i) => view.y - 12 + i), [view.y]);

  const segs: Array<{ text: string; ph: boolean }> = [
    { text: parsed ? pad(parsed.m) : "mm", ph: !parsed },
    { text: parsed ? pad(parsed.d) : "dd", ph: !parsed },
    { text: parsed ? String(parsed.y) : "yyyy", ph: !parsed },
  ];

  const vh = geo?.vh ?? 800;
  const vw = geo?.vw ?? 1200;
  const W = Math.min(300, vw - 24);
  const dir: "down" | "up" = geo && geo.below < 380 && geo.above > geo.below ? "up" : "down";
  const avail = geo ? (dir === "down" ? geo.below : geo.above) : 400;
  const left = geo ? Math.min(Math.max(geo.left, 12), vw - W - 12) : 0;

  const popover = createPortal(
    <AnimatePresence>
      {open && geo ? (
        <motion.div
          key="q-dp"
          ref={popRef}
          className={cx("q-dp-popover", dir === "up" && "q-dp-popover--up")}
          role="dialog"
          aria-label={`${label}, ${MONTHS[view.m - 1]} ${view.y}`}
          variants={popVariants}
          initial="hidden"
          animate="show"
          exit="hidden"
          onAnimationComplete={(def) => {
            if (def === "show") setSettled(true);
          }}
          style={{
            position: "fixed",
            left,
            width: W,
            maxHeight: Math.max(260, avail),
            overflowY: settled ? "auto" : "hidden",
            zIndex: 1100,
            ...(dir === "down" ? { top: geo.bottom + 8 } : { bottom: vh - geo.top + 8 }),
          }}
        >
          <div className="q-dp-calendar" role="application">
            <motion.header className="q-dp-header" variants={itemVariants}>
              <button
                type="button"
                className="q-dp-year-trigger"
                aria-expanded={yearMode}
                onClick={() => setYearMode((v) => !v)}
              >
                <span>
                  {MONTHS[view.m - 1]} {view.y}
                </span>
                <span className="q-dp-year-trigger__icon">
                  <ChevronDownIcon />
                </span>
              </button>
              <button type="button" className="q-dp-nav" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
                {"\u2039"}
              </button>
              <button type="button" className="q-dp-nav q-dp-nav--next" aria-label="Next month" onClick={() => shiftMonth(1)}>
                {"\u203a"}
              </button>
            </motion.header>

            {yearMode ? (
              <motion.div className="q-dp-year-grid" role="listbox" variants={itemVariants}>
                {years.map((y) => (
                  <button
                    key={y}
                    type="button"
                    className="q-dp-year-cell"
                    data-selected={y === view.y || undefined}
                    onClick={() => {
                      setView((v) => ({ ...v, y }));
                      setYearMode(false);
                    }}
                  >
                    {y}
                  </button>
                ))}
              </motion.div>
            ) : (
              <table className="q-dp-grid" role="grid" aria-label={`${MONTHS[view.m - 1]} ${view.y}`}>
                <motion.thead variants={itemVariants}>
                  <tr>
                    {WEEK_DAYS.map((d) => (
                      <th key={d} className="q-dp-head-cell">
                        {d}
                      </th>
                    ))}
                  </tr>
                </motion.thead>
                <tbody>
                  {Array.from({ length: cells.length / 7 }, (_, row) => (
                    <motion.tr key={row} variants={itemVariants}>
                      {cells.slice(row * 7, row * 7 + 7).map((c, i) => {
                        const selected =
                          !c.outside && parsed?.y === view.y && parsed?.m === view.m && parsed?.d === c.day;
                        const isToday =
                          !c.outside && today.y === view.y && today.m === view.m && today.d === c.day;
                        return (
                          <td key={`${row}-${i}`}>
                            <button
                              type="button"
                              className="q-dp-cell"
                              data-outside-month={c.outside || undefined}
                              data-selected={selected || undefined}
                              data-today={isToday || undefined}
                              onClick={() => !c.outside && choose(view.y, view.m, c.day)}
                            >
                              {c.day}
                            </button>
                          </td>
                        );
                      })}
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            )}

            <motion.div className="q-dp-footer" variants={itemVariants}>
              <button type="button" className="q-dp-link" onClick={() => choose(today.y, today.m, today.d)}>
                Today
              </button>
              {value ? (
                <button
                  type="button"
                  className="q-dp-link q-dp-link--muted"
                  onClick={() => {
                    onChange?.("");
                    setOpen(false);
                  }}
                >
                  Clear
                </button>
              ) : null}
            </motion.div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );

  return (
    <QFieldShell label={label} error={hasError ? errorText || "Missing field" : undefined}>
      <div
        ref={triggerRef}
        className={cx(
          "q-as-trigger q-dp-trigger",
          open && "is-focused",
          readOnly && "is-disabled",
          hasError && "is-error",
        )}
        role="group"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-disabled={readOnly || undefined}
        tabIndex={readOnly ? -1 : 0}
        onClick={() => (open ? setOpen(false) : openPicker())}
        onKeyDown={(e) => {
          if (readOnly) return;
          if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
            e.preventDefault();
            openPicker();
          }
        }}
      >
        <span className="q-as-value q-dp-segments">
          {segs.map((s, i) => (
            <React.Fragment key={i}>
              {i > 0 ? <span className="q-dp-literal">/</span> : null}
              <span className="q-dp-seg" data-placeholder={s.ph || undefined}>
                {s.text}
              </span>
            </React.Fragment>
          ))}
        </span>
        <span className="q-as-suffix q-dp-icon">
          <CalendarIcon />
        </span>
      </div>
      {popover}
    </QFieldShell>
  );
}
'@
$cur = Read-F $dpTsx
if ($cur.Contains("popVariants")) {
  Write-Host "[2] QDatePicker.tsx already animated - skip" -ForegroundColor DarkGray
} else {
  Copy-Item $dpTsx "$dpTsx.bak-change10" -Force
  Write-F $dpTsx $tsx
  Write-Host "[2] QDatePicker.tsx rewritten (arrows fixed + dropdown animation)" -ForegroundColor Green
}

# ================================================================ 3) CSS: purani CSS animation hatao (ab motion animate karta hai)
$c = Read-F $dpCss
if ($c.Contains("animation: q-dp-pop 0.16s ease-out;")) {
  Copy-Item $dpCss "$dpCss.bak-change10" -Force
  $c = $c.Replace("animation: q-dp-pop 0.16s ease-out;", "animation: none;")
  Write-F $dpCss $c
  Write-Host "[3] date-picker.css: purani popover animation hata di" -ForegroundColor Green
} else {
  Write-Host "[3] date-picker.css already done - skip" -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "change10 done. Browser hard refresh (Ctrl+Shift+R) karo: /app/quotations/add - Deliverables Timeline date kholo." -ForegroundColor Cyan
Write-Host "Agar TypeScript error aaye to terminal ka error mujhe paste kar do." -ForegroundColor Yellow