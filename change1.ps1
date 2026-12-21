# change10.ps1 - Table headings poori dikhein, reference jaisi column widths, header search icon fix. Sirf frontend CSS.
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change10.ps1
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$path = Join-Path (Get-Location).Path 'frontend\src\index.css'
if (-not (Test-Path -LiteralPath $path)) { throw "index.css nahi mili. Code2 folder se chalayein." }
$css = [IO.File]::ReadAllText($path, $utf8)
if ($css.Contains('items-head-cols:begin')) { Write-Host 'Pehle se patched hai.' -ForegroundColor Yellow; return }

# Module 1: change8 ke header search rules hatana (icon bahar ja raha tha)
$css = [regex]::Replace($css, '(?m)^(div:has\(> )?input\[placeholder\^="Search SO"\].*\r?\n', '')

# Module 2: column widths aur headings
$add = @'

/* items-head-cols:begin */
.items-fp .fp-list th:nth-child(1) { width: 30% !important; }
.items-fp .fp-list th:nth-child(2) { width: 8% !important; }
.items-fp .fp-list th:nth-child(3) { width: 13% !important; }
.items-fp .fp-list th:nth-child(4) { width: 11% !important; }
.items-fp .fp-list th:nth-child(5) { width: 16% !important; }
.items-fp .fp-list th:nth-child(6) { width: 14% !important; }
.items-fp .fp-list th:nth-child(7) { width: 8% !important; }
.items-fp .fp-list th { white-space: nowrap; overflow: visible; text-overflow: clip; font-size: 13px !important; text-align: left !important; }
.items-fp .fp-list th > * { justify-content: flex-start; }
.items-fp .fp-list table { min-width: 820px !important; }
/* items-head-cols:end */
'@
if ($css.Contains("`r`n")) { $add = $add.Replace("`r`n","`n").Replace("`n","`r`n") }
[IO.File]::WriteAllText($path, $css + $add + [Environment]::NewLine, $utf8)
Write-Host 'change10 apply ho gaya.' -ForegroundColor Green