# change32.ps1  -  Summary ke "Add adjustment" / "Add Item" menus: CLOSE hote waqt bhi animation (change31 ka fix)
#
#  Masla: menu band hote hi React usay DOM se hata deta tha, isliye close animation dikhti hi nahi thi.
#  Fix : panel band hone ke baad thori der (exitMs) screen par rakhte hain, us dauran reverse animation chalti ha:
#        options chhote hokar fade out, phir panel upar ki taraf sametta ha (0.28s).
#
#  Step 1  AppAnchoredPanel.tsx      naya optional prop exitMs (default 0 = purana behaviour, baqi sab panels par koi asar nahi)
#  Step 2  QuotationAnchoredMenu.tsx exitMs prop pass-through (type)
#  Step 3  QuotationSummaryCard.tsx  dono menus par exitMs={280}
#  Step 4  design.css (end ma "change32" block): close animation (reduce-motion par panel foran hat jata ha)
#
#  Pehle change31.ps1 chalna zaroori ha.  FRONTEND ONLY.  Safe to run twice.
#  Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change32.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-F($p) { if (-not (Test-Path $p)) { throw "Code2 folder se chalao (file nahi mili: $p)" }; [IO.File]::ReadAllText($p) }
function Write-F($p, $t) { [IO.File]::WriteAllText($p, (($t.TrimEnd()) -replace "`r?`n", "`r`n") + "`r`n", $utf8) }
function LF($s) { return ($s -replace "`r`n", "`n") }

# pairs = @( @(old, new), ... ): har old text file ma theek 1 bar milna chahiye, warna kuch likhe bina ruk jata ha
function Apply-Edits($text, $pairs, $name) {
  foreach ($pair in $pairs) {
    if ($pair.Count -ne 2) { throw "${name}: edit pair galat banti ha (script bug) - mujhe batao." }
    $old = (LF $pair[0]).TrimEnd("`n")
    $new = (LF $pair[1]).TrimEnd("`n")
    if ($old.Length -eq 0) { throw "${name}: khali search text (script bug) - mujhe batao." }
    $count = ([regex]::Matches($text, [regex]::Escape($old))).Count
    if ($count -ne 1) { throw "${name}: expected 1 match, found $count for:`n$old`n(file local change se alag ho gayi - mujhe file bhejo)" }
    $text = $text.Replace($old, $new)
  }
  return $text
}

$comp    = Join-Path $root "frontend/src/components"
$panelF  = Join-Path $comp "ui/anchored-select/AppAnchoredPanel.tsx"
$menuF   = Join-Path $comp "quotations/QuotationAnchoredMenu.tsx"
$sumF    = Join-Path $comp "quotations/QuotationSummaryCard.tsx"
$cssF    = Join-Path $comp "quotations/design/design.css"

$css = LF (Read-F $cssF)
if ($css -notmatch "change31") { throw "Pehle change31.ps1 chalao (design.css ma change31 block nahi mila)." }

# ================================================================ Step 1) AppAnchoredPanel.tsx
$panel = LF (Read-F $panelF)
$panelNew = $panel
if ($panel -match "exitMs") {
  Write-Host "Step 1: AppAnchoredPanel.tsx pehle se updated - skip" -ForegroundColor Yellow
} else {
  $pairs = @(
    # a) prop type
    @(
      'ignoreOutsideSelector?: string;',
      @'
ignoreOutsideSelector?: string;
  /** Band hone ke baad panel itni ms screen par rakho taake CSS exit animation chal sake (0 = foran hata do). */
  exitMs?: number;
'@
    ),
    # b) prop default
    @(
      '}: AppAnchoredPanelProps) {',
      @'
  exitMs = 0,
}: AppAnchoredPanelProps) {
'@
    ),
    # c) exit state + timer
    @(
      'const [anchorReady, setAnchorReady] = useState(false);',
      @'
const [anchorReady, setAnchorReady] = useState(false);

  // exit animation: band hone ke baad exitMs tak panel mounted rakhte hain (last position ke sath)
  const shownRef = useRef(false);
  const lastRef = useRef<{ styles: typeof floatingStyles; flipUp: boolean } | null>(null);
  const [, setExitTick] = useState(0);

  useEffect(() => {
    if (isOpen || !shownRef.current) return;
    if (!exitMs) {
      shownRef.current = false;
      return;
    }
    const t = window.setTimeout(() => {
      shownRef.current = false;
      setExitTick((n) => n + 1);
    }, exitMs);
    return () => window.clearTimeout(t);
  }, [isOpen, exitMs]);
'@
    ),
    # d) render guard
    @(
      'if (!isOpen || !anchorReady) return null;',
      @'
const isShown = isOpen && anchorReady;
  if (isShown) {
    shownRef.current = true;
    lastRef.current = { styles: floatingStyles, flipUp };
  }
  const closing = !isOpen && exitMs > 0 && shownRef.current && lastRef.current !== null;
  if (!isShown && !closing) return null;
  const panelStyles = isShown || !lastRef.current ? floatingStyles : lastRef.current.styles;
  const panelFlipUp = isShown || !lastRef.current ? flipUp : lastRef.current.flipUp;
'@
    ),
    # e) flip class
    @(
      '${flipUp ? "q-anchored-menu--flip-up" : ""}',
      '${panelFlipUp ? "q-anchored-menu--flip-up" : ""}'
    ),
    # f) style + closing marker
    @(
      'style={floatingStyles}',
      @'
style={panelStyles}
        data-closing={closing ? "true" : undefined}
'@
    )
  )
  $panelNew = Apply-Edits $panel $pairs "AppAnchoredPanel.tsx"
}

