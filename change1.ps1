# change39.ps1 - Item inspector fields: use the SAME Ant Design fields as Details / Billing Info (no custom design)
#   Item Name / Item Subtitle / Item Type / UOM / Free Issue ... -> QuotationTextField (antd Input, read-only)
#   Internal Item Note                                         -> QTextArea (antd TextArea), same autosave-on-blur as before
#   Sales-order screens (no design provider) keep their old markup automatically.
#   Also removes the broken tile CSS that change38 added (label was clipped).
#   FRONTEND ONLY - run from the repo root (Code2):  .\change39.ps1   (or -WhatIf)
param([switch]$WhatIf)

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding $false

# ------------------------------------------------------------------ Step 1: inspector TSX
Write-Host "== Step 1: QuotationCatalogItemInspector.tsx ==" -ForegroundColor Cyan
$rel  = 'frontend/src/components/quotations/QuotationCatalogItemInspector.tsx'
$path = Join-Path $root $rel
if (-not (Test-Path -LiteralPath $path)) { throw "File not found: $rel" }
$text = [System.IO.File]::ReadAllText($path, $utf8)
$eol  = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
$work = $text.Replace("`r`n", "`n")

if ($work.Contains('QuotationTextField')) {
    Write-Host "already applied  $rel" -ForegroundColor DarkGray
} else {
    function Swap([string]$old, [string]$new) {
        $i = $script:work.IndexOf($old)
        if ($i -lt 0) { throw "Anchor not found in $rel :`n$old" }
        if ($script:work.IndexOf($old, $i + 1) -ge 0) { throw "Anchor not unique in $rel :`n$old" }
        $script:work = $script:work.Remove($i, $old.Length).Insert($i, $new)
    }

    # imports
    Swap 'import React, { useEffect, useMemo, useState } from "react";' @'
import React, { useContext, useEffect, useMemo, useState } from "react";
import { QuotationDesignContext } from "./design/designContext";
import { QuotationTextField } from "./design/QuotationTextField";
import { QTextArea } from "./design/QField";
'@

    # DetailTile -> antd read-only field
    $m = [regex]::Match($work, '(?s)function DetailTile\(.*?\n\}\n')
    if (-not $m.Success) { throw "DetailTile function not found in $rel" }
    $newTile = @'
function DetailTile({ label, value }: { label: string; value: string; truncate?: boolean }) {
  const id = `q-insp-${React.useId()}`;
  const required = label.endsWith(" *");
  return (
    <QuotationTextField
      id={id}
      label={required ? label.slice(0, -2) : label}
      required={required}
      value={value || "—"}
      locked
    />
  );
}
'@
    $work = $work.Remove($m.Index, $m.Length).Insert($m.Index, $newTile)

    # design flag next to the noteDraft state
    Swap '  const [noteDraft, setNoteDraft] = useState(' @'
  const design = useContext(QuotationDesignContext);
  const [noteDraft, setNoteDraft] = useState(
'@

    # Internal Item Note
    $pat = '(?s)(?<indent>[ ]*)<div className="q-insp-internal-note">.*?</textarea>\s*</div>'
    $nm = [regex]::Match($work, $pat)
    if (-not $nm.Success) { throw "Internal note block not found in $rel" }
    $old = $nm.Value
    $newNote = @'
          {design ? (
            <QTextArea
              id="q-insp-internal-note"
              label="Internal Item Note"
              readOnly={notesReadOnly}
              value={noteDraft}
              placeholder="—"
              onChange={(v) => setNoteDraft(v)}
              onBlur={() => {
                if (notesReadOnly) return;
                const trimmed = noteDraft.trim();
                const currentNote = String(item.item_notes ?? (item as any).notes ?? "").trim();
                if (trimmed !== currentNote) {
                  onUpdateItem({
                    item_notes: trimmed || null,
                    notes: trimmed || null,
                  } as Partial<QuotationLineItem>);
                }
              }}
            />
          ) : (
__OLD__
          )}
'@
    $newNote = $newNote.Replace('__OLD__', $old)
    $work = $work.Remove($nm.Index, $nm.Length).Insert($nm.Index, $newNote.TrimEnd("`n"))

    if ($WhatIf) { Write-Host "[dry-run] would edit $rel" -ForegroundColor Yellow }
    else {
        [System.IO.File]::WriteAllText($path, $work.Replace("`n", $eol), $utf8)
        Write-Host "edited   $rel" -ForegroundColor Green
    }
}

# ------------------------------------------------------------------ Step 2: remove change38 tile CSS
Write-Host "== Step 2: design.css (remove change38 tile rules) ==" -ForegroundColor Cyan
$crel  = 'frontend/src/components/quotations/design/design.css'
$cpath = Join-Path $root $crel
if (-not (Test-Path -LiteralPath $cpath)) { throw "File not found: $crel" }
$css = [System.IO.File]::ReadAllText($cpath, $utf8)
$a = $css.IndexOf('/* ---- Item Details tiles: label inside the box, value below ---- */')
$b = $css.IndexOf('/* ---- Internal Item Note: normal-case label like the other labels ---- */')
if ($a -lt 0 -or $b -lt 0 -or $b -le $a) {
    Write-Host "nothing to remove  $crel" -ForegroundColor DarkGray
} elseif ($WhatIf) {
    Write-Host "[dry-run] would remove change38 tile CSS from $crel" -ForegroundColor Yellow
} else {
    [System.IO.File]::WriteAllText($cpath, $css.Remove($a, $b - $a), $utf8)
    Write-Host "edited   $crel" -ForegroundColor Green
}

Write-Host "Done. Vite hot-reloads; if not: npm run dev" -ForegroundColor Cyan