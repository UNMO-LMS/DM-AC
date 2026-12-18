<#
 change91.ps1 - Temporary Item: Lead Time required (*) + "Add to Quotation" button disabled jab tak Lead Time na ho
 Sirf FRONTEND (backend ko haath nahi lagaya).
 File: frontend\src\components\quotations\CreateManualItemCard.tsx
   1) Lead Time label par red * (temporary card)
   2) addDisabled me !leadTime.trim() (button disabled)
   3) submit guard: Lead Time khali ho to toast "Lead Time is required."
 Chalane ka tareeqa: project folder (Code2) se  .\change91.ps1
 Dobara chalane par kuch dobara nahi badalta (idempotent).
#>
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
$rel  = 'frontend\src\components\quotations\CreateManualItemCard.tsx'
$p    = Join-Path $root $rel
if (-not (Test-Path -LiteralPath $p)) {
    Write-Host "File nahi mili: $rel  (script Code2 se chalayen)" -ForegroundColor Red
    exit 1
}

$t = [System.IO.File]::ReadAllText($p, $utf8)
if ($t.Contains('change91')) {
    Write-Host "SKIP $rel (pehle se patched)" -ForegroundColor Yellow
    exit 0
}
$nl = if ($t.Contains("`r`n")) { "`r`n" } else { "`n" }

function Replace-Once([string]$text, [string]$old, [string]$new, [string]$name) {
    $c = ([regex]::Matches($text, [regex]::Escape($old))).Count
    if ($c -ne 1) { throw "Anchor '$name' $c baar mila (1 chahiye). Repo version alag hai - mujhe batayen." }
    return $text.Replace($old, $new)
}

# 1) Lead Time label par * (temporary card wala field)
$t = Replace-Once $t `
    'label="Lead Time"' `
    'label={<>Lead Time <span className="text-red-500">*</span></>}' `
    'lead-time-label'

# 2) Button disabled
$t = Replace-Once $t `
    '(!itemNumber.trim() || tempNameExists || checkingTempName || unitPrice <= 0));' `
    '(!itemNumber.trim() || tempNameExists || checkingTempName || unitPrice <= 0 || !leadTime.trim())); // change91' `
    'add-disabled'

# 3) Submit guard (Enter se submit ho to bhi block)
$guardAnchor = 'if ((isManualMode || isTemporaryMode) && unitPrice <= 0) {'
$guard = 'if (isTemporaryMode && !leadTime.trim()) { toast.error("Lead Time is required."); return; }' + $nl + '    '
$t = Replace-Once $t $guardAnchor ($guard + $guardAnchor) 'submit-guard'

[System.IO.File]::WriteAllText($p, $t, $utf8)
Write-Host "OK  $rel" -ForegroundColor Green
Write-Host ""
Write-Host "change91 apply ho gaya. Check: /app/quotations/add > Add Item > Create temporary item:" -ForegroundColor Cyan
Write-Host "Lead Time par * aur Lead Time select hone tak 'Add to Quotation' disabled." -ForegroundColor Cyan