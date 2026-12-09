# change3.ps1 - Remove all backup code/files from the Ampracore (DM-AC) project
# Run from the Code2 folder (repo root, the one that has backend and frontend):
#     .\change3.ps1            -> applies changes
#     .\change3.ps1 -WhatIf    -> only shows what would be removed
param([switch]$WhatIf)

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path

if (-not (Test-Path (Join-Path $root "backend")) -or -not (Test-Path (Join-Path $root "frontend"))) {
    throw "Run this from the repo root (Code2) - backend and frontend folders not found in $root"
}

$skip = '\\(node_modules|\.git|dist)(\\|$)'
$utf8 = New-Object System.Text.UTF8Encoding $false
$count = 0

function Remove-It([string]$p) {
    if (Test-Path -LiteralPath $p) {
        if ($WhatIf) { Write-Host "[dry-run] would remove $p" -ForegroundColor Yellow }
        else { Remove-Item -LiteralPath $p -Recurse -Force; Write-Host "removed  $p" -ForegroundColor Green }
        $script:count++
    }
}

Write-Host "== Step 1: backup folders (_backup, .ui-backup, _bak, .backup) ==" -ForegroundColor Cyan
$dirNames = @('_backup', '.ui-backup', '_bak', '.backup')
$dirs = Get-ChildItem -Path $root -Recurse -Force -Directory -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notmatch $skip -and ($dirNames -contains $_.Name) }
foreach ($d in $dirs) { Remove-It $d.FullName }

Write-Host "== Step 2: backup files (*.bak, *.bak-change*, *.backup, *.orig, *.rej, *~) ==" -ForegroundColor Cyan
$files = Get-ChildItem -Path $root -Recurse -Force -File -ErrorAction SilentlyContinue |
    Where-Object {
        $_.FullName -notmatch $skip -and (
            $_.Name -like '*.bak' -or $_.Name -like '*.bak-change*' -or $_.Name -like '*.backup' -or
            $_.Name -like '*.orig' -or $_.Name -like '*.rej' -or $_.Name -like '*~')
    }
foreach ($f in $files) { Remove-It $f.FullName }

Write-Host "== Step 3: frontend\modify.py (one-off script pointing at d:/Digiamplify/backup/...) ==" -ForegroundColor Cyan
Remove-It (Join-Path $root "frontend\modify.py")

Write-Host "== Step 4: backup rules in .gitignore and push-latest.ps1 ==" -ForegroundColor Cyan
$gi = Join-Path $root ".gitignore"
if (Test-Path -LiteralPath $gi) {
    $drop = @('.ui-backup/', '_backup/', '*.bak-change*', '*.backup', '# change scripts ke backups (change22)')
    $old = Get-Content -LiteralPath $gi
    $new = @($old | Where-Object { $drop -notcontains $_.Trim() })
    if ($new.Count -ne $old.Count) {
        if ($WhatIf) { Write-Host "[dry-run] would clean .gitignore" -ForegroundColor Yellow }
        else {
            [System.IO.File]::WriteAllText($gi, (($new -join "`r`n") + "`r`n"), $utf8)
            Write-Host "updated  .gitignore" -ForegroundColor Green
        }
        $count++
    }
}
$pl = Join-Path $root "push-latest.ps1"
if (Test-Path -LiteralPath $pl) {
    $txt = [System.IO.File]::ReadAllText($pl)
    $fixed = $txt.Replace('"_backup/", ', '')
    if ($fixed -ne $txt) {
        if ($WhatIf) { Write-Host "[dry-run] would clean push-latest.ps1" -ForegroundColor Yellow }
        else {
            [System.IO.File]::WriteAllText($pl, $fixed, $utf8)
            Write-Host "updated  push-latest.ps1" -ForegroundColor Green
        }
        $count++
    }
}

Write-Host "== Step 5: mariadb folders (report only - nothing deleted) ==" -ForegroundColor Cyan
$parent = Split-Path $root -Parent
foreach ($name in @('mariadb', 'mariadb-data')) {
    $p = Join-Path $parent $name
    if (Test-Path -LiteralPath $p) {
        $hits = Get-ChildItem -Path $p -Recurse -Force -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -match 'backup|\.bak$|\.dump$|\.sql$|\.sql\.gz$' } | Select-Object -First 30
        if ($hits) {
            Write-Host "Possible dump/backup files in ${p}:" -ForegroundColor Yellow
            $hits | ForEach-Object { Write-Host "   $($_.FullName)" }
        } else { Write-Host "No backup-looking files in $p" }
    }
}

Write-Host ""
if ($WhatIf) { Write-Host "Dry run done. $count item(s) would change." -ForegroundColor Yellow }
else { Write-Host "Done. $count item(s) removed/updated." -ForegroundColor Green }
Write-Host "Kept on purpose: the 'backup tool' feature in tool-breakage code (it is a business feature, not backup code)."