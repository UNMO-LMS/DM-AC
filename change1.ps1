# change7 - Machinist Portal: asli running animation (haath, paon, ghutne) - frontend only
# change5.ps1 ke baad. Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change7.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
$dir = Join-Path $root 'frontend/src/pages/machinistPortal/shopFloor'
$iconPath = Join-Path $dir 'StatusIcon.tsx'
$cssPath = Join-Path $dir 'machinistShopFloor.css'
if (-not (Test-Path $iconPath)) { throw "Pehle change1.ps1 aur change2.ps1 chalayen (Code2 folder se)." }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$icon = [IO.File]::ReadAllText($iconPath).Replace("`r`n", "`n")
$css = [IO.File]::ReadAllText($cssPath).Replace("`r`n", "`n")

# ---------- Module 1: RunnerIcon.tsx (new) ----------
$runner = @'
// Side view runner: har joint alag ghoomta hai (animation machinistShopFloor.css mein)
function Leg({ far = false }: { far?: boolean }) {
  return (
    <g className={`mp-runner__thigh${far ? " mp-runner__far" : ""}`}>
      <path d="M11 13.5V17.8" />
      <g className="mp-runner__shin">
        <path d="M11 17.8V22" />
      </g>
    </g>
  );
}

function Arm({ far = false }: { far?: boolean }) {
  return (
    <g className={`mp-runner__arm${far ? " mp-runner__far" : ""}`}>
      <path d="M13 8.4V12" />
      <path d="M13 12l3-1.2" />
    </g>
  );
}

export function RunnerIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      className="mp-runner"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="#22C55E"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <g className="mp-runner__body">
        <Arm far />
        <Leg far />
        <circle cx="15.2" cy="3.8" r="2.3" fill="#22C55E" stroke="none" />
        <path d="M13.4 7.8L11 13.5" />
        <Leg />
        <Arm />
      </g>
    </svg>
  );
}
'@

# ---------- Module 2: StatusIcon.tsx ----------
if (-not $icon.Contains('RunnerIcon')) {
    $anchor = '  const src = status === "waiting"'
    if (-not $icon.Contains($anchor)) { throw "Anchor nahi mila, koi file change nahi hui: $anchor" }
    $icon = 'import { RunnerIcon } from "./RunnerIcon";' + "`n" + $icon.Replace($anchor, '  if (status === "running") return <RunnerIcon size={size} />;' + "`n" + $anchor)
}

# ---------- Module 3: CSS run cycle (ek cycle = .7s) ----------
$block = @'
/* >>> machinist-runner */
.mp-runner { flex: none; overflow: visible; }
.mp-runner__body { animation: mp-runner-bounce .35s ease-in-out infinite alternate; }
.mp-runner__thigh { transform-box: view-box; transform-origin: 11px 13.5px; animation: mp-runner-thigh .7s linear infinite; }
.mp-runner__shin { transform-box: view-box; transform-origin: 11px 17.8px; animation: mp-runner-shin .7s linear infinite; }
.mp-runner__arm { transform-box: view-box; transform-origin: 13px 8.4px; animation: mp-runner-arm .7s ease-in-out infinite; }
.mp-runner__far { opacity: .55; }
.mp-runner__thigh.mp-runner__far, .mp-runner__thigh.mp-runner__far .mp-runner__shin { animation-delay: -.35s; }
.mp-runner__arm:not(.mp-runner__far) { animation-delay: -.35s; }
@keyframes mp-runner-thigh { 0%, 100% { transform: rotate(-48deg); } 25% { transform: rotate(-5deg); } 50% { transform: rotate(38deg); } 75% { transform: rotate(-20deg); } }
@keyframes mp-runner-shin { 0%, 100% { transform: rotate(25deg); } 25% { transform: rotate(18deg); } 50% { transform: rotate(45deg); } 75% { transform: rotate(105deg); } }
@keyframes mp-runner-arm { 0%, 100% { transform: rotate(-45deg); } 50% { transform: rotate(55deg); } }
@keyframes mp-runner-bounce { from { transform: translateY(.6px); } to { transform: translateY(-1px); } }
@media (prefers-reduced-motion: reduce) { .mp-runner * { animation: none !important; } }
/* <<< machinist-runner */
'@

[IO.File]::WriteAllText((Join-Path $dir 'RunnerIcon.tsx'), $runner.Replace("`r`n", "`n") + "`n", $utf8)
[IO.File]::WriteAllText($iconPath, $icon, $utf8)
if (-not $css.Contains('>>> machinist-runner')) { [IO.File]::WriteAllText($cssPath, $css.TrimEnd() + "`n`n" + $block.Replace("`r`n", "`n") + "`n", $utf8) }

Write-Host "change7 applied: running animation ab asli daur jaisi hai." -ForegroundColor Green