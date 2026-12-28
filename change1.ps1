# change1.ps1 - Calendar ka Outlook style update (frontend) + run script wait fix
# Run from the Code2 folder:  powershell -ExecutionPolicy Bypass -File .\change1.ps1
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
        if (-not (Test-Path $path)) { throw "File nahi mili: $rel. Kuch change nahi kiya." }
        $text = [IO.File]::ReadAllText($path, $utf8)
        $crlf[$rel] = $text.Contains("`r`n")
        $files[$rel] = $text.Replace("`r`n", "`n")
    }
    return $files[$rel]
}
# Anchor exactly 1 dafa milna chahiye, warna kuch bhi save nahi hota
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
if ((Get-Src $view).Contains('calendarOutlook.css')) {
    Write-Host 'Calendar update pehle se laga hua hai.' -ForegroundColor Yellow
    return
}

# ===== Module 1: Work week button (Mon-Fri) =====
Edit-Src $bar '  onViewChange: (v: CalendarViewMode) => void;' @'
  onViewChange: (v: CalendarViewMode) => void;
  workWeek: boolean;
  onWorkWeek: () => void;
'@
Edit-Src $bar @'
            return (
              <button key={value} type="button" title={label} aria-pressed={p.view === value} onClick={() => p.onViewChange(value)}>
                <Icon className="w-4 h-4" />
                <span>{label.split(" ")[0]}</span>
              </button>
            );
'@ @'
            return (
              <React.Fragment key={value}>
                {value === "week" && (
                  <button type="button" title="Work week (Mon-Fri)" aria-pressed={p.view === "week" && p.workWeek} onClick={p.onWorkWeek}>
                    <CalendarDays className="w-4 h-4" />
                    <span>Work week</span>
                  </button>
                )}
                <button type="button" title={label} aria-pressed={p.view === value && !(value === "week" && p.workWeek)} onClick={() => p.onViewChange(value)}>
                  <Icon className="w-4 h-4" />
                  <span>{label.split(" ")[0]}</span>
                </button>
              </React.Fragment>
            );
'@

Edit-Src $view '                  onViewChange={setView}
                  search={filters.search}' '                  onViewChange={(v) => { setWorkWeek(false); setView(v); }}
                  workWeek={workWeek}
                  onWorkWeek={() => { setWorkWeek(true); setView("week"); }}
                  search={filters.search}'
Edit-Src $view 'const displayDays = view === "day" ? [selectedDate] : weekDays;' 'const displayDays =
    view === "day" ? [selectedDate] : workWeek ? weekDays.filter((d) => d.getDay() !== 0 && d.getDay() !== 6) : weekDays;'

# ===== Module 2: Saaf layout, cards "Insights" button ke peeche =====
Edit-Src $view '  const [showFilters, setShowFilters] = useState(false);' @'
  const [showFilters, setShowFilters] = useState(false);
  const [workWeek, setWorkWeek] = useState(false);
  const [showInsights, setShowInsights] = useState(false);
'@
Edit-Src $view '              <NotificationBellButton />' @'
              <button
                type="button"
                aria-pressed={showInsights}
                onClick={() => setShowInsights((v) => !v)}
                className="ol-insights"
              >
                Insights
              </button>
              <NotificationBellButton />
'@
Edit-Src $view '{!isMachinistPortalView && (
              <div className="calx-stats' '{!isMachinistPortalView && showInsights && (
              <div className="calx-stats'
Edit-Src $view '            {belowFold}' '            {(showInsights || isMachinistPortalView) && belowFold}'

# ===== Module 3: "N" key se new event =====
Edit-Src $view '      if (e.key === "t" || e.key === "T") goToday();' @'
      if (e.key === "t" || e.key === "T") goToday();
      if ((e.key === "n" || e.key === "N") && !modalOpen) {
        e.preventDefault();
        openCreate("event");
      }
'@
Edit-Src $view '[goToday, goPrev, goNext, canGoPrev, canGoNext, setView]);' '[goToday, goPrev, goNext, canGoPrev, canGoNext, setView, modalOpen]);'

# ===== Module 4: Outlook look =====
Edit-Src $view 'calx calx-simple calx-gc calx-ev ' 'calx calx-simple calx-gc calx-ev calx-outlook '
Edit-Src $view 'import "./calendarGoogle.css";' @'
import "./calendarGoogle.css";
import "./calendarOutlook.css";
'@

