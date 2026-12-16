# change59.ps1 - Job Details redesign, STEP 2: left panel
# Sirf frontend, functionality same. Pehle change58. Run (Code2 folder se):  .\change59.ps1
# Backup: .change-backups\change59\

param([switch]$NoBackup)

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$src  = Join-Path $root 'frontend\src'
if (-not (Test-Path $src)) { throw "Yeh script Code2 folder (jahan 'frontend' hai) se chalao. Abhi: $root" }

function Norm([string]$s) { return $s.Replace("`r`n", "`n").TrimEnd("`n") }

function Save-File([string]$Path, [string]$Text, [bool]$Crlf) {
  if (-not $NoBackup -and (Test-Path $Path)) {
    $dir = Join-Path $root '.change-backups\change59'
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

# ---------------- MODULE 1 - JobInfoPanel.tsx (class names) ----------------
Write-Host "`nMODULE 1 - JobInfoPanel.tsx (class names)"
$path = Join-Path $src 'components\jobs\JobInfoPanel.tsx'
$raw = [System.IO.File]::ReadAllText($path, $utf8)
$crlf = $raw.Contains("`r`n")
$t = $raw.Replace("`r`n", "`n")
if ($t.Contains('change59')) { Write-Host "  [skip] already applied" }
else {
  $old = @'
    <div className="bg-white rounded-[20px] border border-[#e8e8ea] shadow-sm p-5 space-y-4">
      {/* —— Figma block 1
'@
  $new = @'
    <div className="job-info-panel bg-white rounded-[20px] border border-[#e8e8ea] shadow-sm p-5 space-y-4"> {/* change59 */}
      {/* —— Figma block 1
'@
  $t = Replace-Once $t $old $new
  $old = @'
        <div className="min-w-0 flex-1 pt-0.5 space-y-2.5">
'@
  $new = @'
        <div className="job-info-panel__title min-w-0 flex-1 pt-0.5 space-y-2.5">
'@
  $t = Replace-Once $t $old $new
  Save-File $path $t $crlf
  Write-Host "  [saved] JobInfoPanel.tsx"
}

# ---------------- MODULE 2 - JobDetail.tsx (panel width + customer naam) ----------------
Write-Host "`nMODULE 2 - JobDetail.tsx (panel width + customer naam)"
$path = Join-Path $src 'pages\jobs\JobDetail.tsx'
$raw = [System.IO.File]::ReadAllText($path, $utf8)
$crlf = $raw.Contains("`r`n")
$t = $raw.Replace("`r`n", "`n")
if ($t.Contains('change59')) { Write-Host "  [skip] already applied" }
else {
  $old = @'
          <div className="w-full xl:w-[440px] shrink-0">
            <JobInfoPanel
'@
  $new = @'
          {/* change59 */}
          <div
            className="w-full xl:w-[360px] shrink-0"
            style={{ "--job-customer": JSON.stringify(String(customerDisplayText ?? "")) } as React.CSSProperties}
          >
            <JobInfoPanel
'@
  $t = Replace-Once $t $old $new
  Save-File $path $t $crlf
  Write-Host "  [saved] JobDetail.tsx"
}

# ---------------- MODULE 3 - index.css ----------------
Write-Host "`nMODULE 3 - index.css"
$path = Join-Path $src 'index.css'
$raw = [System.IO.File]::ReadAllText($path, $utf8)
$crlf = $raw.Contains("`r`n")
$t = $raw.Replace("`r`n", "`n")
if ($t.Contains('change59:')) { Write-Host "  [skip] already applied" }
else {
  $css = @'
/* change59: Job Details - left panel (naya design) */
.job-info-panel { border-radius: 8px !important; padding: 16px !important; }
.job-info-panel::before { content: var(--job-customer, ""); display: block; font-size: 15px; font-weight: 700; color: #111827; }
.job-info-panel > div:nth-of-type(1) > div:first-child { width: 72px; height: 72px; border-radius: 8px; }
.job-info-panel__title::before { content: "Item Name"; display: block; font-size: 11px; font-weight: 600; color: #6b7280; margin-bottom: -8px; }
.job-info-panel__title > a, .job-info-panel__title > h2 { font-size: 16px !important; line-height: 22px !important; }
.job-info-panel__title > div:last-child { flex-direction: column; align-items: stretch; gap: 4px; }
.job-info-panel__title > div:last-child > span, .job-info-panel__title > div:last-child > div { border-radius: 8px; padding-top: 7px; padding-bottom: 7px; }
.job-info-panel__title > div:last-child > span:first-child { padding: 0; font-weight: 600; font-size: 11px; }
.job-info-panel__title > div:last-child select { width: 100%; border-radius: 8px; padding: 7px 28px 7px 12px; }
.job-info-panel input[type="text"], .job-info-panel input[type="number"], .job-info-panel input[type="date"], .job-info-panel textarea { border-radius: 8px !important; border-color: #e5e7eb !important; background: #f9fafb !important; padding-top: 7px !important; padding-bottom: 7px !important; color: #111827 !important; }
.job-info-panel textarea { min-height: 44px !important; }
'@
  Save-File $path ($t.TrimEnd("`n") + "`n`n" + (Norm $css) + "`n") $crlf
  Write-Host "  [saved] index.css"
}

Write-Host "`nchange59 done. Ab: npm run build --workspace=frontend , phir browser ma Ctrl+Shift+R."