# change3.ps1  -  Status dropdown: font/align theek, theme hover, color sirf Won + Partially Won par
# Sirf FRONTEND badalta hai. Backend ko touch nahi karta.
# Run: Code2 root folder mein  ->  .\change3.ps1
Set-Location $PSScriptRoot

$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir  = Join-Path $PSScriptRoot "frontend\src\components\quotations\design"
$sel  = Join-Path $dir "QuotationAntSelect.tsx"
$anim = Join-Path $dir "AnimatedSelect.tsx"
$css  = Join-Path $dir "animated-select.css"

foreach ($f in @($sel, $anim, $css)) {
    if (-not (Test-Path $f)) { Write-Host "File nahi mili: $f (script Code2 root mein chalao)" -ForegroundColor Red; exit 1 }
}

# ---- STEP 1: status mein sirf Won / Partially Won ko tone (color) do ----
Write-Host "STEP 1: color sirf Won + Partially Won (QuotationAntSelect.tsx)..." -ForegroundColor Cyan
$t = [System.IO.File]::ReadAllText($sel)

if ($t.Contains("COLORED_STATUS")) {
    Write-Host "  pehle se done" -ForegroundColor DarkGray
} else {
    $pat = '(?s)    tone:\s*statusField \|\| PRIORITY_COLOR\[o\.value\]\s*\? \(STATUS_TONE\[o\.value\.toLowerCase\(\)\] \?\? DEFAULT_STATUS_TONE\)\s*: undefined,'
    if ($t -notmatch $pat) { Write-Host "  FAIL: tone block nahi mila" -ForegroundColor Red; exit 1 }

    $rep = @'
    tone: statusField
      ? COLORED_STATUS.has(o.value.toLowerCase())
        ? STATUS_TONE[o.value.toLowerCase()]
        : undefined
      : PRIORITY_COLOR[o.value]
        ? (STATUS_TONE[o.value.toLowerCase()] ?? DEFAULT_STATUS_TONE)
        : undefined,
    toneAlways: statusField,
'@
    $n = [regex]::Replace($t, $pat, { param($m) $rep.TrimEnd() })
    $n = $n.Replace('const CURRENCY_SYMBOL', "/** Status dropdown: sirf yeh do rang mein (baqi simple). */`nconst COLORED_STATUS = new Set([`"won`", `"partially won`"]);`n`nconst CURRENCY_SYMBOL")
    [System.IO.File]::WriteAllText($sel, $n, $utf8)
    Write-Host "  OK" -ForegroundColor Green
}

# ---- STEP 2: AnimatedSelect: toneAlways option (list mein hamesha color) ----
Write-Host "STEP 2: AnimatedSelect.tsx (toneAlways)..." -ForegroundColor Cyan
$a = [System.IO.File]::ReadAllText($anim)

if ($a.Contains("toneAlways")) {
    Write-Host "  pehle se done" -ForegroundColor DarkGray
} else {
    $oldCls = 'isSel && opt.tone && "q-as-item--tone"'
    if (-not $a.Contains($oldCls)) { Write-Host "  FAIL: item className line nahi mili (pehle change2.ps1 chalao)" -ForegroundColor Red; exit 1 }
    $a = $a.Replace($oldCls, '(isSel || opt.toneAlways) && opt.tone && "q-as-item--tone"')
    $a = [regex]::Replace($a, '(?m)^(\s*)tone\?: string;', { param($m) $m.Value + "`n" + $m.Groups[1].Value + "toneAlways?: boolean;" })
    [System.IO.File]::WriteAllText($anim, $a, $utf8)
    Write-Host "  OK" -ForegroundColor Green
}

# ---- STEP 3: CSS - font size/alignment + theme hover ----
Write-Host "STEP 3: dropdown font + hover (animated-select.css)..." -ForegroundColor Cyan
$c = [System.IO.File]::ReadAllText($css)
$marker = "change3-dropdown-font-hover"

if ($c.Contains($marker)) {
    Write-Host "  pehle se done" -ForegroundColor DarkGray
} else {
    $block = @'

/* ===== change3-dropdown-font-hover: option text trigger jitna (13px), left align, theme hover ===== */
html body .q-as-panel .q-as-item {
  padding: 0 10px;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.2;
}

html body .q-as-panel .q-as-item.q-as-item--selected,
html body .q-as-panel .q-as-item.q-as-item--tone,
html body .q-as-panel .q-as-item.q-as-item--tone.q-as-item--selected {
  font-size: 13px;
  font-weight: 600;
}

/* theme hover (primary #A00000) - tone wali rows apna tone-hover rakhti hain */
html body .q-as-panel .q-as-item:not(.q-as-item--tone):hover {
  background: #fdf0f0;
  color: #a00000;
}

html body .q-as-panel .q-as-item:not(.q-as-item--tone).q-as-item--selected,
html body .q-as-panel .q-as-item:not(.q-as-item--tone).q-as-item--selected:hover {
  background: #fdf0f0;
  color: #a00000;
  box-shadow: inset 0 0 0 1px rgba(160, 0, 0, 0.3);
}
'@
    if ($c.Contains("`r`n")) { $block = $block -replace "`r?`n", "`r`n" }
    if (-not $c.EndsWith("`n")) { $c += [Environment]::NewLine }
    [System.IO.File]::WriteAllText($css, $c + $block, $utf8)
    Write-Host "  OK" -ForegroundColor Green
}

Write-Host ""
Write-Host "Done. Page reload karo (Ctrl+Shift+R)." -ForegroundColor Green