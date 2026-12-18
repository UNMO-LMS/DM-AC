<#
 change2.ps1 - Ticket #104: Duplicate file attachment block (Quotation + Sales Order)
 Sirf FRONTEND (backend / mariadb / mariadb-data ko haath nahi lagta)

 Masla: dropDuplicateFiles() same file ko block nahi karta, naam badal kar "file_2.pdf" bana deta hai,
        is liye "already attached" wale checks kabhi chalte hi nahi.
 Fix  : naya blockDuplicateFiles() - duplicate ko upload hone se pehle rok kar toast.error deta hai.

 MODULE 1 (shared helper)       : frontend\src\lib\attachmentGuard.ts
    STEP 1  blockDuplicateFiles() add (dropDuplicateFiles ko haath nahi lagta -> Email/Items/RFQ waise hi)
 MODULE 2 (Item Attachments)    : frontend\src\components\quotations\QuotationItemAttachmentsField.tsx
    STEP 2  import badlo
    STEP 3  addFiles() me blockDuplicateFiles use karo
            (Quotation item, Sales Order item, Create Item card - teeno isi field se upload karte hain)
 MODULE 3 (File Attachments card): frontend\src\components\quotations\QuotationFileAttachmentsCard.tsx
    STEP 4  import add
    STEP 5  upload se pehle duplicate block (Quotation / Sales Order ka right-side File Attachments panel)

 Chalane ka tareeqa (Code2 folder me):  .\change2.ps1
 Idempotent hai. Har file ka backup: <file>.bak_change2
#>
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Replace-Once([string]$text, [string]$old, [string]$new, [string]$name) {
    $c = ([regex]::Matches($text, [regex]::Escape($old))).Count
    if ($c -ne 1) { throw "Anchor '$name' $c baar mila (1 chahiye). Repo version alag hai - mujhe batayen." }
    return $text.Replace($old, $new)
}
function Read-Target([string]$rel) {
    $p = Join-Path $root $rel
    if (-not (Test-Path -LiteralPath $p)) { throw "File nahi mili: $rel (script Code2 folder se chalayen)" }
    return $p
}

# ---------- pehle sab files padh kar anchors check (kuch bhi likhne se pehle) ----------
$relGuard = 'frontend\src\lib\attachmentGuard.ts'
$relField = 'frontend\src\components\quotations\QuotationItemAttachmentsField.tsx'
$relCard  = 'frontend\src\components\quotations\QuotationFileAttachmentsCard.tsx'
$pGuard = Read-Target $relGuard
$pField = Read-Target $relField
$pCard  = Read-Target $relCard

$tGuard = [System.IO.File]::ReadAllText($pGuard, $utf8)
$tField = [System.IO.File]::ReadAllText($pField, $utf8)
$tCard  = [System.IO.File]::ReadAllText($pCard,  $utf8)

if ($tGuard.Contains('blockDuplicateFiles')) {
    Write-Host "SKIP: change2 pehle se apply hai" -ForegroundColor Yellow
    exit 0
}

$nlG = if ($tGuard.Contains("`r`n")) { "`r`n" } else { "`n" }
$nlC = if ($tCard.Contains("`r`n"))  { "`r`n" } else { "`n" }

Write-Host "== MODULE 1: Shared helper (attachmentGuard.ts) ==" -ForegroundColor Cyan
Write-Host "STEP 1: blockDuplicateFiles() add ..." -ForegroundColor Cyan
$helper = @(
'',
'/**',
' * dup-block-104: same file dobara attach na ho.',
' * Duplicate ko upload se pehle hi rok deta hai aur toast dikhata hai.',
' * Batch ke andar ki duplicates bhi block hoti hain.',
' */',
'export function blockDuplicateFiles(',
'  incoming: File[],',
'  existing: Array<{ name?: string | null; path?: string | null }>',
'): File[] {',
'  const seen = [...existing];',
'  const fresh: File[] = [];',
'  for (const file of incoming) {',
'    if (documentAlreadyAttached(seen, file.name)) {',
'      toast.error(`"${file.name}" is already attached. Duplicate files are not allowed.`);',
'      continue;',
'    }',
'    seen.push({ name: file.name });',
'    fresh.push(file);',
'  }',
'  return fresh;',
'}',
''
) -join $nlG
$tGuard = $tGuard.TrimEnd() + $nlG + $helper

Write-Host "== MODULE 2: Item Attachments (Quotation item + Sales Order item) ==" -ForegroundColor Cyan
Write-Host "STEP 2: import badal raha hoon ..." -ForegroundColor Cyan
$tField = Replace-Once $tField `
    'import { dropDuplicateFiles } from "../../lib/attachmentGuard";' `
    'import { blockDuplicateFiles } from "../../lib/attachmentGuard";' `
    'field-import'
Write-Host "STEP 3: addFiles() me duplicate block ..." -ForegroundColor Cyan
$tField = Replace-Once $tField `
    'const fresh = dropDuplicateFiles(Array.from(fileList), files);' `
    'const fresh = blockDuplicateFiles(Array.from(fileList), files); // dup-block-104' `
    'field-addFiles'

Write-Host "== MODULE 3: File Attachments card (Quotation / Sales Order panel) ==" -ForegroundColor Cyan
Write-Host "STEP 4: import add ..." -ForegroundColor Cyan
$tCard = Replace-Once $tCard `
    'import { api } from "../../lib/api";' `
    ('import { api } from "../../lib/api";' + $nlC + 'import { blockDuplicateFiles } from "../../lib/attachmentGuard";') `
    'card-import'
Write-Host "STEP 5: upload se pehle duplicate block ..." -ForegroundColor Cyan
$tCard = Replace-Once $tCard `
    'const list = Array.from(fileList);' `
    'const list = blockDuplicateFiles(Array.from(fileList), files); // dup-block-104' `
    'card-list'

# ---------- sab anchors theek: ab backup + write ----------
foreach ($pair in @(@($pGuard,$tGuard,$relGuard), @($pField,$tField,$relField), @($pCard,$tCard,$relCard))) {
    Copy-Item -LiteralPath $pair[0] -Destination ($pair[0] + '.bak_change2') -Force
    [System.IO.File]::WriteAllText($pair[0], $pair[1], $utf8)
    Write-Host "OK  $($pair[2])" -ForegroundColor Green
}

Write-Host ""
Write-Host "change2 apply ho gaya (Ticket #104)." -ForegroundColor Cyan
Write-Host "Check: Quotation / Sales Order > item select > Item Attachments me wohi file dobara dalein" -ForegroundColor Cyan
Write-Host "-> upload nahi hogi, toast: ""<file>"" is already attached. Duplicate files are not allowed." -ForegroundColor Cyan
Write-Host "Right-side 'File Attachments' panel me bhi yehi rule lagta hai." -ForegroundColor Cyan