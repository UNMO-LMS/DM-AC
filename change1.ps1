# change10 - Machinist Portal: "pehle machine select karein" guidance + image fallback. Sirf frontend UI.
# change9.ps1 ke baad. Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change10.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
$dir = Join-Path $root 'frontend\src\pages\machinistPortal'
$loginPath = Join-Path $dir 'MachinistLogin.tsx'
$cardPath = Join-Path $dir 'shopFloor\ItemCard.tsx'
$cssPath = Join-Path $dir 'shopFloor\machinistShopFloor.css'
foreach ($p in @($loginPath, $cardPath, $cssPath)) {
  if (-not (Test-Path $p)) { Write-Host "File nahi mili: $p" -ForegroundColor Red; exit 1 }
}
$utf8 = New-Object System.Text.UTF8Encoding($false)
function LF($s) { $s.Replace("`r`n", "`n") }
function Swap($text, $old, $new, $name) {
  $old = LF $old
  $i = $text.IndexOf($old, [StringComparison]::Ordinal)
  if ($i -lt 0) { Write-Host "Code match nahi hua: $name. Koi file change nahi ki." -ForegroundColor Red; exit 1 }
  return $text.Substring(0, $i) + (LF $new) + $text.Substring($i + $old.Length)
}

$loginRaw = [IO.File]::ReadAllText($loginPath)
$cardRaw = [IO.File]::ReadAllText($cardPath)
$cssRaw = [IO.File]::ReadAllText($cssPath)
if ($cssRaw.Contains('/* >>> machinist-guide */')) { Write-Host 'Pehle se applied hai.' -ForegroundColor Yellow; exit 0 }
if (-not $cssRaw.Contains('/* >>> machinist-card-lens */')) { Write-Host 'Pehle change9.ps1 chalayein.' -ForegroundColor Red; exit 1 }
$login = LF $loginRaw
$card = LF $cardRaw

$login = Swap $login '        {isFiltered && (' '        <ol className="guide" aria-label="Login steps">
          <li className={selected ? "is-done" : "is-now"} aria-current={selected ? undefined : "step"}>
            <span className="guide__num">1</span>
            {selected ? `${selected.name} selected` : `Click your ${text.noun} card below`}
          </li>
          <li className={selected ? "is-now" : ""} aria-current={selected ? "step" : undefined}>
            <span className="guide__num">2</span>
            Enter your PIN on the login panel
          </li>
        </ol>

        {isFiltered && (' 'MachinistLogin guide'

$card = Swap $card 'export function formatTime(' '// Asli image na mile to naam se local picture, warna company icon
const LOCAL_IMAGES: [RegExp, string][] = [
  [/hanwha|xd38|xp\s*26|citizen/i, "machines/Hanwha XD38.webp"],
  [/az-?400/i, "machines/AZ-400A EDM Machine (AZ400A).webp"],
  [/ga-?43|ona|ad\s*35/i, "machines/GA-43SAL EDM Machine.webp"],
  [/dnm\s*5700/i, "machines/Doosan DNM5700.webp"],
  [/puma|gt\s*3100/i, "machines/Puma GT 3100M.webp"],
  [/sr\s*20/i, "machines/Star SR20.webp"],
];

function showFallback(img: HTMLImageElement, name: string): boolean {
  const step = Number(img.dataset.fallback ?? 0);
  const local = LOCAL_IMAGES.find(([re]) => re.test(name))?.[1];
  if (step === 0 && local) {
    img.dataset.fallback = "1";
    img.src = encodeURI(`/app/images/${local}`);
  } else if (step < 2) {
    img.dataset.fallback = "2";
    img.src = "/app/images/ampracore-icon.png";
  } else {
    return false;
  }
  return true;
}

export function formatTime(' 'ItemCard helper'

$card = Swap $card '              const img = e.currentTarget;
              if (!img.src.endsWith("/ampracore-icon.png")) img.src = "/app/images/ampracore-icon.png";
              else setImgFailed(true);' '              if (!showFallback(e.currentTarget, item.name)) setImgFailed(true);' 'ItemCard onError'

$card = Swap $card '              e.currentTarget.style.display = "none";' '              if (!showFallback(e.currentTarget, item.name)) e.currentTarget.style.display = "none";' 'ItemCard lens'

$newCss = '/* >>> machinist-guide */
.machinist-shop-floor ol.guide { display: flex; flex-wrap: wrap; gap: .6rem; margin: 0; padding: 0; list-style: none; }
.machinist-shop-floor .guide li { flex: 1 1 14rem; display: flex; align-items: center; gap: .65rem; padding: .7rem .9rem; border-radius: .75rem; border: 1px solid var(--card-line); background: #0e182c; color: var(--muted); font-size: .85rem; font-weight: 600; }
.machinist-shop-floor .guide__num { flex: none; display: grid; place-items: center; width: 1.6rem; height: 1.6rem; border-radius: 50%; background: #1d2d4f; }
.machinist-shop-floor .guide li.is-now { color: #fff; border-color: var(--down); background: rgba(239,68,68,.12); }
.machinist-shop-floor .guide li.is-now .guide__num { background: var(--down); }
.machinist-shop-floor .guide li.is-done { color: #86efac; border-color: rgba(34,197,94,.45); }
.machinist-shop-floor .card::after { content: "Click to select"; display: block; margin-top: .35rem; padding: .45rem; border-radius: .55rem; border: 1px solid #35507f; color: #cfe0ff; font-size: .75rem; font-weight: 700; text-align: center; transition: background .15s, border-color .15s; }
.machinist-shop-floor .card:hover::after, .machinist-shop-floor .card:focus-visible::after { background: var(--down); border-color: var(--down); color: #fff; }
.machinist-shop-floor .card[aria-pressed="true"]::after { content: "Selected - now enter your PIN"; background: var(--down); border-color: var(--down); color: #fff; }
.machinist-shop-floor .grid--list .card::after { grid-column: 2; }
.machinist-shop-floor .placeholder strong::before { content: "\2190"; display: inline-block; margin-right: .5rem; color: var(--brand-red); animation: mp-point 1.6s ease-in-out infinite; }
@keyframes mp-point { 50% { transform: translateX(-6px); } }
@media (max-width: 1023px) { .machinist-shop-floor .placeholder strong::before { content: "\2191"; animation: none; } }
@media (prefers-reduced-motion: reduce) { .machinist-shop-floor .placeholder strong::before { animation: none; } }
/* <<< machinist-guide */'

function Save($p, $text, $raw) {
  if ($raw.Contains("`r`n")) { $text = $text.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($p, $text, $utf8)
  Write-Host "Updated: $p" -ForegroundColor Green
}
Save $loginPath $login $loginRaw
Save $cardPath $card $cardRaw
Save $cssPath ((LF $cssRaw).TrimEnd() + "`n`n" + (LF $newCss) + "`n") $cssRaw
Write-Host 'Ho gaya. Browser refresh karein.' -ForegroundColor Cyan