# ================================================================ Step 2) QuotationAnchoredMenu.tsx
$menu = LF (Read-F $menuF)
$menuNew = $menu
if ($menu -match "exitMs") {
  Write-Host "Step 2: QuotationAnchoredMenu.tsx pehle se updated - skip" -ForegroundColor Yellow
} else {
  $pairs = @(
    @(
      'panelRole?: "listbox" | "menu";',
      @'
panelRole?: "listbox" | "menu";
  exitMs?: number;
'@
    )
  )
  $menuNew = Apply-Edits $menu $pairs "QuotationAnchoredMenu.tsx"
}

# ================================================================ Step 3) QuotationSummaryCard.tsx
$sum = LF (Read-F $sumF)
$sumNew = $sum
if ($sum -match "exitMs") {
  Write-Host "Step 3: QuotationSummaryCard.tsx pehle se updated - skip" -ForegroundColor Yellow
} else {
  $pairs = @(
    @(
      'maxHeight={320}',
      @'
maxHeight={320}
                exitMs={280}
'@
    ),
    @(
      'minPanelWidth={232}',
      @'
minPanelWidth={232}
                exitMs={280}
'@
    )
  )
  $sumNew = Apply-Edits $sum $pairs "QuotationSummaryCard.tsx"
}

# ================================================================ Step 4) design.css
$cssNew = $css
if ($css -match "change32") {
  Write-Host "Step 4: design.css ma change32 block pehle se ha - skip" -ForegroundColor Yellow
} else {
$block = @'

/* ===== change32: Summary menus - close animation (AppAnchoredPanel exitMs=280 ke sath) ===== */
@keyframes q-sum-panel-out {
  from { opacity: 1; clip-path: inset(-12px -12px -24px -12px round 12px); }
  to   { opacity: 0; clip-path: inset(0 0 100% 0 round 12px); }
}

@keyframes q-sum-panel-out-up {
  from { opacity: 1; clip-path: inset(-24px -12px -12px -12px round 12px); }
  to   { opacity: 0; clip-path: inset(100% 0 0 0 round 12px); }
}

@keyframes q-sum-item-out {
  from { opacity: 1; transform: translateY(0) scale(1); }
  to   { opacity: 0; transform: translateY(-10px) scale(0.8); }
}

.q-anchored-menu.q-sum-menu[data-closing="true"] {
  animation: q-sum-panel-out 0.28s cubic-bezier(0.4, 0, 0.2, 1) both !important;
  pointer-events: none;
}

.q-anchored-menu.q-sum-menu.q-anchored-menu--flip-up[data-closing="true"] {
  animation-name: q-sum-panel-out-up !important;
}

.q-anchored-menu.q-sum-menu[data-closing="true"] .q-anchored-menu__option,
.q-anchored-menu.q-sum-menu[data-closing="true"] .divide-y > div {
  animation: q-sum-item-out 0.22s ease-in both !important;
  animation-delay: 0s !important;
}

@media (prefers-reduced-motion: reduce) {
  .q-anchored-menu.q-sum-menu[data-closing="true"] {
    display: none;
  }
}
'@
  $cssNew = $css.TrimEnd() + "`n" + (LF $block)
}

# ================================================================ Write (sab check pass hone ke baad hi)
if ($panelNew -ne $panel) { Write-F $panelF $panelNew; Write-Host "Step 1: AppAnchoredPanel.tsx updated (exitMs)" -ForegroundColor Green }
if ($menuNew  -ne $menu)  { Write-F $menuF  $menuNew;  Write-Host "Step 2: QuotationAnchoredMenu.tsx updated" -ForegroundColor Green }
if ($sumNew   -ne $sum)   { Write-F $sumF   $sumNew;   Write-Host "Step 3: QuotationSummaryCard.tsx updated (2 menus)" -ForegroundColor Green }
if ($cssNew   -ne $css)   { Write-F $cssF   $cssNew;   Write-Host "Step 4: design.css ma change32 block add hua" -ForegroundColor Green }
Write-Host "`nchange32 done. Browser refresh karo, dono menus kholkar band karo." -ForegroundColor Cyan