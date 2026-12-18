<#
 change87.ps1  -  Catalogue item dropdown: colored gallery placeholder ki jagah simple grey box icon
 Sirf frontend: frontend\src\components\quotations\CatalogSearchResultRow.tsx
 (Quotation, Sales Order aur PO ke item search dropdown, sab isi component se aate hain)
 Chalane ka tareeqa: project folder (Code2) se  .\change87.ps1
 Backup nahi banata. Dobara chalane par kuch nahi badalta.
#>
$ErrorActionPreference = 'Stop'
$file = Join-Path (Get-Location).Path 'frontend\src\components\quotations\CatalogSearchResultRow.tsx'
if (-not (Test-Path -LiteralPath $file)) {
    Write-Host "File nahi mili: $file" -ForegroundColor Red
    Write-Host "Script project folder (jahan frontend folder hai) se chalayein." -ForegroundColor Red
    exit 1
}

$raw  = [System.IO.File]::ReadAllText($file)
$crlf = $raw.Contains("`r`n")
$t    = $raw.Replace("`r`n", "`n")

if ($t.Contains('change87')) { Write-Host "change87 pehle se laga hua hai. Kuch nahi badla." -ForegroundColor Yellow; exit 0 }

$pattern = '(?s)const PLACEHOLDER_IMG =\s*"data:image/svg\+xml;utf8,"\s*\+\s*encodeURIComponent\(.*?\n  \);'
$m = [regex]::Matches($t, $pattern)
if ($m.Count -ne 1) {
    Write-Host "PLACEHOLDER_IMG ka block $($m.Count) dafa mila (1 hona chahiye). File aap ke code se alag hai, kuch nahi badla." -ForegroundColor Red
    exit 1
}

$new = @'
// change87: simple grey box icon (colored gallery placeholder hata diya)
const PLACEHOLDER_IMG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
      '<rect width="64" height="64" rx="12" fill="#f3f4f6"/>' +
      '<g fill="none" stroke="#9aa0a6" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">' +
      '<path d="M32 14 49 23.5v17L32 50 15 40.5v-17Z"/><path d="M15 23.5 32 33l17-9.5M32 33v17"/></g></svg>'
  );
'@
$new = $new.Replace("`r`n", "`n").TrimEnd("`n")

$mm = $m[0]
$t = $t.Substring(0, $mm.Index) + $new + $t.Substring($mm.Index + $mm.Length)

if ($crlf) { $t = $t.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($file, $t, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Done: CatalogSearchResultRow.tsx update ho gayi." -ForegroundColor Green
Write-Host "Ab frontend reload karke Add Item dropdown dekhein." -ForegroundColor Cyan