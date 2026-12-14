# change3.ps1 - Create Sales Order: customer select hone ke baad arrow ki jagah X (sirf frontend)
# Run (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change3.ps1

$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$file = Join-Path $root 'frontend\src\pages\salesOrders\SalesOrderForm.tsx'
if (-not (Test-Path -LiteralPath $file)) {
  Write-Host "File nahi mili: $file" -ForegroundColor Red
  exit 1
}

$utf8 = New-Object Text.UTF8Encoding($false)
$t = [IO.File]::ReadAllText($file, $utf8)
if ($t.Contains('clearCustomerForNewSo')) {
  Write-Host "change3 pehle se apply hai." -ForegroundColor Yellow
  exit 0
}
$nl = if ($t.Contains("`r`n")) { "`r`n" } else { "`n" }

function Edit-Once([string]$pattern, [scriptblock]$make, [string]$name) {
  $rx = [regex]$pattern
  if ($rx.Matches($script:t).Count -ne 1) {
    Write-Host "$name : anchor nahi mila. File change nahi hui." -ForegroundColor Red
    exit 1
  }
  $m = $rx.Match($script:t)
  $new = & $make $m
  $script:t = $script:t.Substring(0, $m.Index) + $new + $script:t.Substring($m.Index + $m.Length)
  Write-Host "$name : done" -ForegroundColor Green
}

# 1) clear function
Edit-Once '(?m)^  const selectCustomer = async \(c: QuotationCustomerLite\) => \{' {
  param($m)
  (@(
    '  const customerPickRef = useRef(0);',
    '',
    '  const clearCustomerForNewSo = () => {',
    '    customerPickRef.current += 1;',
    '    setCustomer(null);',
    '    setCustomerName("");',
    '    setCustomerPhone("");',
    '    setCustomerEmail("");',
    '    setBillingAddress("");',
    '    setPaymentTerms("");',
    '    setCurrencyCode("GBP");',
    '    setCustomerTier("Bronze");',
    '    setPocList([]);',
    '    setSelectedPoc("");',
    '    markDirty();',
    '  };',
    '',
    ''
  ) -join $nl) + $m.Value
} 'Step 1 (clear function)'

# 2) X dabane ke baad purani customer request fields dobara na bhare
Edit-Once '(?m)^    setCustomer\(c\);\r?\n    setCustomerName\(c\.customerName\);\r?\n    setErrors\(\(e\) => \(\{ \.\.\.e, customer: "" \}\)\);' {
  param($m)
  '    const pick = ++customerPickRef.current;' + $nl + $m.Value
} 'Step 2 (request guard)'

Edit-Once '(?m)^      const full = await salesOrderService\.getCustomer\(c\.id\);' {
  param($m)
  $m.Value + $nl + '      if (pick !== customerPickRef.current) return;'
} 'Step 3 (response check)'

Edit-Once '(?m)^    \} catch \{(\r?\n      setCustomerPhone\(c\.phoneNo \|\| ""\);)' {
  param($m)
  '    } catch {' + $nl + '      if (pick !== customerPickRef.current) return;' + $m.Groups[1].Value
} 'Step 4 (error check)'

# 3) X button ko Details card se jorna
Edit-Once '(?m)^([ \t]*)onCustomerSelect=\{\(c\) => void selectCustomer\(c\)\}' {
  param($m)
  $m.Value + $nl + $m.Groups[1].Value + 'onCustomerClear={isEdit ? undefined : clearCustomerForNewSo}'
} 'Step 5 (X button)'

Copy-Item -LiteralPath $file -Destination ($file + '.bak-change3') -Force
[IO.File]::WriteAllText($file, $t, $utf8)
Write-Host "change3 complete. Browser mein Ctrl+F5 karein." -ForegroundColor Cyan