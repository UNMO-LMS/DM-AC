# change3.ps1 - Outlook jaisi command bar aur mini calendar (sirf frontend). change1, change2 ke baad.
# Run from the Code2 folder:  powershell -ExecutionPolicy Bypass -File .\change3.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { throw 'Ye script Code2 folder mein rakh kar chalayen.' }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$files = @{}
$crlf = @{}
function Get-Src($rel) {
    if (-not $files.ContainsKey($rel)) {
        $path = Join-Path $root $rel
        if (-not (Test-Path $path)) { throw "File nahi mili: $rel. Pehle change1.ps1 chalayen." }
        $text = [IO.File]::ReadAllText($path, $utf8)
        $crlf[$rel] = $text.Contains("`r`n")
        $files[$rel] = $text.Replace("`r`n", "`n")
    }
    return $files[$rel]
}
function Edit-Src($rel, $old, $new) {
    $text = Get-Src $rel
    $old = $old.Replace("`r`n", "`n")
    $new = $new.Replace("`r`n", "`n")
    $count = ($text.Length - $text.Replace($old, '').Length) / $old.Length
    if ($count -ne 1) { throw "$rel : anchor $count dafa mila (1 chahiye): $old -- Kuch change nahi kiya." }
    $files[$rel] = $text.Replace($old, $new)
}

$view = 'frontend/src/pages/calendar/CalendarView.tsx'
$bar = 'frontend/src/components/calendar/CalendarToolbar.tsx'
$mini = 'frontend/src/components/calendar/GlassCalendar.tsx'
$cssRel = 'frontend/src/pages/calendar/calendarOutlook.css'
if ((Get-Src $cssRel).Contains('change3:')) {
    Write-Host 'change3 pehle se laga hua hai.' -ForegroundColor Yellow
    return
}

# ===== Module 1: Command bar mein New event =====
Edit-Src $bar '  workWeek: boolean;' @'
  workWeek: boolean;
  onNew?: () => void;
'@
Edit-Src $bar 'import { formatPeriodLabel } from "../../lib/calendarUtils";' 'import { addDays, formatPeriodLabel, startOfWeek } from "../../lib/calendarUtils";'
Edit-Src $bar '  const title =
    p.view === "year"' '  const weekStart = startOfWeek(p.anchor);
  const long = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const title =
    p.view === "week" ? `${long(weekStart)} - ${long(addDays(weekStart, p.workWeek ? 4 : 6))}`
    : p.view === "year"'
Edit-Src $bar @'
          Today
        </button>
'@ @'
          <Calendar className="w-4 h-4" />
          Today
        </button>
'@
Edit-Src $bar '        <label className="relative">' @'
        {p.onNew && (
          <button type="button" className="ol-new" onClick={p.onNew} title="New event (N)">
            <CalendarDays className="w-4 h-4" />
            New event
          </button>
        )}
        <label className="relative">
'@
Edit-Src $bar '<Filter className="w-4 h-4" />' '<Filter className="w-4 h-4" />
          <span className="ol-label">Filter</span>'

Edit-Src $view '                  workWeek={workWeek}' '                  workWeek={workWeek}
                  onNew={isMachinistPortalView ? undefined : () => openCreate("event")}'
Edit-Src $view @'
              <button
                type="button"
                onClick={() => openCreate("event")}
                className="inline-flex items-center justify-center h-9 px-4 rounded-lg bg-primary hover:opacity-90 text-white text-[13px] font-semibold transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.08)] cursor-pointer"
              >
                New Event
              </button>

'@.TrimEnd("`r", "`n") ''

# ===== Module 2: Mini calendar Outlook jaisa =====
Edit-Src $mini 'import { ChevronLeft, ChevronRight, PenLine, Plus } from "lucide-react";' 'import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, PenLine, Plus } from "lucide-react";'
Edit-Src $mini '<ChevronLeft aria-hidden />' '<ArrowUp aria-hidden />'
Edit-Src $mini '<ChevronRight aria-hidden />' '<ArrowDown aria-hidden />'
Edit-Src $mini '  const stripRef = useRef<HTMLDivElement>(null);' @'
  const stripRef = useRef<HTMLDivElement>(null);
  const [showNext, setShowNext] = useState(false);
'@
# Selected week ki blue patti
Edit-Src $mini '      isSelected && "is-selected",' @'
      isSelected && "is-selected",
      isSameDay(startOfWeek(day), startOfWeek(selected)) && "in-week",
