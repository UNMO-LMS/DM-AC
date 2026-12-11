# change6.ps1 - Customer dropdown: click karte hi customers ki list dikhe (type kiye baghair)
# Sirf FRONTEND. Run (Code2 root se):  .\change6.ps1
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)

$file = Join-Path $PSScriptRoot "frontend\src\components\quotations\design\CustomerSearchField.tsx"
if (-not (Test-Path $file)) { Write-Host "File nahi mili: $file (script Code2 root mein rakho)" -ForegroundColor Red; exit 1 }

$raw  = [System.IO.File]::ReadAllText($file)
$crlf = $raw.Contains("`r`n")
$text = $raw.Replace("`r`n", "`n")

if ($text.Contains('api.get("/api/customers")')) { Write-Host "skip: pehle se applied" -ForegroundColor DarkGray; exit 0 }

$oldLoad = @'
  const res = await api.get("/api/customers/search?q=&recent=1");
  return Array.isArray(res.data) ? res.data : [];
'@.Replace("`r`n", "`n")
$newLoad = @'
  // search endpoint khali query par [] deta hai, is liye poori list yahan se
  const res = await api.get("/api/customers");
  const all: QuotationCustomerLite[] = Array.isArray(res.data) ? res.data : (res.data?.customers ?? []);
  return all.filter((c) => c.status?.toLowerCase() !== "inactive");
'@.Replace("`r`n", "`n")
$oldState = 'const [loading, setLoading] = useState(false);'
$newState = 'const [loading, setLoading] = useState(true);'

if (-not ($text.Contains($oldLoad) -and $text.Contains($oldState))) {
    Write-Host "FAIL: expected code nahi mila. File change nahi hui." -ForegroundColor Red; exit 1
}
$text = $text.Replace($oldLoad, $newLoad).Replace($oldState, $newState)

$backup = Join-Path $PSScriptRoot (".backup\change6-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
New-Item -ItemType Directory -Force $backup | Out-Null
Copy-Item $file $backup
if ($crlf) { $text = $text.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($file, $text, $utf8)
Write-Host "Done: click par customers list aayegi. Backup: $backup" -ForegroundColor Green