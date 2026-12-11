# change2.ps1  -  Status / Priority dropdown: icons (animated) hatao, list simple (koi color nahi), color sirf selected par
# Sirf FRONTEND badalta hai. Backend ko touch nahi karta.
# Run: Code2 root folder mein  ->  .\change2.ps1
Set-Location $PSScriptRoot

$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir  = Join-Path $PSScriptRoot "frontend\src\components\quotations\design"
$sel  = Join-Path $dir "QuotationAntSelect.tsx"
$anim = Join-Path $dir "AnimatedSelect.tsx"

foreach ($f in @($sel, $anim)) {
    if (-not (Test-Path $f)) { Write-Host "File nahi mili: $f (script Code2 root mein chalao)" -ForegroundColor Red; exit 1 }
}

# ---- STEP 1: option rows se icons hatao (Status + Priority) ----
Write-Host "STEP 1: Status/Priority options se icons hata raha hoon..." -ForegroundColor Cyan
$t = [System.IO.File]::ReadAllText($sel)

if ($t -match 'StatusIcon status=') {
    $n = $t -replace '(?s)  if \(status\) \{.*?\r?\n  \}\r?\n  if \(PRIORITY_COLOR\[value\]\) \{.*?\r?\n  \}\r?\n', "  if (status || PRIORITY_COLOR[value]) return label;`n"
    $n = $n -replace 'import \{ DEFAULT_STATUS_TONE, STATUS_TONE, StatusIcon \} from "\./StatusIcon";', 'import { DEFAULT_STATUS_TONE, STATUS_TONE } from "./StatusIcon";'
    if ($n -match 'StatusIcon status=') {
        Write-Host "  FAIL: pattern match nahi hua (QuotationAntSelect.tsx)" -ForegroundColor Red; exit 1
    }
    [System.IO.File]::WriteAllText($sel, $n, $utf8)
    Write-Host "  OK: QuotationAntSelect.tsx" -ForegroundColor Green
} else {
    Write-Host "  pehle se done: QuotationAntSelect.tsx" -ForegroundColor DarkGray
}

# ---- STEP 2: list ke rows par color nahi; sirf selected row (aur trigger) par color ----
Write-Host "STEP 2: dropdown list simple, color sirf selected par..." -ForegroundColor Cyan
$a = [System.IO.File]::ReadAllText($anim)
$old = 'opt.tone && "q-as-item--tone"'
$new = 'isSel && opt.tone && "q-as-item--tone"'

if ($a.Contains($new)) {
    Write-Host "  pehle se done: AnimatedSelect.tsx" -ForegroundColor DarkGray
} elseif ($a.Contains($old)) {
    [System.IO.File]::WriteAllText($anim, $a.Replace($old, $new), $utf8)
    Write-Host "  OK: AnimatedSelect.tsx" -ForegroundColor Green
} else {
    Write-Host "  FAIL: AnimatedSelect.tsx mein expected line nahi mili" -ForegroundColor Red; exit 1
}

Write-Host ""
Write-Host "Done. Page reload karo (Ctrl+Shift+R)." -ForegroundColor Green