# change3.ps1 - Calendar: remove the Today / month row, move Search to the top bar (frontend only)
# Run from the Code2 folder:  powershell -ExecutionPolicy Bypass -File .\change3.ps1
$ErrorActionPreference = 'Stop'

$src = Join-Path (Get-Location).Path 'frontend\src'
$tsxPath = Join-Path $src 'components\calendar\CalendarToolbar.tsx'
$cssPath = Join-Path $src 'pages\calendar\calendarOutlook.css'
foreach ($p in @($tsxPath, $cssPath)) {
    if (-not (Test-Path -LiteralPath $p)) { throw "File not found: $p  (run this script from the Code2 folder)" }
}
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Read-Lf($path) { return [IO.File]::ReadAllText($path, $utf8).Replace("`r`n", "`n") }
function Cut($text, $from, $to, $new) {
    $a = $text.IndexOf($from)
    $b = if ($a -ge 0) { $text.IndexOf($to, $a) } else { -1 }
    if ($b -lt 0) { throw "CalendarToolbar.tsx is different from expected near: $from  (nothing was changed)" }
    return $text.Substring(0, $a) + $new + $text.Substring($b)
}

$tsx = Read-Lf $tsxPath
$css = Read-Lf $cssPath

# ---------- Module 1: CalendarToolbar.tsx ----------
if (-not $tsx.Contains('className="ol-searchbox')) {
    # Step 1: remove Today, arrows and month title row (span keeps the old CSS off the top bar)
    $tsx = Cut $tsx '      <div className="flex items-center gap-2 flex-wrap">' '      <div className="ol-strip' "      <span hidden />`n`n"

    # Step 2: remove title code that is no longer used
    $tsx = Cut $tsx '  const month = p.anchor' "  return (`n    <header" ''
    $tsx = $tsx.Replace('ChevronDown, ChevronLeft, ChevronRight, ', 'ChevronDown, ')
    $tsx = $tsx.Replace("import { addDays, formatPeriodLabel, startOfWeek } from `"../../lib/calendarUtils`";`n", '')

    $tsx = [regex]::Replace($tsx, '(?m)^const ICON = .*\n\n?', '')

    # Step 3: add Search to the top bar, after Print
    $search = @'
        <label className="ol-searchbox relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="search"
            aria-label="Search events"
            value={p.search}
            onChange={(e) => p.onSearchChange(e.target.value)}
            placeholder="Search"
            className="h-9 w-56 pl-9 pr-3 border border-gray-300 text-sm"
          />
        </label>

'@.Replace("`r`n", "`n")
    $mark = "          <span>Print</span>`n        </button>`n"
    $i = $tsx.IndexOf($mark)
    if ($i -lt 0) { throw 'Print button not found. Nothing was changed.' }
    $tsx = $tsx.Insert($i + $mark.Length, $search)
}

# ---------- Module 2: calendarOutlook.css ----------
$marker = '/* change3: search in top bar */'
$at = $css.IndexOf($marker)
if ($at -ge 0) { $css = $css.Substring(0, $at) }
$block = @'
/* change3: search in top bar */
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc.calx-gc .calx-head header label.ol-searchbox { order: 99; margin-left: auto; }
.calx.calx-outlook.calx-outlook.calx-gc.calx-gc.calx-gc.calx-gc .gc-drawer { top: 118px !important; }
'@.Replace("`r`n", "`n")

[IO.File]::WriteAllText($tsxPath, $tsx, $utf8)
Write-Host '1. Updated CalendarToolbar.tsx' -ForegroundColor Green
[IO.File]::WriteAllText($cssPath, $css.TrimEnd() + "`n`n" + $block + "`n", $utf8)
Write-Host '2. Updated calendarOutlook.css' -ForegroundColor Green
Write-Host 'Done. Refresh the browser (Ctrl+F5).'