$css = @'
/* Outlook style. calendarGoogle.css ke upar override */
.calx.calx-simple.calx-gc.calx-gc.calx-outlook { --blue: #0f6cbd; --blue-h: #115ea3; --primary: 207 85% 40%; --line: #e1dfdd; --line2: #edebe9; --hover: #f3f2f1; font-family: "Segoe UI", system-ui, sans-serif; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head { min-height: 60px; padding-inline: 20px; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .gc-brand h1 { font-size: 20px; font-weight: 600; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head header button, .calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head header input, .calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head > div:last-child > button, .calx.calx-outlook.calx-outlook.calx-gc.calx-gc .gc-create { border-radius: 4px; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head > div:last-child > button { height: 36px; padding-inline: 16px; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head > div:last-child > button.ol-insights { background: #fff; color: #242424; border: 1px solid var(--line); font-size: 13px; font-weight: 600; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head > div:last-child > button.ol-insights[aria-pressed="true"] { background: #ebf3fc; color: var(--blue); border-color: var(--blue); }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .gc-create { height: 40px; padding: 0 16px; gap: 8px; font-size: 14px; background: var(--blue); color: #fff; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .gc-create svg { width: 18px; height: 18px; color: #fff; }
@media (min-width: 768px) {
  .calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head .cal-views { display: inline-flex; }
  .calx.calx-outlook.calx-outlook.calx-gc.calx-gc .calx-head header select[aria-label="Calendar view"] { display: none; }
}
@media (min-width: 1200px) { .calx.calx-outlook.calx-outlook.calx-gc.calx-gc .gc-side { width: 280px; } }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .cal-month { border-radius: 4px; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .cal-month__week div { padding: 8px; font-size: 13px; text-align: left; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .cal-day { min-height: 124px; padding: 6px; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .cal-day.is-today { box-shadow: inset 0 3px 0 var(--blue); }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .cal-day__num { align-self: flex-start; margin-inline: 0; font-size: 14px; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .cal-chip, .calx.calx-outlook.calx-outlook.calx-gc.calx-gc .cal-block { border-radius: 3px; border-left: 4px solid var(--tone, #0f6cbd) !important; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc .cal-chip { min-height: 22px; font-size: 13px; }
/* Week / day / work week grid */
.calx.calx-outlook .grid-cols-5 { grid-template-columns: repeat(5, minmax(0, 1fr)); }
.calx.calx-outlook .calx-board .custom-red-scrollbar { border-radius: 4px; box-shadow: none; height: calc(100vh - 190px); max-height: none; }
.calx.calx-outlook [class*="bg-[#A00000]"] { background: var(--blue); }
.calx.calx-outlook [class*="text-[#A00000]"] { color: var(--blue); }
'@

# ===== Module 5: run script backend ka zyada wait kare =====
foreach ($rel in 'run-dev.ps1', 'run-local.ps1') {
    if (-not (Test-Path (Join-Path $root $rel))) { continue }
    $old = '$i -lt 120 -and -not (Test-Port $backendPort)'
    if ((Get-Src $rel).Contains($old)) {
        Edit-Src $rel $old '$i -lt 360 -and -not (Test-Port $backendPort)'
    }
}

# ===== Save (saare anchors pass hone ke baad) =====
$backup = Join-Path (Split-Path $root -Parent) ('calendar-backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
foreach ($rel in @($files.Keys)) {
    $copy = Join-Path $backup $rel
    New-Item -ItemType Directory -Force (Split-Path $copy -Parent) | Out-Null
    Copy-Item (Join-Path $root $rel) $copy
}
[IO.File]::WriteAllText((Join-Path $root 'frontend/src/pages/calendar/calendarOutlook.css'), $css.Replace("`r`n", "`n") + "`n", $utf8)
foreach ($rel in @($files.Keys)) {
    $text = $files[$rel]
    if ($crlf[$rel]) { $text = $text.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText((Join-Path $root $rel), $text, $utf8)
    Write-Host "Updated: $rel" -ForegroundColor Green
}
Write-Host 'Added:   frontend/src/pages/calendar/calendarOutlook.css' -ForegroundColor Green
Write-Host "Backup:  $backup" -ForegroundColor Gray