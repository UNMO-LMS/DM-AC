# change9 - Machine card images load hon (vite config) + card par zoom lens. Sirf frontend.
# Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change9.ps1
# Chalane ke baad frontend dev server band kar ke dobara chalayein.
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
$vitePath = Join-Path $root 'frontend\vite.config.ts'
$dir = Join-Path $root 'frontend\src\pages\machinistPortal\shopFloor'
$cardPath = Join-Path $dir 'ItemCard.tsx'
$cssPath = Join-Path $dir 'machinistShopFloor.css'
foreach ($p in @($vitePath, $cardPath, $cssPath)) {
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

$viteRaw = [IO.File]::ReadAllText($vitePath)
$cardRaw = [IO.File]::ReadAllText($cardPath)
$cssRaw = [IO.File]::ReadAllText($cssPath)
if ($cssRaw.Contains('/* >>> machinist-card-lens */')) { Write-Host 'Pehle se applied hai.' -ForegroundColor Yellow; exit 0 }
$vite = LF $viteRaw
$card = LF $cardRaw

$vite = Swap $vite "import path from 'path'" "import path from 'path'
import fs from 'fs'" 'vite import'

$vite = Swap $vite "      name: 'rewrite-routes'," "      name: 'rewrite-routes',
      // publicDir false hai, is liye build mein images khud copy karni parti hain
      closeBundle() {
        const from = path.resolve(__dirname, 'public/images');
        const to = path.resolve(__dirname, 'dist/images');
        if (fs.existsSync(path.resolve(__dirname, 'dist'))) fs.cpSync(from, to, { recursive: true });
      }," 'vite plugin'

$vite = Swap $vite '        server.middlewares.use((req, _res, next) => {
' '        server.middlewares.use((req, _res, next) => {
          // Machine / process images frontend/public/images mein hain
          if (req.url?.startsWith(''/app/images/'') || req.url?.startsWith(''/images/'')) {
            req.url = ''/app/public'' + req.url.replace(/^\/app/, '''');
            return next();
          }
' 'vite middleware'

$card = Swap $card '      <div className="art">' '      <div
        className="art"
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          e.currentTarget.style.setProperty("--lx", `${e.clientX - box.left}px`);
          e.currentTarget.style.setProperty("--ly", `${e.clientY - box.top}px`);
        }}
      >' 'ItemCard art'

$card = Swap $card '            onError={() => setImgFailed(true)}
          />
        )}
' '            onError={(e) => {
              // Asli image na mile to company icon dikhayein
              const img = e.currentTarget;
              if (!img.src.endsWith("/ampracore-icon.png")) img.src = "/app/images/ampracore-icon.png";
              else setImgFailed(true);
            }}
          />
        )}
        {!imgFailed && (
          <img
            className="art__lens"
            src={item.image}
            alt=""
            aria-hidden="true"
            loading="lazy"
            draggable={false}
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        )}
' 'ItemCard image'

$newCss = '/* >>> machinist-card-lens */
.machinist-shop-floor { --art-h: 150px; }
.machinist-shop-floor .art { position: relative; background: radial-gradient(ellipse at 50% 60%, #243554, #101a2b 75%); }
.machinist-shop-floor .card:hover .art img { transform: none; }
.machinist-shop-floor .art img.art__lens { position: absolute; inset: 0; padding: 4px; opacity: 0; pointer-events: none; background: #16233d; transform: scale(1.9); transform-origin: var(--lx, 50%) var(--ly, 50%); -webkit-mask-image: radial-gradient(circle 42px at var(--lx, 50%) var(--ly, 50%), #000 98%, transparent 100%); mask-image: radial-gradient(circle 42px at var(--lx, 50%) var(--ly, 50%), #000 98%, transparent 100%); transition: opacity .25s; }
@media (hover: hover) { .machinist-shop-floor .art:hover img.art__lens, .machinist-shop-floor .card:hover .art:hover img.art__lens { opacity: 1; transform: scale(1.9); } }
/* <<< machinist-card-lens */'

function Save($p, $text, $raw) {
  if ($raw.Contains("`r`n")) { $text = $text.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($p, $text, $utf8)
  Write-Host "Updated: $p" -ForegroundColor Green
}
Save $vitePath $vite $viteRaw
Save $cardPath $card $cardRaw
Save $cssPath ((LF $cssRaw).TrimEnd() + "`n`n" + (LF $newCss) + "`n") $cssRaw
Write-Host 'Ho gaya. Ab frontend dev server restart karein.' -ForegroundColor Cyan