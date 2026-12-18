<#
 change89.ps1 - Jobs > Operations tab 500 error fix ("Cannot read properties of null (reading 'id')")
 Wajah: stock job ke operation ka item null hota hai, backend opJob.item.id seedha padhta tha.
 Sirf ek line: backend\src\controllers\jobController.ts  (aap ki ijazat se)
 Chalane ka tareeqa: project folder (Code2) se  .\change89.ps1
 Phir backend restart karein (npm run dev dobara). Dobara chalane par kuch nahi badalta.
#>
$ErrorActionPreference = 'Stop'
$file = Join-Path (Get-Location).Path 'backend\src\controllers\jobController.ts'
if (-not (Test-Path -LiteralPath $file)) {
    Write-Host "File nahi mili: $file" -ForegroundColor Red
    Write-Host "Script project folder (jahan backend folder hai) se chalayein." -ForegroundColor Red
    exit 1
}
$raw  = [System.IO.File]::ReadAllText($file)
$crlf = $raw.Contains("`r`n")
$t    = $raw.Replace("`r`n", "`n")

if ($t.Contains('change89')) { Write-Host "change89 pehle se laga hua hai. Kuch nahi badla." -ForegroundColor Yellow; exit 0 }

$old = 'item: { id: opJob.item.id },'
$cnt = ([regex]::Matches($t, [regex]::Escape($old))).Count
if ($cnt -ne 1) {
    Write-Host "Target line $cnt dafa mili (1 honi chahiye). File alag hai, kuch nahi badla." -ForegroundColor Red
    exit 1
}
$new = 'item: { id: opJob.item?.id ?? -1 }, // change89: stock job ka item null ho sakta hai'
$t = $t.Replace($old, $new)

if ($crlf) { $t = $t.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($file, $t, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "change89 laga diya: jobController.ts (null item safe)." -ForegroundColor Green
Write-Host "Ab backend restart karein, phir browser Ctrl+F5 aur Jobs > Operations kholein." -ForegroundColor Green