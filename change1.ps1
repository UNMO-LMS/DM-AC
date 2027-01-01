# change5.ps1 - Attachment Chrome ki alag window mein + zoom toggle (change3 ke baad chalao)
# Run:  powershell -ExecutionPolicy Bypass -File .\change5.ps1
# Undo: powershell -ExecutionPolicy Bypass -File .\change5.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'

$root = if (Test-Path (Join-Path $PSScriptRoot 'frontend\src')) { $PSScriptRoot } else { (Get-Location).Path }
$dir = Join-Path $root 'frontend/src/components/goodsReceived'
$list = Join-Path $dir 'GrnAttachmentList.tsx'
$viewer = Join-Path $dir 'GrnAttachmentViewer.tsx'
$win = Join-Path $dir 'openAttachmentWindow.ts'
$bk = Join-Path $root '.patch-backup/grn-window'
$utf8 = New-Object System.Text.UTF8Encoding($false)

if ($Undo) {
  if (-not (Test-Path $bk)) { throw 'Koi backup nahi mila.' }
  Copy-Item (Join-Path $bk 'GrnAttachmentList.tsx') $list -Force
  Copy-Item (Join-Path $bk 'GrnAttachmentViewer.tsx') $viewer -Force
  Remove-Item $win -ErrorAction SilentlyContinue
  Remove-Item $bk -Recurse -Force
  Write-Host 'Undo ho gaya.' -ForegroundColor Yellow; return
}
if (Test-Path $win) { Write-Host 'Patch pehle se applied hai.' -ForegroundColor Yellow; return }
if (-not (Test-Path $viewer)) { throw 'Pehle change3.ps1 chalao.' }

# ---- Module 1: window + zoom toggle (plain DOM, koi nayi dependency nahi) ----
$winCode = @'
const LEVELS = [50, 75, 100, 125, 150];

const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  txt: "text/plain",
  csv: "text/plain",
};

const CSS = `
  body { margin: 0; height: 100vh; display: flex; flex-direction: column; font-family: Inter, system-ui, sans-serif; background: #f1f5f9; }
  header { display: flex; align-items: center; gap: 12px; padding: 8px 12px; background: #fff; border-bottom: 1px solid #e2e8f0; }
  .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 600; color: #0f172a; }
  .zoom { display: inline-flex; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; }
  .zoom button { min-width: 46px; height: 30px; border: 0; border-left: 1px solid #cbd5e1; background: #fff; font-size: 12px; font-variant-numeric: tabular-nums; cursor: pointer; }
  .zoom button:first-child { border-left: 0; }
  .zoom button[aria-pressed="true"] { background: #A00000; color: #fff; }
  .download { font-size: 12px; font-weight: 600; color: #A00000; text-decoration: none; }
  main { flex: 1; min-height: 0; overflow: auto; display: flex; }
  iframe { width: 100%; height: 100%; border: 0; background: #fff; }
  img { margin: auto; max-width: 100%; max-height: 100%; }
  p { margin: auto; font-size: 14px; color: #475569; }
`;

export function openAttachmentWindow(url: string, name: string) {
  const width = Math.round(window.outerWidth * 0.85);
  const height = Math.round(window.outerHeight * 0.9);
  const left = window.screenX + Math.round((window.outerWidth - width) / 2);
  const top = window.screenY + Math.round((window.outerHeight - height) / 2);
  // Click ke foran baad kholna zaroori hai, warna popup blocker rok deta hai
  const popup = window.open("", "_blank", `popup,width=${width},height=${height},left=${left},top=${top}`);
  if (!popup) {
    window.open(url, "_blank");
    return;
  }

  const doc = popup.document;
  const add = <K extends keyof HTMLElementTagNameMap>(parent: Node, tag: K, text = "") => {
    const el = doc.createElement(tag);
    el.textContent = text;
    parent.appendChild(el);
    return el;
  };

  doc.title = name;
  add(doc.head, "style", CSS);
  const header = add(doc.body, "header");
  add(header, "span", name).className = "name";
  const group = add(header, "div");
  group.className = "zoom";
  const download = add(header, "a", "Download");
  download.className = "download";
  const main = add(doc.body, "main");
  add(main, "p", "Loading...");

  const type = TYPES[name.split(".").pop()?.toLowerCase() ?? ""];
  let blobUrl = "";
  let zoom = 100;

  const render = () => {
    main.textContent = "";
    if (!type) {
      add(main, "p", "Preview available nahi, Download use karein.");
    } else if (type.startsWith("image/")) {
      const img = add(main, "img");
      img.src = blobUrl;
      img.alt = name;
      img.style.setProperty("zoom", String(zoom / 100));
    } else {
      // Chrome PDF viewer zoom sirf load par parhta hai, is liye iframe dobara banta hai
      const frame = add(main, "iframe");
      frame.title = name;
      if (type === "application/pdf") {
        frame.src = `${blobUrl}#zoom=${zoom}`;
      } else {
        frame.src = blobUrl;
        frame.style.setProperty("zoom", String(zoom / 100));
      }
    }
  };

  LEVELS.forEach((level) => {
    const button = add(group, "button", `${level}%`);
    button.type = "button";
    button.setAttribute("aria-label", `Zoom to ${level}%`);
    button.setAttribute("aria-pressed", String(level === zoom));
    button.addEventListener("click", () => {
      zoom = level;
      group.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
      if (blobUrl) render();
    });
  });

  fetch(url, { credentials: "include" })
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.blob();
    })
    .then((blob) => {
      if (popup.closed) return;
      const makeUrl = (popup as Window & typeof globalThis).URL;
      blobUrl = makeUrl.createObjectURL(type ? new Blob([blob], { type }) : blob);
      download.href = blobUrl;
      download.download = name;
      render();
    })
    .catch(() => {
      main.textContent = "";
      add(main, "p", "File load nahi ho saki.");
    });
}
'@

# ---- Module 2: list ab overlay ke bajaye window kholti hai ----
$code = [IO.File]::ReadAllText($list).Replace("`r`n", "`n")
$code = $code.Replace('import { GrnAttachmentViewer } from "./GrnAttachmentViewer";', 'import { openAttachmentWindow } from "./openAttachmentWindow";')
$code = $code.Replace('import React, { useState } from "react";', 'import React from "react";')
$code = $code.Replace("  const [openIndex, setOpenIndex] = useState<number | null>(null);`n`n", '')
$code = $code.Replace('onClick={() => setOpenIndex(index)}', 'onClick={() => openAttachmentWindow(formatGrnAttachmentUrl(a, poId), filename)}')
$code = [regex]::Replace($code, '\s*\{openIndex !== null && \(\s*<GrnAttachmentViewer[\s\S]*?/>\s*\)\}', '')
if ($code.Contains('openIndex') -or $code.Contains('GrnAttachmentViewer') -or -not $code.Contains('openAttachmentWindow(')) { throw 'GrnAttachmentList expected shape mein nahi, kuch write nahi hua.' }

New-Item -ItemType Directory -Force $bk | Out-Null
Copy-Item $list, $viewer $bk -Force
[IO.File]::WriteAllText($win, $winCode, $utf8)
[IO.File]::WriteAllText($list, $code, $utf8)
Remove-Item $viewer
Write-Host "Done. Backup: $bk" -ForegroundColor Green