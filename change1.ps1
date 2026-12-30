# change25.ps1 - Team Chat: header search icon expands into a search bar.
# Frontend only. Run from the Code2 folder.
# Apply: .\change25.ps1     Undo: .\change25.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lf([string]$s) { $s.Replace("`r`n", "`n") }
$header = Join-Path $root "frontend\src\components\chat\ChatHeader.tsx"
$css = Join-Path $root "frontend\src\components\chat\teamChat.css"
$comp = Join-Path $root "frontend\src\components\chat\ExpandSearch.tsx"
$component = (Lf @'
import React, { useEffect, useRef } from "react";
import { Search, X } from "lucide-react";

/** Header search: an icon that grows leftwards into a pill. null means closed. */
export const ExpandSearch: React.FC<{ query: string | null; onChange: (q: string | null) => void }> = ({ query, onChange }) => {
  const open = query !== null;
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) input.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (query !== "") return;
    const outside = (e: MouseEvent) => !box.current?.contains(e.target as Node) && onChange(null);
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [query, onChange]);

  return (
    <div ref={box} className={`tc-xsearch${open ? " is-open" : ""}`}>
      <input
        ref={input}
        value={query ?? ""}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onChange(null)}
        placeholder="Search in this chat"
        aria-label="Search in this chat"
        disabled={!open}
      />
      <button type="button" onClick={() => onChange(open ? null : "")} aria-label={open ? "Close search" : "Search messages"} title={open ? "Close search" : "Search messages"}>
        {open ? <X className="w-[15px] h-[15px]" strokeWidth={1.8} /> : <Search className="w-[15px] h-[15px]" strokeWidth={1.8} />}
      </button>
    </div>
  );
};

'@)
$style = (Lf @'

/* Header search that expands from its icon */
.tc-xsearch { display: flex; align-items: center; width: 28px; height: 30px; overflow: hidden; border-radius: 999px; border: 1px solid transparent; transition: width 320ms cubic-bezier(0.34, 1.3, 0.5, 1), background-color 200ms, border-color 200ms; }
.tc-xsearch.is-open { width: 160px; background: #fff5f5; border-color: #fadadd; }
@media (min-width: 1024px) { .tc-xsearch.is-open { width: 240px; } }
.tc-xsearch input { flex: 1; min-width: 0; width: 0; border: 0; outline: 0; background: transparent; padding: 0; color: var(--tc-heading); font-size: var(--tc-text-body); opacity: 0; transition: opacity 200ms; }
.tc-xsearch.is-open input { opacity: 1; padding-left: 12px; }
.tc-xsearch button { flex-shrink: 0; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 999px; color: var(--tc-heading); }
.tc-xsearch button:hover { background: #fadadd; }
@media (prefers-reduced-motion: reduce) { .tc-xsearch { transition: none; } }

'@)
$oldInput = (Lf @'
        {onQueryChange && query !== null && (
          <Input
            autoFocus
            allowClear
            size="small"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && onQueryChange(null)}
            placeholder="Search in this chat"
            aria-label="Search in this chat"
            className="!w-32 lg:!w-48"
          />
        )}

'@)
$newImport = (Lf @'
import { SelectionBar } from "./SelectionBar";
import { ExpandSearch } from "./ExpandSearch";

'@)
$oldImport = (Lf @'
import { SelectionBar } from "./SelectionBar";

'@)
$oldAction = (Lf @'
        {onQueryChange && action("Search messages", <Search {...glyph} />, () => onQueryChange(query === null ? "" : null))}

'@)
$newAction = (Lf @'
        {onQueryChange && <ExpandSearch query={query} onChange={onQueryChange} />}

'@)

foreach ($p in @($header, $css)) { if (-not (Test-Path $p)) { throw "Not found: $p. Run this from the Code2 folder." } }
$h = [System.IO.File]::ReadAllText($header); $c = [System.IO.File]::ReadAllText($css)
$hCrlf = $h.Contains("`r`n"); $cCrlf = $c.Contains("`r`n")
$h = Lf $h; $c = Lf $c

if ($Undo) {
    if (-not (Test-Path $comp)) { Write-Host "change25 is not applied." -ForegroundColor Yellow; return }
    $h = $h.Replace($newImport, $oldImport).Replace($newAction, $oldAction)
    # The old input goes back just above the call button.
    $i = $h.IndexOf('        {!isGroup && action(')
    if ($i -lt 0) { throw "Undo could not find the call button. Nothing was changed." }
    $h = $h.Insert($i, $oldInput)
    $c = $c.Replace($style, "")
} else {
    if (Test-Path $comp) { Write-Host "change25 is already applied." -ForegroundColor Yellow; return }
    foreach ($old in @($oldImport, $oldInput, $oldAction)) {
        if (-not $h.Contains($old)) { throw "ChatHeader.tsx did not match. Nothing was changed." }
    }
    $h = $h.Replace($oldImport, $newImport).Replace($oldInput, "").Replace($oldAction, $newAction)
    $c = $c + $style
}
if ($hCrlf) { $h = $h.Replace("`n", "`r`n") }
if ($cCrlf) { $c = $c.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($header, $h, $utf8)
[System.IO.File]::WriteAllText($css, $c, $utf8)
if ($Undo) { Remove-Item $comp; Write-Host "change25 undone." -ForegroundColor Yellow }
else { [System.IO.File]::WriteAllText($comp, $component, $utf8); Write-Host "change25 applied." -ForegroundColor Green }