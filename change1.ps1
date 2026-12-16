# change62.ps1 - Job Details redesign, STEP 3: Attachments tab (Figma look: dashed empty state, grey preview + black file bar, thumbnail rail)
# Sirf frontend, functionality same. Backend / mariadb / mariadb-data ko touch nahi karta.
# Run (Code2 folder se):  .\change62.ps1
# Backup: .change-backups\change62\   |   Backup nahi chahiye to:  .\change62.ps1 -NoBackup

param([switch]$NoBackup)

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$src  = Join-Path $root 'frontend\src'
if (-not (Test-Path $src)) { throw "Yeh script Code2 folder (jahan 'frontend' hai) se chalao. Abhi: $root" }

function Norm([string]$s) { return $s.Replace("`r`n", "`n").TrimEnd("`n") }

function Save-File([string]$Path, [string]$Text, [bool]$Crlf) {
  if (-not $NoBackup -and (Test-Path $Path)) {
    $dir = Join-Path $root '.change-backups\change62'
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    $bak = Join-Path $dir ([System.IO.Path]::GetFileName($Path))
    if (-not (Test-Path $bak)) { Copy-Item -LiteralPath $Path -Destination $bak }
  }
  if ($Crlf) { $Text = $Text.Replace("`n", "`r`n") }
  [System.IO.File]::WriteAllText($Path, $Text, $utf8)
}

function Replace-Once([string]$Text, [string]$Old, [string]$New) {
  $o = Norm $Old
  $i = $Text.IndexOf($o, [System.StringComparison]::Ordinal)
  if ($i -lt 0 -or $Text.IndexOf($o, $i + $o.Length, [System.StringComparison]::Ordinal) -ge 0) {
    throw "Code match nahi hua (file badli hui hai). Is module ma kuch nahi likha."
  }
  return $Text.Substring(0, $i) + (Norm $New) + $Text.Substring($i + $o.Length)
}

function Replace-All([string]$Text, [string]$Old, [string]$New, [int]$Expect) {
  $n = 0; $i = 0
  while (($i = $Text.IndexOf($Old, $i, [System.StringComparison]::Ordinal)) -ge 0) { $n++; $i += $Old.Length }
  if ($n -ne $Expect) { throw "Code match nahi hua (file badli hui hai). Expected $Expect, mila $n." }
  return $Text.Replace($Old, $New)
}

# ---------------- MODULE 1 - JobAttachmentsTab.tsx (class names + file bar inside preview) ----------------
# Functionality same: zoom, prev/next, download, set primary, thumbnails - sab wahi.
# Sirf footer controls preview ke andar (neeche, black bar) shift hote hain.
Write-Host "`nMODULE 1 - JobAttachmentsTab.tsx"
$path = Join-Path $src 'components\jobs\detail\JobAttachmentsTab.tsx'
$raw = [System.IO.File]::ReadAllText($path, $utf8)
$crlf = $raw.Contains("`r`n")
$t = $raw.Replace("`r`n", "`n")
if ($t.Contains('job-att-box')) { Write-Host "  [skip] already applied" }
else {
  # 1) footer controls ko current jagah se nikalo
  $fMark = "        {/* Footer controls */}`n"
  $eMark = "`n      </div>`n`n      {active ? ("
  $fi = $t.IndexOf($fMark, [System.StringComparison]::Ordinal)
  if ($fi -lt 0) { throw "Code match nahi hua (Footer controls). Is module ma kuch nahi likha." }
  $ei = $t.IndexOf($eMark, $fi, [System.StringComparison]::Ordinal)
  if ($ei -lt 0) { throw "Code match nahi hua (footer end). Is module ma kuch nahi likha." }
  $footer = $t.Substring($fi + $fMark.Length, $ei - ($fi + $fMark.Length))
  $t = $t.Remove($fi, $ei - $fi)
  $oldBar = '<div className="px-3 sm:px-4 pb-3 sm:pb-4 flex items-center justify-end gap-2">'
  if (-not $footer.Contains($oldBar)) { throw "Code match nahi hua (footer bar). Is module ma kuch nahi likha." }
  $footer = $footer.Replace($oldBar, '<div className="job-att-bar flex items-center justify-end gap-2">' + "`n" + '<span className="job-att-file">{active?.label}</span>')

  # 2) preview ke andar, sab se neeche daalo (black file bar)
  $t = Replace-Once $t "          </div>`n`n          {/* Thumbnail rail" ($footer + "`n          </div>`n`n          {/* Thumbnail rail")

  # 3) class names
  $t = Replace-Once $t '<div className="rounded-[16px] border-2 border-dashed border-[#e8e8ea] bg-[#fafafa] px-6 py-16 text-center">' '<div className="job-att-empty rounded-[16px] border-2 border-dashed border-[#e8e8ea] bg-[#fafafa] px-6 py-16 text-center">'
  $t = Replace-Once $t '<div className="bg-white border border-[#e8e8ea] rounded-[16px] overflow-hidden">' '<div className="job-att-box bg-white border border-[#e8e8ea] rounded-[16px] overflow-hidden">'
  $t = Replace-Once $t '<div className="flex flex-col sm:flex-row gap-3 p-3 sm:p-4 min-h-[420px]">' '<div className="job-att-row flex flex-col sm:flex-row gap-3 p-3 sm:p-4 min-h-[420px]">'
  $t = Replace-Once $t '<div className="flex-1 min-w-0 rounded-[12px] border border-[#ebebeb] bg-[#f5f5f5] overflow-hidden min-h-[360px] h-[420px] sm:h-[520px] relative">' '<div className="job-att-preview flex-1 min-w-0 rounded-[12px] border border-[#ebebeb] bg-[#f5f5f5] overflow-hidden min-h-[360px] h-[420px] sm:h-[520px] relative">'
  $t = Replace-Once $t '<div className="sm:w-[112px] shrink-0 flex sm:flex-col gap-2.5' '<div className="job-att-rail sm:w-[112px] shrink-0 flex sm:flex-col gap-2.5'
  $t = Replace-Once $t 'className={`relative w-[96px] sm:w-full aspect-[4/3]' 'className={`job-att-thumb ${selected ? "is-selected" : ""} relative w-[96px] sm:w-full aspect-[4/3]'
  $t = Replace-Once $t '<p className="text-[12px] text-[#8a8a90] truncate px-0.5">' '<p className="job-att-meta text-[12px] text-[#8a8a90] truncate px-0.5">'
  $t = Replace-All $t '<h3 className="text-[17px] font-bold text-[#1c1c1e]">Attachments</h3>' '<h3 className="job-att-title text-[17px] font-bold text-[#1c1c1e]">Attachments</h3>' 2
  $t = Replace-All $t '<p className="text-[13px] text-[#8a8a90] mt-0.5">' '<p className="job-att-desc text-[13px] text-[#8a8a90] mt-0.5">' 2
  Save-File $path $t $crlf
  Write-Host "  [saved] JobAttachmentsTab.tsx"
}

