# change3.ps1 - Add Catalogue Item: Item Attachments now shows the same upload progress bar as the
#   File Attachments card (percent while uploading, capped at 99, then "Upload complete" at 100).
#   FRONTEND ONLY - run from the repo root (Code2), after change2.ps1:
#     .\change3.ps1            -> applies changes
#     .\change3.ps1 -WhatIf    -> only shows what would change
param([switch]$WhatIf)

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "backend")) -or -not (Test-Path (Join-Path $root "frontend"))) {
    throw "Run this from the repo root (Code2) - backend and frontend folders not found in $root"
}
$utf8 = New-Object System.Text.UTF8Encoding $false

function Edit-File([string]$rel, [string]$old, [string]$new) {
    $path = Join-Path $root $rel
    if (-not (Test-Path -LiteralPath $path)) { throw "File not found: $rel" }
    $text = [System.IO.File]::ReadAllText($path, $utf8)
    $eol = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
    # this script stays pure ASCII (PowerShell 5.1 reads BOM-less .ps1 as ANSI); non-ASCII chars come in as placeholders
    $emd = [string][char]0x2014
    $o = ($old -replace "`r`n", "`n").Replace("{{EMD}}", $emd).Replace("`n", $eol)
    $n = ($new -replace "`r`n", "`n").Replace("{{EMD}}", $emd).Replace("`n", $eol)
    if ($text.Contains($n)) { Write-Host "already applied  $rel" -ForegroundColor DarkGray; return }
    $idx = $text.IndexOf($o)
    if ($idx -lt 0) { throw "Anchor not found in $rel (file changed?). First 70 chars: $($o.Substring(0, [Math]::Min(70, $o.Length)))" }
    if ($text.IndexOf($o, $idx + 1) -ge 0) { throw "Anchor not unique in $rel" }
    if ($WhatIf) { Write-Host "[dry-run] would edit $rel" -ForegroundColor Yellow; return }
    [System.IO.File]::WriteAllText($path, $text.Remove($idx, $o.Length).Insert($idx, $n), $utf8)
    Write-Host "edited   $rel" -ForegroundColor Green
}

Write-Host "== Step 1: progress state + import ==" -ForegroundColor Cyan
Edit-File 'frontend/src/components/quotations/CreateManualItemCard.tsx' @'
import { QuotationItemAttachmentsField } from "./QuotationItemAttachmentsField";
'@ @'
import { QuotationItemAttachmentsField, type UploadProgressInfo } from "./QuotationItemAttachmentsField";
'@
Edit-File 'frontend/src/components/quotations/CreateManualItemCard.tsx' @'
  const [uploading, setUploading] = useState(false);
'@ @'
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressInfo | null>(null);
'@

Write-Host "== Step 2: upload handler reports progress ==" -ForegroundColor Cyan
Edit-File 'frontend/src/components/quotations/CreateManualItemCard.tsx' @'
    for (const file of files) {
      if (documentAlreadyAttached(seenFiles, file.name)) {
'@ @'
    for (let fileIdx = 0; fileIdx < files.length; fileIdx++) {
      const file = files[fileIdx];
      if (documentAlreadyAttached(seenFiles, file.name)) {
'@
Edit-File 'frontend/src/components/quotations/CreateManualItemCard.tsx' @'
      setUploading(true);
      try {
        const form = new FormData();
'@ @'
      setUploading(true);
      setUploadProgress({ name: file.name, percent: null, index: fileIdx + 1, total: files.length });
      try {
        const form = new FormData();
'@
Edit-File 'frontend/src/components/quotations/CreateManualItemCard.tsx' @'
        const res = await api.post("/api/uploads", form, {
          headers: { "Content-Type": "multipart/form-data" },
        });

        const path = res.data?.filePath || res.data?.path;
'@ @'
        const res = await api.post("/api/uploads", form, {
          headers: { "Content-Type": "multipart/form-data" },
          // capped at 99%: 100% is shown only once the server has answered
          onUploadProgress: (ev) => {
            const pct = ev.total ? Math.min(99, Math.round((ev.loaded / ev.total) * 100)) : null;
            setUploadProgress({ name: file.name, percent: pct, index: fileIdx + 1, total: files.length });
          },
        });

        const path = res.data?.filePath || res.data?.path;
'@
Edit-File 'frontend/src/components/quotations/CreateManualItemCard.tsx' @'
        seenFiles.push({ name: file.name, path });

'@ @'
        seenFiles.push({ name: file.name, path });
        setUploadProgress({ name: file.name, percent: 100, index: fileIdx + 1, total: files.length });

'@
Edit-File 'frontend/src/components/quotations/CreateManualItemCard.tsx' @'
        toast.success(`Attached "${file.name}"`);
      } catch (err: any) {
        toast.error(err?.response?.data?.message || `Failed to upload "${file.name}".`);
      } finally {
        setUploading(false);
      }
'@ @'
        toast.success(`Attached "${file.name}"`);
        // keep 100% visible for a moment so the bar animation finishes
        await new Promise((resolve) => setTimeout(resolve, 600));
      } catch (err: any) {
        toast.error(err?.response?.data?.message || `Failed to upload "${file.name}".`);
      } finally {
        setUploading(false);
        setUploadProgress(null);
      }
'@

Write-Host "== Step 3: pass progress to Item Attachments ==" -ForegroundColor Cyan
Edit-File 'frontend/src/components/quotations/CreateManualItemCard.tsx' @'
            files={attachedFiles}
            uploading={uploading}
            onUpload={handleFileUpload}
'@ @'
            files={attachedFiles}
            uploading={uploading}
            uploadProgress={uploadProgress}
            onUpload={handleFileUpload}
'@

Write-Host ""
Write-Host "Done. Refresh the frontend, open Add Catalogue Item and attach a file." -ForegroundColor Cyan