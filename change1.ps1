# change9.ps1 - side panel: fast slide animation + yellow arrow tab (sirf frontend). change8 ke baad.
# Run:  .\change9.ps1        Undo:  .\change9.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { throw 'Ye script project folder (jis mein frontend hai) mein rakh kar chalayen.' }
$src = Join-Path $root 'frontend/src'
$files = @{ page = 'pages/calendar/CalendarView.tsx'; css = 'pages/calendar/calendarGoogle.css'; panel = 'components/calendar/EventSidebar.tsx' }
$bak = Join-Path $root '.backup-calendar-drawer'
$utf8 = New-Object System.Text.UTF8Encoding($false)

if ($Undo) {
  if (-not (Test-Path $bak)) { Write-Host 'Koi backup nahi mila.'; return }
  foreach ($k in $files.Keys) { Copy-Item (Join-Path $bak "$k.bak") (Join-Path $src $files[$k]) -Force }
  Remove-Item $bak -Recurse -Force
  Write-Host 'Undo ho gaya.' -ForegroundColor Yellow
  return
}
$text = @{}; $crlf = @{}
foreach ($k in $files.Keys) {
  $raw = [IO.File]::ReadAllText((Join-Path $src $files[$k]), $utf8)
  $crlf[$k] = $raw.Contains("`r`n")
  $text[$k] = $raw.Replace("`r`n", "`n")
}
if ($text.page.Contains('gc-drawer')) { Write-Host 'change9 pehle se laga hua hai.'; return }
function At($k, [string]$find, [int]$from = 0) {
  $i = $text[$k].IndexOf($find.Replace("`r`n", "`n"), $from, [StringComparison]::Ordinal)
  if ($i -lt 0) { throw "Anchor nahi mila ($k): $find  -- kuch change nahi kiya." }
  $i
}
function Swap($k, [string]$old, [string]$new) {
  [void](At $k $old)
  $text[$k] = $text[$k].Replace($old, $new)
}
function InsertAfter($k, [string]$after, [string]$find, [string]$add) {
  $i = (At $k $find (At $k $after)) + $find.Length
  $text[$k] = $text[$k].Insert($i, $add)
}

# ---- Module 1: panel open/close state ----
Swap page '  const [openSignal, setOpenSignal] = useState(0);' "  const [panelOpen, setPanelOpen] = useState(false);`n  const [openSignal, setOpenSignal] = useState(0);"
Swap page 'if (ev) setOpenSignal((n) => n + 1);' "if (ev) setOpenSignal((n) => n + 1);`n    setPanelOpen(Boolean(ev));"
InsertAfter page '<MonthGrid' 'setSelectedDate(d);' "`n                        setPanelOpen(true);"
InsertAfter page '<CalendarSidebar section="picker"' 'setSelectedDate(d);' "`n                setPanelOpen(true);"
if ($text.page.Contains('data-detail={pinned.current && hoverEvent ? "open" : "closed"} ')) {
  $text.page = $text.page.Replace('data-detail={pinned.current && hoverEvent ? "open" : "closed"} ', '')
}

# ---- Module 2: drawer + arrow tab ----
$s = At page '<EventSidebar'
$endMark = "`n                }`n              />"
$e = (At page $endMark $s) + $endMark.Length
$open = @'
<div className={`gc-drawer ${panelOpen ? "is-open" : ""}`}>
                <button type="button" className="gc-tab" aria-expanded={panelOpen} aria-label={panelOpen ? "Hide details panel" : "Show details panel"} onClick={() => setPanelOpen((o) => !o)}>
                  <ChevronRight />
                </button>
                <div className="gc-panel">

'@.Replace("`r`n", "`n")
$block = $text.page.Substring($s, $e - $s)
$text.page = $text.page.Substring(0, $s) + $open + "                  " + $block + "`n                </div>`n              </div>" + $text.page.Substring($e)
Swap page 'import { CalendarDays, Menu, Plus, Search } from "lucide-react";' 'import { CalendarDays, ChevronRight, Menu, Plus, Search } from "lucide-react";'

# ---- Module 3: content swap ka wait khatam (yahi delay tha) ----
Swap panel '<AnimatePresence mode="wait" initial={false}>' '<AnimatePresence mode="popLayout" initial={false}>'

# ---- Module 4: CSS ----
$css = @'

/* change9: slide drawer */
P .gc-drawer { position: fixed; z-index: 120; top: 72px; bottom: 16px; right: 0; width: min(340px, calc(100vw - 52px)); transform: translateX(100%); transition: transform .2s cubic-bezier(.2,0,0,1); pointer-events: none; }
P .gc-drawer.is-open { transform: translateX(0); }
P .gc-panel { height: 100%; overflow-y: auto; padding: 12px; background: #fff; border: 1px solid var(--line); border-right: 0; border-radius: 14px 0 0 14px; box-shadow: -8px 0 24px rgba(15,23,42,.14); visibility: hidden; transition: visibility 0s .2s; pointer-events: auto; }
P .gc-drawer.is-open .gc-panel { visibility: visible; transition: none; }
P .gc-drawer .evs { display: block; position: static; width: 100%; max-height: none; padding: 0; background: none; border: 0; box-shadow: none; }
P .gc-drawer .evs-handle { display: none; }
P .gc-drawer .evs-body { display: block; max-height: none; padding: 0; }
P .gc-drawer .evs-body > section:last-child { display: none; }
P .gc-tab { position: absolute; left: -34px; bottom: 16px; display: grid; place-items: center; width: 34px; height: 44px; border-radius: 10px 0 0 10px; background: #facc15; color: #422006; box-shadow: -3px 3px 10px rgba(15,23,42,.18); pointer-events: auto; cursor: pointer; transition: background .15s; }
P .gc-tab:hover { background: #eab308; }
P .gc-tab svg { width: 20px; height: 20px; transition: transform .2s; transform: rotate(180deg); }
P .gc-drawer.is-open .gc-tab svg { transform: none; }
@media (max-width: 1099px) { P .gc-drawer { top: 108px; } }
@media (max-width: 639px) { P .gc-drawer { top: 144px; } }
@media (prefers-reduced-motion: reduce) { P .gc-drawer, P .gc-tab svg { transition: none; } }
'@
$css = [regex]::Replace($css, '(?<![\w-])P(?= [.{])', '.calx.calx-simple.calx-gc.calx-gc.calx-gc.calx-gc.calx-gc')
$text.css = $text.css + $css.Replace("`r`n", "`n") + "`n"

New-Item -ItemType Directory -Force $bak | Out-Null
foreach ($k in $files.Keys) {
  $path = Join-Path $src $files[$k]
  Copy-Item $path (Join-Path $bak "$k.bak") -Force
  $out = $text[$k]
  if ($crlf[$k]) { $out = $out.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($path, $out, $utf8)
}
Write-Host 'change9 apply ho gaya. Page refresh karein.' -ForegroundColor Green