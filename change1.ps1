# change52.ps1 - Sales Order line item: File Attachment add (unsaved order bhi) + delete kaam kare
# Sirf frontend: frontend\src\pages\salesOrders\SalesOrderForm.tsx
# Code2 folder se chalao:  .\change52.ps1        Undo:  .\change52.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$file = Join-Path $root 'frontend\src\pages\salesOrders\SalesOrderForm.tsx'
$bak  = Join-Path $root '.change-backups\change52-so-attachments'
$bakFile = Join-Path $bak 'SalesOrderForm.tsx'

if ($Undo) {
  if (-not (Test-Path $bakFile)) { throw 'Backup nahi mila.' }
  Copy-Item $bakFile $file -Force
  Remove-Item $bak -Recurse -Force
  Write-Host 'Undo ho gaya.' -ForegroundColor Yellow; return
}
if (-not (Test-Path $file)) { throw 'SalesOrderForm.tsx nahi mila. Code2 folder se chalao.' }
$raw = [System.IO.File]::ReadAllText($file, $utf8)
if ($raw.Contains('change52: so-attachments')) { Write-Host '[skip] change52 pehle se applied hai' -ForegroundColor Cyan; return }
$isCrlf = $raw.Contains("`r`n")
$text = $raw.Replace("`r`n", "`n")

function Swap([string]$old, [string]$new) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  $idx = $script:text.IndexOf($old)
  if ($idx -lt 0) { throw "Anchor nahi mila, koi file change nahi hui: $($old.Substring(0, [Math]::Min(70, $old.Length)))" }
  if ($script:text.IndexOf($old, $idx + 1) -ge 0) { throw "Anchor ek se zyada baar mila: $($old.Substring(0, [Math]::Min(70, $old.Length)))" }
  $script:text = $script:text.Replace($old, $new)
}

# 1) import
Swap 'import { documentAlreadyAttached, parseLineDocuments } from "../../lib/lineDocuments";' 'import { applyLineDocumentFiles, documentAlreadyAttached, parseLineDocuments } from "../../lib/lineDocuments";'

# 2) Upload: unsaved order / unsaved line par bhi chale (file /api/uploads se, Save par documents persist)
Swap @'
      if (!id || selectedSoItemId == null || selectedInspectorLine == null) {
        toast.error("Select a saved line item before uploading.");
        return;
      }
      const files = Array.from(fileList);
      if (!files.length) return;
      setLineDocUploading(true);
      try {
        for (const file of files) {
          if (documentAlreadyAttached(parseLineDocuments(selectedInspectorLine.documents), file.name)) {
            toast.error(`"${file.name}" is already attached.`);
            continue;
          }
          const res = await salesOrderService.uploadItemSupportingDocument(
'@ @'
      // change52: so-attachments
      if (selectedInspectorLine == null) {
        toast.error("Select a line item before uploading.");
        return;
      }
      const files = Array.from(fileList);
      if (!files.length) return;
      setLineDocUploading(true);
      try {
        let workItems = items;
        for (const file of files) {
          const workLine = workItems.find((it) => it.key === selectedInspectorLine.key) || selectedInspectorLine;
          if (documentAlreadyAttached(parseLineDocuments(workLine.documents), file.name)) {
            toast.error(`"${file.name}" is already attached.`);
            continue;
          }
          if (!id || selectedSoItemId == null) {
            // Order / line abhi saved nahi: file upload karo, line ke documents mein rakho, Save par persist hoga.
            const form = new FormData();
            form.append("entityType", "sales_order");
            form.append("file", file);
            const up = await api.post("/api/uploads", form, {
              headers: { "Content-Type": "multipart/form-data" },
            });
            const upPath = up.data?.filePath || up.data?.path;
            if (!upPath) throw new Error("Upload failed");
            const lineKey = selectedInspectorLine.key;
            workItems = workItems.map((it) =>
              it.key === lineKey
                ? {
                    ...it,
                    ...applyLineDocumentFiles(it, [
                      ...parseLineDocuments(it.documents),
                      { name: file.name, path: upPath },
                    ]),
                  }
                : it
            );
            handleSoItemsChange(workItems);
            continue;
          }
          const res = await salesOrderService.uploadItemSupportingDocument(
'@

# 3) Delete: toast ki jagah asli removal
Swap @'
                            onLineDocumentRemove={() => {
                              toast("Remove attachments from Edit line or save the order with updated files.");
                            }}
'@ @'
                            onLineDocumentRemove={(index: number) => {
                              // change52: so-attachments - file hatao, Save par persist hoga
                              const lineKey = selectedInspectorLine.key;
                              const target = items.find((it) => it.key === lineKey);
                              if (!target) return;
                              const docs = parseLineDocuments(target.documents);
                              const removed = docs[index];
                              const nextItems = items.map((it) =>
                                it.key === lineKey
                                  ? {
                                      ...it,
                                      ...applyLineDocumentFiles(
                                        it,
                                        docs.filter((_, i) => i !== index)
                                      ),
                                      subcontract_document:
                                        removed && it.subcontract_document === removed.path
                                          ? null
                                          : it.subcontract_document,
                                    }
                                  : it
                              );
                              handleSoItemsChange(nextItems);
                            }}
'@

New-Item -ItemType Directory -Force -Path $bak | Out-Null
Copy-Item $file $bakFile -Force
if ($isCrlf) { $text = $text.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($file, $text, $utf8)
Write-Host 'change52 applied: SalesOrderForm.tsx (SO line attachment add + delete)' -ForegroundColor Green
Write-Host 'Dev server restart/refresh karo aur Sales Order mein file add/delete test karo.' -ForegroundColor Green