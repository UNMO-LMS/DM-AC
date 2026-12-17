# change13.ps1 - Job Status dropdown: alignment fix, colored Active, hover effect, animated dropdown
# Code2 folder se:  .\change13.ps1        Undo:  .\change13.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$info = Join-Path $root 'frontend\src\components\jobs\info'
$file = Join-Path $info 'JobInfoHeader.tsx'
$css  = Join-Path $info 'jobStatusSelect.css'
$bak  = Join-Path $root '.change-backups\change13-job-status'

if ($Undo) {
  if (-not (Test-Path $bak)) { throw 'Backup nahi mila.' }
  Copy-Item (Join-Path $bak 'JobInfoHeader.tsx') $file -Force
  Remove-Item $css -Force -ErrorAction SilentlyContinue
  Remove-Item $bak -Recurse -Force
  Write-Host 'Undo ho gaya.' -ForegroundColor Yellow; return
}
if (-not (Test-Path $file)) { throw 'JobInfoHeader.tsx nahi mila. Code2 folder se chalao.' }
$raw = [System.IO.File]::ReadAllText($file, $utf8)
if ($raw.Contains('jobStatusSelect.css')) { Write-Host '[skip] change13 pehle se applied hai' -ForegroundColor Cyan; return }
$isCrlf = $raw.Contains("`r`n")
$text = $raw.Replace("`r`n", "`n")

function Swap([string]$old, [string]$new) {
  if (-not $script:text.Contains($old)) { throw "Anchor nahi mila, koi file change nahi hui: $old" }
  $script:text = $script:text.Replace($old, $new.Replace("`r`n", "`n"))
}

Swap 'import { Select, Tag } from "antd";' @'
import { Tag } from "antd";
import { AnimatedSelect } from "../../quotations/design/AnimatedSelect";
import "./jobStatusSelect.css";
'@
Swap 'import { CheckCircle2, Eye, Package } from "lucide-react";' 'import { CheckCircle2, CircleDot, Clock, Eye, Loader, Package, PauseCircle } from "lucide-react";'
Swap 'const STATUS_OPTIONS = ["Active", "Pending", "In Progress", "Completed", "On Hold"].map((s) => ({ value: s, label: s }));' @'
const STATUS_OPTIONS = [
  { value: "Active", tone: "#16a34a", Icon: CircleDot },
  { value: "Pending", tone: "#d97706", Icon: Clock },
  { value: "In Progress", tone: "#2563eb", Icon: Loader },
  { value: "Completed", tone: "#0f766e", Icon: CheckCircle2 },
  { value: "On Hold", tone: "#7c3aed", Icon: PauseCircle },
].map(({ value, tone, Icon }) => ({
  value,
  label: value,
  tone,
  render: (
    <span className="job-status-opt">
      <Icon style={{ color: tone }} aria-hidden />
      {value}
    </span>
  ),
}));
'@
Swap '<Select size="small" className="min-w-[130px] flex-1 job-status-select" value={status} options={STATUS_OPTIONS} onChange={onStatusChange} />' @'
<div className="job-status-dd min-w-[150px] flex-1">
              <AnimatedSelect
                ariaLabel="Job status"
                value={status}
                valueLabel={status}
                options={STATUS_OPTIONS}
                onChange={(v) => onStatusChange(v)}
                itemHeight={32}
                shimmerOnOpenMs={300}
              />
            </div>
'@

$style = @'
.job-status-dd .q-as-trigger {
  height: 36px;
  padding: 0 10px;
  font-size: 13px;
  font-weight: 600;
}
.job-status-dd .q-as-value { display: flex; align-items: center; line-height: 18px; }
.job-status-opt { display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; }
.job-status-opt svg { width: 15px; height: 15px; flex: none; transition: transform 180ms ease; }
.q-as-item:hover .job-status-opt svg { transform: scale(1.18); }
.job-status-opt { transition: transform 180ms ease; }
.q-as-item:hover .job-status-opt { transform: translateX(3px); }
html body .q-as-panel .q-as-item:not(.q-as-item--tone):has(.job-status-opt):hover {
  background: color-mix(in srgb, var(--q-tone) 12%, #ffffff);
  color: color-mix(in srgb, var(--q-tone) 68%, #000000);
}
@media (prefers-reduced-motion: reduce) {
  .job-status-opt, .job-status-opt svg { transition: none; }
}
'@

New-Item -ItemType Directory -Force -Path $bak | Out-Null
Copy-Item $file $bak -Force
if ($isCrlf) { $text = $text.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($css, $style.TrimEnd() + "`n", $utf8)
[System.IO.File]::WriteAllText($file, $text, $utf8)
Write-Host 'change13 applied (2 files). Undo: .\change13.ps1 -Undo' -ForegroundColor Green