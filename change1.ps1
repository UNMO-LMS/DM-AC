# change6.ps1 - Calendar right panel: better date header + close on outside click (frontend only)
# Run AFTER change4.ps1, from the project root:  powershell -ExecutionPolicy Bypass -File .\change6.ps1
$ErrorActionPreference = 'Stop'

$src = Join-Path (Get-Location).Path 'frontend\src'
$sidePath = Join-Path $src 'components\calendar\EventSidebar.tsx'
$cssPath = Join-Path $src 'components\calendar\eventSidebar.css'
$viewPath = Join-Path $src 'pages\calendar\CalendarView.tsx'
foreach ($p in @($sidePath, $cssPath, $viewPath)) {
    if (-not (Test-Path -LiteralPath $p)) { throw "File not found: $p  (run this script from the project root)" }
}
$utf8 = New-Object System.Text.UTF8Encoding($false)
function To-Lf($text) { return $text.Replace("`r`n", "`n") }
function Read-Lf($path) { return To-Lf ([IO.File]::ReadAllText($path, $utf8)) }
function Swap($text, $old, $new, $what) {
    $old = To-Lf $old
    if (-not $text.Contains($old)) { throw "$what not found. Nothing was changed." }
    return $text.Replace($old, (To-Lf $new))
}

$side = Read-Lf $sidePath
$css = Read-Lf $cssPath
$view = Read-Lf $viewPath
if (-not $side.Contains('evs-close')) { throw 'Run change4.ps1 first. Nothing was changed.' }

# ---------- Module 1: EventSidebar.tsx (date header) ----------
if (-not $side.Contains('evs-nav__head')) {
    $pattern = '(?s)<div className="evs-nav__row">\s*<AntButton[^\n]*aria-label="Previous day".*?onClick=\{props\.onClose\} />\s*</div>'
    if (-not [regex]::IsMatch($side, $pattern)) { throw 'Panel header not found. Nothing was changed.' }
    $header = To-Lf @'
<div className="evs-nav__head">
              <span className="evs-nav__date">
                <CalendarDays size={16} aria-hidden />
                {shownDay.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
              </span>
              <AntButton type="text" size="small" className="evs-close" aria-label="Close panel" title="Close" icon={<X size={16} />} onClick={props.onClose} />
            </div>
            <div className="evs-nav__row evs-nav__days">
              <AntButton size="small" aria-label="Previous day" icon={<ChevronLeft size={16} />} onClick={() => goDay(-1)} />
              <AntButton size="small" className="evs-today" onClick={() => { onSelect(null); props.onDayChange(new Date()); }}>Today</AntButton>
              <AntButton size="small" aria-label="Next day" icon={<ChevronRight size={16} />} onClick={() => goDay(1)} />
            </div>
'@
    $side = [regex]::Replace($side, $pattern, [System.Text.RegularExpressions.MatchEvaluator] { param($m) $header.TrimEnd() })
}

# ---------- Module 2: CalendarView.tsx (close on outside click) ----------
if (-not $view.Contains('closedOutside')) {
    $view = Swap $view "  useEffect(() => {`n    pinned.current = false;" @'
  // Panel ke bahar click = panel band. Events, mini calendar, popups aur modal ko chhor kar.
  const closedOutside = useRef(false);
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      closedOutside.current = false;
      const target = e.target;
      if (!panelOpen || e.button !== 0 || !(target instanceof Element) || target === document.documentElement) return;
      if (target.closest('.gc-drawer, .cal-chip, .cal-block, [data-event-block], .cal-agenda__item, .cal-more, .cal-pop, .mcal, [role="dialog"], [role="alertdialog"], .evm-backdrop, .ant-modal-root, .ant-tooltip, .ant-popover')) return;
      closedOutside.current = true;
      clearTimeout(panelTimer.current);
      setPanelOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [panelOpen]);

  useEffect(() => {
    pinned.current = false;
'@ 'Panel state'

    $view = Swap $view @'
                        clearTimeout(panelTimer.current);
                        panelTimer.current = setTimeout(() => setPanelOpen(true), 220);

'@ @'
                        clearTimeout(panelTimer.current);
                        // jis click ne panel band kiya, woh dobara na khole
                        if (!closedOutside.current) panelTimer.current = setTimeout(() => setPanelOpen(true), 220);
                        closedOutside.current = false;

'@ 'Month day click'
}

# ---------- Module 3: eventSidebar.css (header style) ----------
$marker = '/* change6-panel: date header */'
$at = $css.IndexOf($marker)
if ($at -ge 0) { $css = $css.Substring(0, $at) }
$block = @'
/* change6-panel: date header */
.gc-drawer.gc-drawer .evs-nav { padding: 10px 10px 8px; }
.evs-nav__head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
.evs-nav__date { display: inline-flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 700; color: #020617; white-space: nowrap; user-select: none; }
.evs-nav__date svg { color: #A00000; flex-shrink: 0; }
.evs-nav__days { gap: 6px; }
.gc-drawer.gc-drawer .evs-nav__days .evs-today { flex: 1; font-weight: 600; }
.gc-drawer.gc-drawer .evs-nav__days button:hover { border-color: #A00000 !important; color: #A00000 !important; background: #fdecec !important; }
.gc-drawer.gc-drawer .evs-nav__items { margin-top: 8px; padding-top: 6px; border-top: 1px solid #e2e8f0; }
'@

[IO.File]::WriteAllText($sidePath, $side, $utf8)
[IO.File]::WriteAllText($viewPath, $view, $utf8)
[IO.File]::WriteAllText($cssPath, $css.TrimEnd() + "`n`n" + (To-Lf $block) + "`n", $utf8)
Write-Host 'Done: EventSidebar.tsx, CalendarView.tsx, eventSidebar.css updated.' -ForegroundColor Green