# ---------------- MODULE 2 - index.css ----------------
Write-Host "`nMODULE 2 - index.css (Attachments tab styles)"
$path = Join-Path $src 'index.css'
$raw = [System.IO.File]::ReadAllText($path, $utf8)
$crlf = $raw.Contains("`r`n")
$t = $raw.Replace("`r`n", "`n")
if ($t.Contains('change62')) { Write-Host "  [skip] already applied" }
else {
  $css = @'

/* change62: Job Details STEP 3 - Attachments tab (Figma look, Ant Design typography) */
.job-detail-page .job-att-title { font-size: 16px; line-height: 24px; font-weight: 600; color: rgba(0, 0, 0, 0.88); }
.job-detail-page .job-att-desc { font-size: 14px; line-height: 1.5714; color: rgba(0, 0, 0, 0.45); }
/* empty state */
.job-detail-page .job-att-empty { padding: 72px 24px; border: 2px dashed #d9d9d9; border-radius: 12px; background: #fafafa; }
.job-detail-page .job-att-empty > div:first-child { width: 56px; height: 56px; border-radius: 9999px; border-color: #f0f0f0; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06); }
.job-detail-page .job-att-empty p:first-of-type { font-size: 16px; line-height: 24px; font-weight: 600; color: rgba(0, 0, 0, 0.88); }
.job-detail-page .job-att-empty p:last-of-type { font-size: 14px; line-height: 1.5714; color: rgba(0, 0, 0, 0.45); }
/* files: grey preview + black file bar + thumbnail rail */
.job-detail-page .job-att-box { border: 0; border-radius: 0; background: transparent; overflow: visible; }
.job-detail-page .job-att-row { padding: 0; gap: 16px; min-height: 0; }
.job-detail-page .job-att-preview { display: flex; flex-direction: column; height: 480px; border: 0; border-radius: 12px; background: #f0f0f0; }
.job-detail-page .job-att-preview > .h-full { flex: 1 1 0; min-height: 0; height: auto; }
.job-detail-page .job-att-bar { flex: none; gap: 8px; padding: 8px 12px; background: #000; color: #fff; }
.job-detail-page .job-att-file { margin-right: auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 600; color: #fff; }
.job-detail-page .job-att-bar > div { background: transparent; border-color: transparent; }
.job-detail-page .job-att-bar > div button { color: #fff; }
.job-detail-page .job-att-bar > div button:hover { background: rgba(255, 255, 255, 0.14); color: #fff; }
.job-detail-page .job-att-bar > div span { color: #fff; }
.job-detail-page .job-att-bar > button { height: 28px; width: 32px; border-radius: 6px; background: rgba(255, 255, 255, 0.16); }
.job-detail-page .job-att-bar > button:hover:not(:disabled) { background: rgba(255, 255, 255, 0.26); }
.job-detail-page .job-att-rail { gap: 12px; }
@media (min-width: 640px) { .job-detail-page .job-att-rail { width: 128px; max-height: 480px; } }
.job-detail-page .job-att-thumb { border: 1px solid #f0f0f0; border-radius: 8px; background: #fff; }
.job-detail-page .job-att-thumb:hover { border-color: #d9d9d9; }
.job-detail-page .job-att-thumb.is-selected { border-color: #a00000; background: #fff1f0; box-shadow: none; }
.job-detail-page .job-att-meta { display: none; }
'@
  $t = $t.TrimEnd("`n") + "`n" + (Norm $css) + "`n"
  Save-File $path $t $crlf
  Write-Host "  [saved] index.css"
}

Write-Host "`nchange62 DONE. Job Details > Attachments tab refresh karo."
Write-Host "Backup: .change-backups\change62\  (undo ke liye wahan se file wapas copy kar do)"