# change48.ps1 - Quotation: bottom-right "Save Quotation" button ke upar ki bareek line hata do
#
#   Line ki wajah: bottom actions row ki class ma "border-t border-gray-200/80" thi.
#   Ab: wohi class hata di. Button, uski jagah aur spacing (pt-6 / mt-6) bilkul pehle jaisi.
#
# Module wise:
#   MODULE 1  pages/quotations/QuotationForm.tsx : bottom actions row ka border-t hataya
#
# Sirf frontend. Backend / DB (mariadb, mariadb-data) untouched.
# Run (Code2 folder se):  .\change48.ps1   (dobara run karna safe)
# Phir:  npm run build --workspace=frontend   aur browser ma Ctrl+Shift+R
# Backup: .change-backups\change48\<file>  (na chahiye to:  .\change48.ps1 -NoBackup)
# Is script mein sirf ASCII hai.

param([switch]$NoBackup)

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$src  = Join-Path $root 'frontend\src'
if (-not (Test-Path $src)) { throw "Yeh script Code2 folder (jahan 'frontend' hai) se chalao. Abhi: $root" }

$script:t  = ''
$script:ok = $true

function Norm([string]$s) { return $s.Replace("`r`n", "`n").TrimEnd("`n") }

# Exact (literal) replace: Old text file ma bilkul 1 baar milna chahiye
function Apply-Literal {
  param([string]$Name, [string]$Old, [string]$New)
  $o = Norm $Old
  $n = Norm $New
  $i = $script:t.IndexOf($o, [System.StringComparison]::Ordinal)
  if ($i -lt 0) {
    Write-Host "  [FAIL] $Name (nahi mila)"
    $script:ok = $false
    return
  }
  $j = $script:t.IndexOf($o, $i + $o.Length, [System.StringComparison]::Ordinal)
  if ($j -ge 0) {
    Write-Host "  [FAIL] $Name (1 se zyada jagah mila)"
    $script:ok = $false
    return
  }
  $script:t = $script:t.Substring(0, $i) + $n + $script:t.Substring($i + $o.Length)
  Write-Host "  [ok]   $Name"
}

function Patch-File {
  param([string]$Title, [string]$Rel, [string]$Marker, [scriptblock]$Steps)
  Write-Host ""
  Write-Host $Title
  $path = Join-Path $src $Rel
  if (-not (Test-Path $path)) { Write-Host "  [skip] file nahi mili: $Rel"; return }
  $raw  = [System.IO.File]::ReadAllText($path, $utf8)
  $crlf = $raw.Contains("`r`n")
  $script:t = $raw.Replace("`r`n", "`n")
  if ($script:t.Contains($Marker)) { Write-Host "  [skip] already applied"; return }
  $script:ok = $true
  & $Steps
  if (-not $script:ok) { Write-Host "  [ABORT] $Rel ma kuch nahi likha (file pehle se badli hui hai)"; return }
  $out = $script:t
  if ($crlf) { $out = $out.Replace("`n", "`r`n") }
  if (-not $NoBackup) {
    $bakDir = Join-Path $root '.change-backups\change48'
    if (-not (Test-Path $bakDir)) { New-Item -ItemType Directory -Path $bakDir -Force | Out-Null }
    $bak = Join-Path $bakDir ([System.IO.Path]::GetFileName($path))
    if (-not (Test-Path $bak)) { Copy-Item -LiteralPath $path -Destination $bak }
  }
  [System.IO.File]::WriteAllText($path, $out, $utf8)
  Write-Host "  [saved] $Rel"
}


# =====================================================================
# MODULE 1 - QuotationForm.tsx
# =====================================================================

$V1_old = @'
<div className="lg:col-span-2 flex items-center justify-end pt-6 border-t border-gray-200/80 mt-6 relative z-[70] pointer-events-none">
'@

$V1_new = @'
/* change48: Save Quotation ke upar ki bareek line (border-t) hata di */
                  <div className="lg:col-span-2 flex items-center justify-end pt-6 mt-6 relative z-[70] pointer-events-none">
'@

Patch-File 'MODULE 1 - QuotationForm.tsx' 'pages\quotations\QuotationForm.tsx' 'change48:' {
  Apply-Literal "bottom actions row: border-t hataya" $V1_old $V1_new
}

Write-Host ""
Write-Host "change48 done."
Write-Host "Ab: npm run build --workspace=frontend , phir browser ma Ctrl+Shift+R."