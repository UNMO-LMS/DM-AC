# change79.ps1 - Job Details: Chats tab layout (conversation list + chat card) spec ke mutabiq (CSS only, frontend only)
# Code2 folder se:  .\change79.ps1        Wapis:  .\change79.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$cssPath = Join-Path $root 'frontend\src\index.css'
$bak = Join-Path $root '.change-backups\change79'

if ($Undo) {
  if (-not (Test-Path $bak)) { throw "Backup nahi mila." }
  Copy-Item (Join-Path $bak 'index.css') $cssPath -Force
  Remove-Item $bak -Recurse -Force
  Write-Host "change79 undo ho gaya."
  return
}

if (-not (Test-Path $cssPath)) { throw "index.css nahi mili. Code2 folder se chalao." }
$rawCss = [System.IO.File]::ReadAllText($cssPath, $utf8)
if ($rawCss.Contains('/* change79:')) { Write-Host "[skip] change79 already applied"; return }

$css = @'

/* change79: Chats tab - left list ~33% + right chat card (spec); sirf .job-chats ke andar scoped, header chat popup par asar nahi */
.job-detail-page .job-chats { grid-template-columns: minmax(150px, 33%) minmax(0, 1fr); gap: 12px; height: 440px; }
.job-detail-page .job-chats.no-ops { grid-template-columns: minmax(0, 1fr); }
.job-detail-page .job-chats-ops, .job-detail-page .job-chats-thread { background: #fff; border: 1px solid #e5e7eb; border-radius: 7px; }
.job-detail-page .job-chats-ops { margin: 0; padding: 7px; list-style: none; display: flex; flex-direction: column; gap: 6px; }
.job-detail-page .job-chats-ops li { gap: 3px; min-height: 40px; padding: 8px 10px; border-bottom: 0; border-radius: 6px; transition: background 0.15s ease; }
.job-detail-page .job-chats-ops li:hover { background: #f3f5f7; }
.job-detail-page .job-chats-ops strong { font-size: 13px; font-weight: 600; color: #202124; }
.job-detail-page .job-chats-ops .ant-tag { font-size: 11px; line-height: 16px; color: #777; background: transparent; border: 0; padding: 0; }
.job-detail-page .job-chats-thread { display: flex; flex-direction: column; }
.job-detail-page .job-chats-thread > div { flex: 1 1 auto; min-height: 0; border-radius: 7px; box-shadow: none; }
'@

New-Item -ItemType Directory -Path $bak -Force | Out-Null
Copy-Item $cssPath (Join-Path $bak 'index.css') -Force
[System.IO.File]::WriteAllText($cssPath, $rawCss.TrimEnd() + "`r`n" + $css + "`r`n", $utf8)
Write-Host "[ok] index.css"
Write-Host ""
Write-Host "change79 lag gaya. Ctrl+Shift+R karke job kholo aur Chats tab par click karo."
Write-Host "Wapis karna ho:  .\change79.ps1 -Undo"