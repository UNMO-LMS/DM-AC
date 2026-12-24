# change18 - Calendar: Tear-off calendar (frontend only)
# 1) Apna component code "tear-off-calendar.tsx" naam se is script ke saath save karein
#    (ya poora code copy kar lein, script clipboard se le legi).
# 2) powershell -ExecutionPolicy Bypass -File .\change2.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
$dir = Join-Path $root 'frontend/src/components/calendar'
$pagePath = Join-Path $root 'frontend/src/pages/calendar/CalendarView.tsx'
$utf8 = New-Object System.Text.UTF8Encoding($false)

$srcFile = Join-Path $PSScriptRoot 'tear-off-calendar.tsx'
if (Test-Path $srcFile) { $src = [IO.File]::ReadAllText($srcFile, $utf8) } else { $src = Get-Clipboard -Raw }
$end = 'export default TearOffCalendar;'
if (-not $src -or -not $src.Contains($end) -or -not $src.Contains('"@phosphor-icons/react"')) {
  throw 'TearOffCalendar ka poora code nahi mila (file ya clipboard). Kuch change nahi kiya.'
}

$raw = [IO.File]::ReadAllText($pagePath, $utf8)
$page = $raw.Replace("`r`n", "`n")
$done = $page.Contains('<TearOffPanel')
$imp = 'import { EventTimeline } from "../../components/calendar/EventTimeline";'
$btn = '<button type="button" aria-pressed={wide}'
if (-not $done -and (-not $page.Contains($imp) -or -not $page.Contains($btn))) {
  throw 'CalendarView.tsx expected code se match nahi karti. Kuch change nahi kiya.'
}

Write-Host '[Module 1] TearOffCalendar.tsx (aap ka component, demo ke baghair)'
$comp = $src.Substring(0, $src.IndexOf($end) + $end.Length).Replace('"@phosphor-icons/react"', '"./tearOffIcons"')
[IO.File]::WriteAllText((Join-Path $dir 'TearOffCalendar.tsx'), $comp + "`n", $utf8)

Write-Host '[Module 2] tearOffIcons.tsx (lucide icons, koi nayi package nahi)'
$icons = @'
import { Check as C, ChevronLeft, ChevronRight, ChevronsDown, Pin, Plus as P, Trash2, X as Close, type LucideIcon, type LucideProps } from "lucide-react";

const icon = (I: LucideIcon) =>
  function Icon({ weight, ...props }: LucideProps & { weight?: "bold" | "fill" }) {
    return <I size="1em" strokeWidth={weight === "bold" ? 3 : 2} fill={weight === "fill" ? "currentColor" : "none"} {...props} />;
  };

export const CaretDoubleDown = icon(ChevronsDown);
export const CaretLeft = icon(ChevronLeft);
export const CaretRight = icon(ChevronRight);
export const Check = icon(C);
export const Plus = icon(P);
export const PushPin = icon(Pin);
export const Trash = icon(Trash2);
export const X = icon(Close);
'@
[IO.File]::WriteAllText((Join-Path $dir 'tearOffIcons.tsx'), $icons, $utf8)

Write-Host '[Module 3] TearOffPanel.tsx + tearOff.css (button aur popup)'
$panel = @'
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
'@
[IO.File]::WriteAllText((Join-Path $dir 'TearOffPanel.tsx'), $panel, $utf8)

$css = @'
.toc-host { position: fixed; inset: 0; z-index: 400; display: flex; overflow: auto; padding: 16px; background: rgba(15,8,10,.6); outline: none; }
.toc-host__box { width: 100%; max-width: 880px; margin: auto; }
.toc-host__close { display: block; margin: 0 0 8px auto; padding: 6px 14px; border-radius: 99px; background: #fff; color: #111; font-size: 13px; font-weight: 600; }
.toc-host .bg-card { background-color: hsl(var(--card)); }
.toc-host .text-card-foreground { color: hsl(var(--card-foreground)); }
.toc-host .bg-muted { background-color: hsl(var(--muted)); }
.toc-host .text-muted-foreground { color: hsl(var(--muted-foreground)); }
.toc-host .border-border { border-color: hsl(var(--border)); }
.toc-host .bg-card\/\[0\.36\] { background-color: hsl(var(--card) / .36); }
.toc-host .bg-background\/\[0\.78\] { background-color: hsl(var(--background) / .78); }
'@
[IO.File]::WriteAllText((Join-Path $dir 'tearOff.css'), $css, $utf8)

Write-Host '[Module 4] CalendarView.tsx (wiring)'
if ($done) { Write-Host '  Pehle se wired hai, skip.' } else {
  [IO.File]::WriteAllText("$pagePath.change18.bak", $raw, $utf8)
  $page = $page.Replace($imp, "$imp`nimport { TearOffPanel } from `"../../components/calendar/TearOffPanel`";")
  $page = $page.Replace($btn, "<TearOffPanel month={anchorDate} />`n              $btn")
  if ($raw.Contains("`r`n")) { $page = $page.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($pagePath, $page, $utf8)
}
Write-Host 'Done. Calendar page par "Tear-off" button dabayen.' -ForegroundColor Green