# change4.ps1  -  Dropdown: list text trigger jitna chhota, Priority se color remove
# Sirf FRONTEND badalta hai. Backend ko touch nahi karta.
# Run: Code2 root folder mein  ->  .\change1.ps1
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir  = Join-Path $PSScriptRoot "frontend\src\components\quotations\design"
$sel  = Join-Path $dir "QuotationAntSelect.tsx"
$css  = Join-Path $dir "animated-select.css"

foreach ($f in @($sel, $css)) {
    if (-not (Test-Path $f)) { Write-Host "File nahi mili: $f (script Code2 root mein chalao)" -ForegroundColor Red; exit 1 }
}

$t = [System.IO.File]::ReadAllText($sel)
$c = [System.IO.File]::ReadAllText($css)

# ---- STEP 1: Priority ka color remove (Status Won / Partially Won waisa hi) ----
$newSel = $t
if ($t.Contains("PRIORITY_COLOR")) {
    $tonePat = '(?s)      : PRIORITY_COLOR\[o\.value\]\r?\n.*?: undefined,(?=\r?\n    toneAlways)'
    if ($t -notmatch $tonePat) { Write-Host "FAIL: tone block nahi mila. Koi file change nahi hui." -ForegroundColor Red; exit 1 }
    $newSel = [regex]::Replace($newSel, $tonePat, '      : undefined,')
    $newSel = [regex]::Replace($newSel, '(?s)const PRIORITY_COLOR: Record<string, string> = \{.*?\};\r?\n\r?\n', '')
    $newSel = $newSel.Replace('if (status || PRIORITY_COLOR[value]) return label;', 'if (status) return label;')
    $newSel = $newSel.Replace('import { DEFAULT_STATUS_TONE, STATUS_TONE }', 'import { STATUS_TONE }')
    if ($newSel.Contains("PRIORITY_COLOR") -or $newSel.Contains("DEFAULT_STATUS_TONE")) {
        Write-Host "FAIL: QuotationAntSelect.tsx expected jaisi nahi. Koi file change nahi hui." -ForegroundColor Red; exit 1
    }
}

# ---- STEP 2: list text size = trigger size (form zoom 0.82, list zoom se bahar hai) ----
$marker = "change4-dropdown-text-size"
$newCss = $c
if (-not $c.Contains($marker)) {
    $block = @'


/* ===== change4-dropdown-text-size: list #quotation-form (zoom 0.82) se bahar render hoti hai, is liye 13px * 0.82 ===== */
html body .q-as-panel .q-as-item,
html body .q-as-panel .q-as-item.q-as-item--selected,
html body .q-as-panel .q-as-item.q-as-item--tone,
html body .q-as-panel .q-as-item.q-as-item--tone.q-as-item--selected {
  font-size: calc(13px * 0.82);
  font-weight: 500;
}
'@
    $newCss = $c.TrimEnd() + $block + "`n"
}

# ---- STEP 3: backup + save ----
if (($newSel -ceq $t) -and ($newCss -ceq $c)) { Write-Host "Pehle se done, kuch nahi badla." -ForegroundColor DarkGray; exit 0 }

$backup = Join-Path $PSScriptRoot (".backup\change4-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
New-Item -ItemType Directory -Force -Path $backup | Out-Null
Copy-Item $sel, $css -Destination $backup
Write-Host "Backup: $backup" -ForegroundColor DarkGray

[System.IO.File]::WriteAllText($sel, $newSel, $utf8)
Write-Host "OK: QuotationAntSelect.tsx (Priority color removed)" -ForegroundColor Green
[System.IO.File]::WriteAllText($css, $newCss, $utf8)
Write-Host "OK: animated-select.css (chhota text)" -ForegroundColor Green
Write-Host "Done. Page reload karo (Ctrl+Shift+R)." -ForegroundColor Green