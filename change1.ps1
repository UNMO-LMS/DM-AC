<#
  so-change2.ps1  -  Create Sales Order: Associated Jobs card typography (frontend only)

  Kya badalta hai:
    Associated Jobs card (Summary ke neeche) ka text abhi 9px tha, jab ke Create Quotation
    ke Summary table ka scale label 11px / value 14px hai (change29 ke variables).
    Ab Associated Jobs isi scale par chalta hai:
      - Column header (Status / Job / Item / Due ...) : --c29-label, grey band
      - Job no, Item title, Due, Ordered qty          : --c29-value
      - Job sub / Item sub (priority etc.)            : --c29-label
      - "New Job" button                              : thoda bada, readable
      - Empty message ("No associated jobs yet.")     : --c29-value
    Grid columns thode chaude kiye taake bade font se text na kate.

  File:
    frontend\src\components\quotations\design\design.css   (sirf end mein CSS block add hota hai)

  Sirf CSS, koi TSX logic nahi badla. Backend, mariadb, mariadb-data ko haath nahi lagaya.
  Is ke baad sizes tune karne hon to block ke upar wale variables / values badal dena.

  Usage (Code2 folder mein, jahan frontend folder hai):
    .\so-change2.ps1 -DryRun
    .\so-change2.ps1
    .\so-change2.ps1 -Undo
#>
param([switch]$DryRun, [switch]$Undo)

$root    = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$cssPath = Join-Path $root 'frontend\src\components\quotations\design\design.css'
$logRoot = Join-Path (Split-Path $root -Parent) 'Code2-sync-logs'
$tag     = 'so-change2'
$marker  = 'so-change2: Associated Jobs typography'

if (-not (Test-Path -LiteralPath $cssPath)) {
  Write-Host "File nahi mili: $cssPath" -ForegroundColor Red
  Write-Host "Script ko Code2 folder (jahan frontend folder hai) mein rakh kar chalayen." -ForegroundColor Red
  exit 1
}

# ---------- Undo ----------
if ($Undo) {
  $last = Get-ChildItem -LiteralPath $logRoot -Directory -Filter "$tag-*" -ErrorAction SilentlyContinue |
          Sort-Object Name | Select-Object -Last 1
  if (-not $last) { Write-Host "Koi backup nahi mila." -ForegroundColor Red; exit 1 }
  Copy-Item -LiteralPath (Join-Path $last.FullName 'design.css') -Destination $cssPath -Force
  Write-Host "Wapas kar diya: $($last.Name)" -ForegroundColor Green
  exit 0
}

$block = @'
/* ===== so-change2: Associated Jobs typography =====
   Create Quotation Summary table jaisa scale (--c29-label / --c29-value). */
#quotation-form#quotation-form#quotation-form .so-associated-jobs__header {
  min-height: 24px;
  padding-bottom: 8px;
}

#quotation-form#quotation-form#quotation-form .so-associated-jobs__columns,
#quotation-form#quotation-form#quotation-form .so-associated-jobs__row {
  grid-template-columns: 32px 88px minmax(0, 1.35fr) 62px 56px 64px 64px;
  gap: 8px;
}

#quotation-form#quotation-form#quotation-form .so-associated-jobs__columns {
  min-height: 28px;
  padding: 6px 8px;
  background: #f1f5f9;
  border-radius: 5px;
}

#quotation-form#quotation-form#quotation-form .so-associated-jobs__col {
  font-size: var(--c29-label);
  font-weight: 600;
  line-height: 14px;
  letter-spacing: 0;
  color: #64748b;
}

#quotation-form#quotation-form#quotation-form .so-associated-jobs__row {
  min-height: 44px;
  padding: 6px 8px;
}

#quotation-form#quotation-form#quotation-form .so-associated-jobs__job-no,
#quotation-form#quotation-form#quotation-form .so-associated-jobs__item-title,
#quotation-form#quotation-form#quotation-form .so-associated-jobs__due,
#quotation-form#quotation-form#quotation-form .so-associated-jobs__qty {
  font-size: var(--c29-value);
  line-height: 20px;
}

#quotation-form#quotation-form#quotation-form .so-associated-jobs__job-sub,
#quotation-form#quotation-form#quotation-form .so-associated-jobs__item-sub {
  font-size: var(--c29-label);
  line-height: 14px;
}

#quotation-form#quotation-form#quotation-form .so-associated-jobs__new-btn {
  font-size: 12px;
  font-weight: 600;
  min-height: 30px;
  padding: 6px 14px;
  border-radius: 6px;
}

#quotation-form#quotation-form#quotation-form .so-associated-jobs__empty {
  font-size: var(--c29-value);
  line-height: 20px;
}
'@

# ---------- Read (BOM + EOL preserve) ----------
$b    = [System.IO.File]::ReadAllBytes($cssPath)
$bom  = ($b.Length -ge 3 -and $b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF)
$text = [System.IO.File]::ReadAllText($cssPath)
$eol  = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }

if ($text.Contains($marker)) {
  Write-Host "so-change2 pehle se laga hua hai." -ForegroundColor Yellow
  exit 0
}

if (-not $text.Contains('--c29-label')) {
  Write-Host "design.css mein --c29-label variable nahi mila (Create Quotation ki typography change pehle lagni chahiye)." -ForegroundColor Red
  Write-Host "Kuch bhi change nahi hua. Mujhe batao." -ForegroundColor Red
  exit 1
}

if ($DryRun) {
  Write-Host "[DryRun] design.css ke end mein 1 CSS block add hoga (so-change2). Anchor (--c29-label) mil gaya." -ForegroundColor Cyan
  Write-Host "[DryRun] Koi file change nahi hui." -ForegroundColor Cyan
  exit 0
}

# ---------- Backup ----------
$bk = Join-Path $logRoot ("$tag-" + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $bk -Force -ErrorAction Stop | Out-Null
Copy-Item -LiteralPath $cssPath -Destination (Join-Path $bk 'design.css') -ErrorAction Stop

# ---------- Apply ----------
$add = ($block.TrimEnd("`r", "`n")) -replace "`r?`n", $eol
$new = $text.TrimEnd("`r", "`n") + $eol + $eol + $add + $eol
[System.IO.File]::WriteAllText($cssPath, $new, (New-Object System.Text.UTF8Encoding($bom)))

Write-Host "so-change2 lag gaya." -ForegroundColor Green
Write-Host "  Associated Jobs: header / rows / New Job button Create Quotation scale par" -ForegroundColor Green
Write-Host "Backup: $bk" -ForegroundColor DarkGray