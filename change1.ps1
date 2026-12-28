# change8.ps1 - Calendar right panel: day and item navigation, smaller size (frontend only)
# Run from the project root:  powershell -ExecutionPolicy Bypass -File .\change8.ps1
$ErrorActionPreference = 'Stop'

$src = Join-Path (Get-Location).Path 'frontend\src'
$barPath = Join-Path $src 'components\calendar\EventSidebar.tsx'
$cssPath = Join-Path $src 'components\calendar\eventSidebar.css'
$viewPath = Join-Path $src 'pages\calendar\CalendarView.tsx'
foreach ($p in @($barPath, $cssPath, $viewPath)) {
    if (-not (Test-Path -LiteralPath $p)) { throw "File not found: $p  (run this script from the project root)" }
}
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Read-Lf($path) { return [IO.File]::ReadAllText($path, $utf8).Replace("`r`n", "`n") }
function Lf($s) { return $s.Replace("`r`n", "`n") }
function Swap($text, $old, $new) {
    $old = Lf $old
    if (-not $text.Contains($old)) { throw "Expected code not found: $old  (nothing was changed)" }
    return $text.Replace($old, (Lf $new))
}

$bar = Read-Lf $barPath
$view = Read-Lf $viewPath
$css = Read-Lf $cssPath

# ---------- Module 1: EventSidebar.tsx (navigation bar) ----------
if (-not $bar.Contains('evs-nav')) {
    $bar = Swap $bar 'import { CalendarDays, CheckCircle2, ChevronDown, ExternalLink,' 'import { CalendarDays, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ExternalLink, List,'
    $bar = Swap $bar 'import { AnimatePresence, MotionConfig, motion } from "motion/react";' @'
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Button as AntButton, Tooltip } from "antd";
'@
    $bar = Swap $bar 'eventOccursOnDay, formatTimeRange }' 'addDays, eventOccursOnDay, formatTimeRange }'
    $bar = Swap $bar 'X, XCircle }' 'XCircle }'
    $bar = Swap $bar '  overview: React.ReactNode;' @'
  overview: React.ReactNode;
  onDayChange: (d: Date) => void;
'@
    $bar = Swap $bar '  const dayEvents = events.filter((e) => eventOccursOnDay(e, day));' @'
  // The hovered or clicked item can be on another day than the selected one.
  const shownDay = event && !eventOccursOnDay(event, day) ? new Date(event.startAt) : day;
  const dayEvents = events.filter((e) => eventOccursOnDay(e, shownDay));
  const index = event ? dayEvents.findIndex((e) => e.id === event.id) : -1;
  const goDay = (step: number) => {
    onSelect(null);
    props.onDayChange(addDays(shownDay, step));
  };
  const goItem = (step: number) => onSelect(dayEvents[(index + step + dayEvents.length) % dayEvents.length]);
'@
    $bar = Swap $bar '        <div className="evs-body">' @'
        <div className="evs-body">
          <nav className="evs-nav" aria-label="Panel navigation">
            <div className="evs-nav__row">
              <AntButton type="text" size="small" aria-label="Previous day" icon={<ChevronLeft size={16} />} onClick={() => goDay(-1)} />
              <strong>{shownDay.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</strong>
              <AntButton type="text" size="small" aria-label="Next day" icon={<ChevronRight size={16} />} onClick={() => goDay(1)} />
              <AntButton size="small" onClick={() => { onSelect(null); props.onDayChange(new Date()); }}>Today</AntButton>
            </div>
            {index >= 0 && (
              <div className="evs-nav__row evs-nav__items">
                <Tooltip title="All items of this day">
                  <AntButton type="text" size="small" icon={<List size={15} />} onClick={() => { props.onDayChange(shownDay); onSelect(null); }}>List</AntButton>
                </Tooltip>
                <span>{index + 1} of {dayEvents.length}</span>
                <AntButton type="text" size="small" aria-label="Previous item" disabled={dayEvents.length < 2} icon={<ChevronLeft size={16} />} onClick={() => goItem(-1)} />
                <AntButton type="text" size="small" aria-label="Next item" disabled={dayEvents.length < 2} icon={<ChevronRight size={16} />} onClick={() => goItem(1)} />
              </div>
            )}
          </nav>
'@
    # the close button is replaced by "List" in the navigation bar
    $a = $bar.IndexOf('<Button variant="ghost" size="sm" aria-label="Close details"')
    $b = if ($a -ge 0) { $bar.IndexOf('</Button>', $a) } else { -1 }
    if ($b -lt 0) { throw 'Close button not found. Nothing was changed.' }
    $bar = $bar.Remove($a, $b + '</Button>'.Length - $a)
    $bar = Swap $bar 'longDate(day)}</h3>' 'longDate(shownDay)}</h3>'
    $bar = Swap $bar 'items. Hover or click one.' 'items. Click one for details.'
}

# ---------- Module 2: CalendarView.tsx (day navigation moves the calendar) ----------
if (-not $view.Contains('onDayChange={')) {
    $view = Swap $view '                openSignal={openSignal}' @'
                openSignal={openSignal}
                onDayChange={(d) => { setSelectedDate(d); setAnchorDate(d); }}
'@
}

# ---------- Module 3: eventSidebar.css (smaller, cleaner panel) ----------
$marker = '/* change8: compact panel */'
$at = $css.IndexOf($marker)
if ($at -ge 0) { $css = $css.Substring(0, $at) }
$block = Lf @'
/* change8: compact panel */
.calx.calx.calx.calx.calx.calx.calx.calx.calx .gc-drawer { width: min(290px, calc(100vw - 52px)); }
.calx.calx.calx.calx.calx.calx.calx .gc-drawer .gc-panel { padding: 0 8px 8px; }
.gc-drawer .evs-nav { position: sticky; top: 0; z-index: 3; margin: 0 -8px 8px; padding: 6px 8px; background: #fff; border-bottom: 1px solid #e5e7eb; }
.evs-nav__row { display: flex; align-items: center; gap: 4px; }
.evs-nav__row strong { flex: 1; text-align: center; font-size: 12px; color: #0f172a; white-space: nowrap; }
.evs-nav__items { margin-top: 4px; }
.evs-nav__items span { margin-left: auto; font-size: 11px; color: #64748b; }
.gc-drawer .evs-stack { gap: 8px; margin-bottom: 0; }
.gc-drawer .evs-card { border-radius: 8px; }
.gc-drawer .evs-content { padding: 8px 10px; font-size: 12px; }
.gc-drawer .evs-toggle { padding: 8px 10px; font-size: 12px; }
.gc-drawer .evs-title { font-size: 14px; }
.gc-drawer .evs-row { gap: 8px; padding: 2px 0; }
.gc-drawer .evs-row dt { font-size: 11px; }
'@

[IO.File]::WriteAllText($barPath, $bar, $utf8)
Write-Host '1. Updated EventSidebar.tsx' -ForegroundColor Green
[IO.File]::WriteAllText($viewPath, $view, $utf8)
Write-Host '2. Updated CalendarView.tsx' -ForegroundColor Green
[IO.File]::WriteAllText($cssPath, $css.TrimEnd() + "`n`n" + $block + "`n", $utf8)
Write-Host '3. Updated eventSidebar.css' -ForegroundColor Green
Write-Host 'Done. Refresh the browser (Ctrl+F5).'