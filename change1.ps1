# change1.ps1  -  Frontend fix: white screen on /app (QuotationInternalNoteCard)
# Error: "internalNoteLimits.ts does not provide an export named 'restrictInternalNoteInput'"
# Sirf frontend\src\lib\internalNoteLimits.ts ko patch karta hai. Backend ko touch nahi karta.
# Run: Code2 root folder mein  ->  .\change1.ps1
Set-Location $PSScriptRoot

$file = Join-Path $PSScriptRoot "frontend\src\lib\internalNoteLimits.ts"
if (-not (Test-Path $file)) { Write-Host "File nahi mili: $file (script Code2 root mein chalao)" -ForegroundColor Red; exit 1 }

$content = Get-Content $file -Raw
$hasRestrict = $content -match 'export function restrictInternalNoteInput'
$hasBlock    = $content -match 'export function shouldBlockInternalNoteInsert'

if ($hasRestrict -and $hasBlock) {
    Write-Host "Patch pehle se lagi hui hai. Kuch karne ki zaroorat nahi." -ForegroundColor Green
    exit 0
}

$add = @'

/**
 * onChange guard: agar naya text word limit paar kar de aur pehle se lamba ho,
 * to purani value wapas (paste/typing dono ke liye). Delete/shorten hamesha allowed.
 */
export function restrictInternalNoteInput(previous: string, next: string): string {
  if (next.length <= previous.length) return next;
  return countInternalNoteWords(next) > INTERNAL_NOTE_MAX_WORDS ? previous : next;
}

/**
 * onBeforeInput guard: limit par pohanch kar naya word shuru karne wali typing rok do.
 * Selection replace, delete, aur kisi lafz ke andar edit allowed rehta hai.
 */
export function shouldBlockInternalNoteInsert(
  current: string,
  selectionStart: number | null | undefined,
  selectionEnd: number | null | undefined,
  inputType?: string
): boolean {
  if (!inputType || !inputType.startsWith("insert")) return false;
  if (countInternalNoteWords(current) < INTERNAL_NOTE_MAX_WORDS) return false;
  const start = selectionStart ?? current.length;
  const end = selectionEnd ?? start;
  if (end > start) return false; // selection replace ho rahi hai
  const before = current.charAt(start - 1);
  const after = current.charAt(start);
  const insideWord = before !== "" && !/\s/.test(before) && after !== "" && !/\s/.test(after);
  return !insideWord;
}
'@

$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($file, ($content.TrimEnd() + "`r`n" + $add), $utf8)

Write-Host "Patch lag gayi: internalNoteLimits.ts mein restrictInternalNoteInput + shouldBlockInternalNoteInsert add ho gaye." -ForegroundColor Green
Write-Host "Browser refresh karo (Ctrl+F5); Vite khud reload kar dega." -ForegroundColor Cyan