'@
Edit-Src $mini '              <div key={formatDateKey(day)}>{renderDay(day)}</div>' '              <div key={formatDateKey(day)}>{showNext && day > monthStart && day.getMonth() !== anchor.getMonth() ? null : renderDay(day)}</div>'
# Agla mahina (khulne / band hone wala)
Edit-Src $mini '        {onCreate && (' @'
        {mode === "month" && showNext && (() => {
          const next = addMonths(monthStart, 1);
          return (
            <div className="gcal__next">
              <p>{next.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</p>
              <div className="gcal__grid">
                {WEEKDAYS.map((d, i) => (
                  <span key={i} aria-hidden>{d}</span>
                ))}
                {Array.from({ length: 42 }, (_, i) => addDays(startOfWeek(next), i)).map((day) => (
                  <div key={formatDateKey(day)}>{day.getMonth() === next.getMonth() ? renderDay(day) : null}</div>
                ))}
              </div>
            </div>
          );
        })()}

        {mode === "month" && (
          <button type="button" className="gcal__more" aria-expanded={showNext} aria-label={showNext ? "Hide next month" : "Show next month"} onClick={() => setShowNext((v) => !v)}>
            {showNext ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
          </button>
        )}

        {onCreate && (
'@

# ===== Module 3: Styles =====
$css = @'
/* change3: Outlook command bar */
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head { background: #faf9f8; padding: 6px 16px; row-gap: 4px; min-height: 0; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head header { flex-direction: column; align-items: stretch; gap: 6px; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head header > div:last-child { order: 1; flex-wrap: wrap; gap: 4px; padding: 5px 8px; background: #fff; border-radius: 8px; box-shadow: 0 1px 4px rgba(0,0,0,.14); }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head header > div:first-child { order: 2; justify-content: flex-start; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head header button.ol-new { order: 0; display: inline-flex; align-items: center; gap: 8px; height: 34px; margin-right: 8px; padding: 0 16px; border: 0; border-radius: 4px; background: var(--blue) !important; color: #fff; font-size: 14px; font-weight: 600; white-space: nowrap; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head header button.ol-new:hover { background: var(--blue-h) !important; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head .cal-views { order: 1; border: 0; padding: 0; gap: 2px; background: transparent; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head header button[aria-label="Filters"] { order: 2; display: inline-flex; align-items: center; gap: 6px; width: auto !important; height: 34px; padding: 0 10px; border: 0; border-radius: 4px; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head header label { order: 3; margin-left: auto; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head header > div:first-child > button:first-child { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-width: 110px; }
@media (min-width: 1200px) {
  .calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head:has(.gc-brand [aria-expanded="true"]) header > div:first-child { padding-left: 252px; }
}
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc.calx-gc .gc-drawer { top: 170px !important; }

/* change3: Outlook mini calendar */
.calx.calx-outlook .gcal__glass { display: flex; flex-direction: column; }
.calx.calx-outlook .gcal__tabs { order: 9; align-self: flex-start; margin-top: 6px; transform: scale(.85); transform-origin: left; }
.calx.calx-outlook .gcal__range { display: none; }
.calx.calx-outlook.calx-outlook .gcal__head p, .calx.calx-outlook .gcal__next p { font-size: 15px; font-weight: 600; color: #242424; }
.calx.calx-outlook .gcal__head p span { font-size: inherit; font-weight: inherit; color: inherit; margin-left: 4px; }
.calx.calx-outlook .gcal__next p { margin: 10px 0 6px; padding-left: 4px; }
.calx.calx-outlook .gcal__grid { column-gap: 0; row-gap: 2px; }
.calx.calx-outlook .gcal__grid > div { display: grid; place-items: center; min-height: 30px; }
.calx.calx-outlook .gcal__grid > div:has(> .in-week) { background: #cfe4fa; border-block: 1px solid #0f6cbd; }
.calx.calx-outlook .gcal__grid > div:nth-child(7n+1):has(> .in-week) { border-left: 1px solid #0f6cbd; }
.calx.calx-outlook .gcal__grid > div:nth-child(7n):has(> .in-week) { border-right: 1px solid #0f6cbd; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .gcal__day { width: 28px; height: 28px; min-height: 0; padding: 0; border-radius: 50%; color: #242424; font-size: 13px; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .gcal__day.is-outside { color: #757575; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .gcal__day.is-selected { background: transparent; color: #242424; font-weight: 700; box-shadow: none; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .gcal__day.is-today { background: var(--blue); color: #fff; font-weight: 700; }
.calx.calx-outlook .gcal__dots { display: none; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .gcal__next .gcal__day.is-outside:not(:disabled):not(.is-today) { color: #242424; }
.calx.calx-outlook .gcal__more { align-self: center; display: grid; place-items: center; width: 100%; height: 24px; margin-top: 4px; border-bottom: 1px solid var(--line); color: #616161; }
.calx.calx-outlook .gcal__more svg { width: 16px; height: 16px; }
.calx.calx-outlook .ol-label { font-size: 14px; }
'@

# ===== Save =====
$backup = Join-Path (Split-Path $root -Parent) ('calendar-backup3-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
$files[$cssRel] = (Get-Src $cssRel).TrimEnd() + "`n`n" + $css.Replace("`r`n", "`n") + "`n"
foreach ($rel in @($files.Keys)) {
    $copy = Join-Path $backup $rel
    New-Item -ItemType Directory -Force (Split-Path $copy -Parent) | Out-Null
    Copy-Item (Join-Path $root $rel) $copy
}
foreach ($rel in @($files.Keys)) {
    $text = $files[$rel]
    if ($crlf[$rel]) { $text = $text.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText((Join-Path $root $rel), $text, $utf8)
    Write-Host "Updated: $rel" -ForegroundColor Green
}
Write-Host "Backup:  $backup" -ForegroundColor Gray