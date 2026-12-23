# change12 - Har routing card par bohat slow border animation (har card ki alag). Sirf frontend. Pehle change11 zaroori hai.
# Usage (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change12.ps1
param([switch]$NoBuild)
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
$rel = 'frontend\src\components\items\detail\ItemDetailRoutingTab.tsx'
$path = Join-Path $root $rel
if (-not (Test-Path $path)) { throw "$rel nahi mili. Script Code2 folder se chalayein." }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$raw = [IO.File]::ReadAllText($path, $utf8)
if ($raw.Contains('SlowBorderBeam')) { Write-Host 'change12 pehle se apply hai.' -ForegroundColor Yellow; return }
if (-not $raw.Contains('ImageUploadField')) { throw 'Pehle change11.ps1 chalayein.' }
$crlf = $raw.Contains("`r`n")
$script:text = $raw.Replace("`r`n", "`n")

function Swap([string]$old, [string]$new) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  if (-not $script:text.Contains($old)) { throw "Code match nahi hua: $($old.Trim().Split("`n")[0]). Kuch change nahi hua." }
  $script:text = $script:text.Replace($old, $new)
}



Swap @'
import { ImageUploadField } from "../../ui/image-uploader";
'@ @'
import { ImageUploadField } from "../../ui/image-uploader";
import { SlowBorderBeam } from "../../ui/slow-border-beam";
'@

Swap @'
                  {(dragControls) => (
                  <>
'@ @'
                  {(dragControls) => (
                  <>
                  <SlowBorderBeam seed={Number(op.id) || idx} />
'@

$component = @'
/** Card ke border par ghoomti halki roshni. Har seed ki speed, direction, lambai aur red shade alag. */
const SHADES = ["#A00000", "#BF0B1B", "#E11D48", "#7F1D1D", "#EF4444"];

const CSS = `
@property --beam-angle { syntax: "<angle>"; initial-value: 0deg; inherits: false; }
@keyframes slow-beam { to { --beam-angle: 360deg; } }
.slow-beam {
  padding: 2px;
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  mask-composite: exclude;
}
@media (prefers-reduced-motion: reduce) { .slow-beam { animation: none !important; } }
`;

export function SlowBorderBeam({ seed }: { seed: number }) {
  const n = Math.abs(seed);
  const color = SHADES[n % SHADES.length];
  const duration = 18 + (n % 7) * 3;
  const arc = 70 + (n % 4) * 20;

  return (
    <>
      <style href="slow-border-beam" precedence="default">{CSS}</style>
      <span
        aria-hidden
        className="slow-beam pointer-events-none absolute -inset-px rounded-[inherit]"
        style={{
          background: `conic-gradient(from var(--beam-angle), transparent 0deg, ${color} ${arc / 2}deg, transparent ${arc}deg, transparent 360deg)`,
          animation: `slow-beam ${duration}s linear infinite ${n % 2 ? "reverse" : "normal"}`,
          animationDelay: `-${(n * 5.3) % duration}s`,
        }}
      />
    </>
  );
}
'@

# ---- Save (backup ke sath) ----
Copy-Item $path "$path.bak-change12" -Force
if ($crlf) { $script:text = $script:text.Replace("`n", "`r`n") }
[IO.File]::WriteAllText($path, $script:text, $utf8)
[IO.File]::WriteAllText((Join-Path $root 'frontend\src\components\ui\slow-border-beam.tsx'), $component, $utf8)
Write-Host "Updated: $rel + components\ui\slow-border-beam.tsx" -ForegroundColor Green

if (-not $NoBuild) {
  Push-Location (Join-Path $root 'frontend'); npx vite build; $code = $LASTEXITCODE; Pop-Location
  if ($code -ne 0) { throw 'Build fail hui, upar ka error bhejein.' }
}
Write-Host 'Done. Browser mein Ctrl+F5 karein.' -ForegroundColor Green