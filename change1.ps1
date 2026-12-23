# change8 - Loading ke waqt shimmer skeleton cards. Sirf frontend.
# Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change8.ps1
# Wapas karna ho:   powershell -ExecutionPolicy Bypass -File .\change8.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
$dir = Join-Path $root 'frontend\src\pages\machinistPortal'
$tsxPath = Join-Path $dir 'MachinistLogin.tsx'
$cssPath = Join-Path $dir 'shopFloor\machinistShopFloor.css'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$raw = [IO.File]::ReadAllText($tsxPath)
$nl = if ($raw.Contains("`r`n")) { "`r`n" } else { "`n" }
$tsx = $raw.Replace("`r`n", "`n")
$css = [IO.File]::ReadAllText($cssPath)
function LF($s) { $s.Replace("`r`n", "`n") }

$pairs = @(
  @{ old = (LF '  const [tick, setTick] = useState(0);'); new = (LF @'
  const [tick, setTick] = useState(0);
  const [hasLoaded, setHasLoaded] = useState(false);
'@) },
  @{ old = (LF '      setTick(0);'); new = (LF @'
      setTick(0);
      setHasLoaded(true);
'@) },
  @{ old = "`n          {visibleItems.map("; new = (LF @'

          {!hasLoaded &&
            !loadError &&
            Array.from({ length: 6 }, (_, n) => (
              <div key={`skel-${n}`} className="skelcard" aria-hidden="true">
                <span className="shimmer skel--art" />
                <span className="shimmer skel--title" />
                <span className="shimmer skel--sub" />
                <span className="shimmer skel--badge" />
                <span className="shimmer skel--line" />
                <span className="shimmer skel--bar" />
                <span className="shimmer skel--foot" />
              </div>
            ))}
          {visibleItems.map(
'@).TrimEnd("`n") }
)

$start = '/* >>> machinist-shimmer */'
$end = '/* <<< machinist-shimmer */'
$block = LF @'
/* >>> machinist-shimmer */
.machinist-shop-floor .skelcard { display: flex; flex-direction: column; gap: .55rem; padding: 1rem; border-radius: 1rem; border: 1px solid var(--card-line); background: var(--card); }
.machinist-shop-floor .shimmer { display: block; flex: none; border-radius: 6px; background: linear-gradient(90deg, rgba(255,255,255,.06) 25%, rgba(255,255,255,.14) 50%, rgba(255,255,255,.06) 75%); background-size: 200% 100%; animation: mp-shimmer 1.5s ease-in-out infinite; }
.machinist-shop-floor .skel--art { height: 8rem; border-radius: 10px; }
.machinist-shop-floor .skel--title { height: 1rem; width: 70%; }
.machinist-shop-floor .skel--sub { height: .75rem; width: 45%; }
.machinist-shop-floor .skel--badge { height: 1.2rem; width: 6rem; border-radius: 99px; }
.machinist-shop-floor .skel--line { height: .75rem; width: 90%; }
.machinist-shop-floor .skel--bar { height: 6px; }
.machinist-shop-floor .skel--foot { height: 2rem; }
.machinist-shop-floor .grid--stack > .skelcard ~ .skelcard { display: none; }
@keyframes mp-shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
@media (prefers-reduced-motion: reduce) { .machinist-shop-floor .shimmer { animation: none; } }
/* <<< machinist-shimmer */
'@

$applied = $tsx.Contains('const [hasLoaded,')
if ($Undo -and -not $applied) { Write-Host 'Kuch undo karne ko nahi.'; return }
if (-not $Undo -and $applied) { Write-Host 'Already applied.'; return }
foreach ($p in $pairs) {
  $from = if ($Undo) { $p.new } else { $p.old }
  $to = if ($Undo) { $p.old } else { $p.new }
  if (-not $tsx.Contains($from)) { throw 'MachinistLogin.tsx expected jaisa nahi. Koi file change nahi hui.' }
  $tsx = $tsx.Replace($from, $to)
}
if ($Undo) {
  $css = [regex]::Replace($css, '(\r?\n)?' + [regex]::Escape($start) + '[\s\S]*?' + [regex]::Escape($end) + '(\r?\n)?', '')
} else {
  $css = $css + "`n" + $block + "`n"
}
[IO.File]::WriteAllText($tsxPath, $tsx.Replace("`n", $nl), $utf8)
[IO.File]::WriteAllText($cssPath, $css, $utf8)
if ($Undo) { Write-Host 'Undo ho gaya.' } else { Write-Host 'change8 apply ho gaya. Browser mein Ctrl+F5 karein.' }