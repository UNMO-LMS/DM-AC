# change1.ps1 - Attachments har jagah GRN jaisi nayi Chrome window mein (zoom + Download)
# Sirf frontend. Backup nahi banta.
# Run (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change1.ps1
$ErrorActionPreference = 'Stop'

$root = if (Test-Path (Join-Path $PSScriptRoot 'frontend\src')) { $PSScriptRoot } else { (Get-Location).Path }
$src = Join-Path $root 'frontend\src'
if (-not (Test-Path (Join-Path $src 'main.tsx'))) { throw 'frontend\src nahi mila. Script ko Code2 folder mein rakho.' }

$helper = Join-Path $src 'lib\openAttachmentWindow.ts'
if (Test-Path $helper) { Write-Host 'Patch pehle se applied hai.' -ForegroundColor Yellow; return }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$files = [ordered]@{}
$crlf = @{}
$errors = @()

function LF([string]$s) { $s.Replace("`r`n", "`n") }
function Edit([string]$file, [string]$old, [string]$new, [int]$count = 1) {
  if (-not $files.Contains($file)) {
    $path = Join-Path $src $file
    if (-not (Test-Path $path)) { $script:errors += "$file : file nahi mili"; return }
    $raw = [IO.File]::ReadAllText($path)
    $crlf[$file] = $raw.Contains("`r`n")
    $files[$file] = LF $raw
  }
  $o = LF $old
  $found = $files[$file].Split([string[]]@($o), [StringSplitOptions]::None).Length - 1
  if ($found -ne $count) { $script:errors += "$file : code match nahi hua ($found/$count): $($o.Trim().Split("`n")[0])"; return }
  $files[$file] = $files[$file].Replace($o, (LF $new))
}


# ===== Common preview / upload (Items, Contracts, etc) =====
Edit 'components\shared\AttachmentPreview.tsx' (@'
import React, { useMemo, useRef, useState, useEffect, useCallback } from "react";
'@ + "`n") (@'
import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useMemo, useRef, useState, useEffect, useCallback } from "react";
'@ + "`n") 1
Edit 'components\shared\AttachmentPreview.tsx' (@'
window.open(resolvedPath, "_blank", "noopener,noreferrer");
'@) (@'
openAttachmentWindow(resolvedPath, label);
'@) 1
Edit 'components\forms\FileUpload.tsx' (@'
import React, { useRef } from "react";
'@ + "`n") (@'
import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useRef } from "react";
'@ + "`n") 1
Edit 'components\forms\FileUpload.tsx' (@'
window.open(f.preview, "_blank")
'@) (@'
openAttachmentWindow(f.preview, f.file.name)
'@) 1

# ===== Quotation / PO / SO / Vendor / Customer / RFQ attachment card =====
Edit 'components\quotations\QuotationItemAttachmentsField.tsx' (@'
import React, { useEffect, useMemo, useRef, useState } from "react";
'@ + "`n") (@'
import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useEffect, useMemo, useRef, useState } from "react";
'@ + "`n") 1
Edit 'components\quotations\QuotationItemAttachmentsField.tsx' (@'
                <a
                  href={selectedPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="q-item-attachments__preview-open"
                >
                  Open in new tab
                  <ExternalLink className="w-3 h-3" />
                </a>
'@ + "`n") (@'
                <button
                  type="button"
                  onClick={() => openAttachmentWindow(selectedPath, selected.name)}
                  className="q-item-attachments__preview-open"
                >
                  View
                  <ExternalLink className="w-3 h-3" />
                </button>
'@ + "`n") 1
Edit 'components\quotations\QuotationItemAttachmentsField.tsx' (@'
                    <a
                      href={selectedPath}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#8B0000] hover:underline text-[10px]"
                    >
                      Download / open file
                    </a>
'@ + "`n") (@'
                    <button
                      type="button"
                      onClick={() => openAttachmentWindow(selectedPath, selected.name)}
                      className="text-[#8B0000] hover:underline text-[10px]"
                    >
                      Download / open file
                    </button>
'@ + "`n") 1

# ===== Vendor =====
Edit 'components\vendors\VendorNdaPanel.tsx' (@'
import React, { useCallback, useEffect, useState } from "react";
'@ + "`n") (@'
import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useCallback, useEffect, useState } from "react";
'@ + "`n") 1
Edit 'components\vendors\VendorNdaPanel.tsx' (@'
onClick={async () => {
                      try {
                        const res = await api.get(`/api/vendors/${vendor.id}/nda/signed-pdf`, {
                          responseType: "blob",
                        });
                        const url = URL.createObjectURL(res.data);
                        window.open(url, "_blank", "noopener,noreferrer");
                      } catch {
                        toast.error("Could not open signed PDF");
                      }
                    }}
'@ + "`n") (@'
onClick={() =>
                        openAttachmentWindow(
                          async () => (await api.get(`/api/vendors/${vendor.id}/nda/signed-pdf`, { responseType: "blob" })).data,
                          "Signed-NDA.pdf",
                        )}
'@ + "`n") 1
Edit 'components\vendors\VendorNdaPanel.tsx' (@'
onClick={async () => {
                                  try {
                                    const res = await api.get(
                                      `/api/vendors/${vendor.id}/nda/attachments`,
                                      { params: { key: f.storageKey }, responseType: "blob" }
                                    );
                                    const url = URL.createObjectURL(res.data);
                                    window.open(url, "_blank", "noopener,noreferrer");
                                  } catch {
                                    toast.error("Could not open attachment");
                                  }
                                }}
'@ + "`n") (@'
onClick={() =>
                                    openAttachmentWindow(
                                      async () =>
                                        (await api.get(`/api/vendors/${vendor.id}/nda/attachments`, { params: { key: f.storageKey }, responseType: "blob" })).data,
                                      f.originalName || f.storageKey || "Attachment",
                                    )}
'@ + "`n") 1
Edit 'components\vendors\VendorNdaSubmissionAnswers.tsx' (@'
import React from "react";
'@ + "`n") (@'
import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React from "react";
'@ + "`n") 1
Edit 'components\vendors\VendorNdaSubmissionAnswers.tsx' (@'
  const openAttachment = async (storageKey: string) => {
    if (!vendorId) return;
    try {
      const res = await api.get(`/api/vendors/${vendorId}/nda/attachments`, {
        params: { key: storageKey },
        responseType: "blob",
      });
      const url = URL.createObjectURL(res.data);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Could not open attachment");
    }
  };
'@ + "`n") (@'
  const openAttachment = (storageKey: string) => {
    if (!vendorId) return;
    openAttachmentWindow(
      async () =>
        (await api.get(`/api/vendors/${vendorId}/nda/attachments`, { params: { key: storageKey }, responseType: "blob" })).data,
      storageKey.split("/").pop() || "Attachment",
    );
  };
'@ + "`n") 1
Edit 'components\vendors\VendorNdaSubmissionAnswers.tsx' (@'
onClick={() => void openAttachment(f.storageKey!)}
'@) (@'
onClick={() => openAttachment(f.storageKey!)}
'@) 2
Edit 'components\vendors\VendorNdaSubmissionAnswers.tsx' (@'
import toast from "react-hot-toast";
'@ + "`n") '' 1
Edit 'pages\vendors\VendorPreviewPage.tsx' (@'
import React, { useCallback, useEffect, useRef, useState } from "react";
'@ + "`n") (@'
import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useCallback, useEffect, useRef, useState } from "react";
'@ + "`n") 1
Edit 'pages\vendors\VendorPreviewPage.tsx' (@'
onClick={() => setViewer({ files, index: i })}
'@) (@'
onClick={() => openAttachmentWindow(file.url, file.name)}
'@) 1
Edit 'pages\vendors\VendorPreviewPage.tsx' (@'
setViewer({ files: [{ url, name }], index: 0 });
'@) (@'
openAttachmentWindow(url, name);
'@) 1
Edit 'pages\vendors\VendorPreviewPage.tsx' (@'
const link = (e.target as HTMLElement).closest?.("a[href]");
'@ + "`n") (@'
if (e.defaultPrevented) return;
    const link = (e.target as HTMLElement).closest?.("a[href]");
'@ + "`n") 1

# ===== Quotation =====
Edit 'pages\quotations\QuotationDocuments.tsx' (@'
import React, { useCallback, useRef, useState } from "react";
'@ + "`n") (@'
import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useCallback, useRef, useState } from "react";
'@ + "`n") 1
Edit 'pages\quotations\QuotationDocuments.tsx' (@'
  window.open(url, "_blank", "noopener,noreferrer");
'@ + "`n") (@'
  openAttachmentWindow(url, path.split("/").pop() || "Attachment");
'@ + "`n") 1
Edit 'pages\quotations\QuotationEmailScreen.tsx' (@'
import React, { useMemo, useRef, useState } from "react";
'@ + "`n") (@'
import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useMemo, useRef, useState } from "react";
'@ + "`n") 1
Edit 'pages\quotations\QuotationEmailScreen.tsx' (@'
  window.open(url, "_blank", "noopener,noreferrer");
'@ + "`n") (@'
  openAttachmentWindow(url, path.split("/").pop() || "Attachment");
'@ + "`n") 1
Edit 'pages\quotations\QuotationItemsCanvas.tsx' (@'
import { AppSelect } from "../../components/ui/app-combobox";
'@ + "`n") (@'
import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import { AppSelect } from "../../components/ui/app-combobox";
'@ + "`n") 1
Edit 'pages\quotations\QuotationItemsCanvas.tsx' (@'
window.open(lineDocument.startsWith("/") ? lineDocument : `/${lineDocument}`, "_blank")
'@) (@'
openAttachmentWindow(lineDocument.startsWith("/") ? lineDocument : `/${lineDocument}`, lineDocument.split("/").pop() || "Attachment")
'@) 1

# ===== Purchase Order =====
Edit 'pages\purchaseOrders\PurchaseOrderDocuments.tsx' (@'
import React, { useCallback, useRef, useState } from "react";
'@ + "`n") (@'
import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useCallback, useRef, useState } from "react";
'@ + "`n") 1
Edit 'pages\purchaseOrders\PurchaseOrderDocuments.tsx' (@'
  window.open(url, "_blank", "noopener,noreferrer");
'@ + "`n") (@'
  openAttachmentWindow(url, path.split("/").pop() || "Attachment");
'@ + "`n") 1
Edit 'pages\purchaseOrders\PurchaseOrderEmailScreen.tsx' (@'
import React, { useRef, useState } from "react";
'@ + "`n") (@'
import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useRef, useState } from "react";
'@ + "`n") 1
Edit 'pages\purchaseOrders\PurchaseOrderEmailScreen.tsx' (@'
const openPath = (path: string) => window.open(path.startsWith("/") ? path : `/${path}`, "_blank", "noopener,noreferrer");
'@) (@'
const openPath = (path: string, name: string) => openAttachmentWindow(path.startsWith("/") ? path : `/${path}`, name);
'@) 1
Edit 'pages\purchaseOrders\PurchaseOrderEmailScreen.tsx' (@'
onClick={() => window.open(URL.createObjectURL(customPdf), "_blank")}
'@) (@'
onClick={() => openAttachmentWindow(URL.createObjectURL(customPdf), customPdf.name)}
'@) 1
Edit 'pages\purchaseOrders\PurchaseOrderEmailScreen.tsx' (@'
openPath(`/api/purchase-order/${purchaseOrderId}/pdf`)
'@) (@'
openPath(`/api/purchase-order/${purchaseOrderId}/pdf`, autoPdfName)
'@) 1
Edit 'pages\purchaseOrders\PurchaseOrderEmailScreen.tsx' (@'
onClick={() => openPath(f.path)}
'@) (@'
onClick={() => openPath(f.path, label)}
'@) 1

# ===== Sales Order =====
Edit 'pages\salesOrders\SalesOrderEmailScreen.tsx' (@'
import React, { useMemo, useRef, useState } from "react";
'@ + "`n") (@'
import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useMemo, useRef, useState } from "react";
'@ + "`n") 1
Edit 'pages\salesOrders\SalesOrderEmailScreen.tsx' (@'
  window.open(url, "_blank", "noopener,noreferrer");
'@ + "`n") (@'
  openAttachmentWindow(url, path.split("/").pop() || "Attachment");
'@ + "`n") 1

# ===== RFQ =====
Edit 'pages\rfqs\RfqForm.tsx' (@'
import { PageSkeleton } from "@/components/ui/PageSkeleton";
'@ + "`n") (@'
import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
'@ + "`n") 1
Edit 'pages\rfqs\RfqForm.tsx' (@'
window.open(
                                    f.path.startsWith("/") ? f.path : `/${f.path}`,
                                    "_blank",
                                    "noopener,noreferrer"
                                  )
'@) (@'
openAttachmentWindow(f.path.startsWith("/") ? f.path : `/${f.path}`, f.name || f.path.split("/").pop() || "Attachment")
'@) 1
Edit 'pages\rfqs\RfqForm.tsx' (@'
window.open(
                                        f.path.startsWith("/") ? f.path : `/${f.path}`,
                                        "_blank",
                                        "noopener,noreferrer"
                                      )
'@) (@'
openAttachmentWindow(f.path.startsWith("/") ? f.path : `/${f.path}`, f.name || f.path.split("/").pop() || "Attachment")
'@) 1

# ===== App start (upload links) =====
Edit 'main.tsx' (@'
import { initNumberInputWheelGuard } from './lib/numberInputWheelGuard'
'@ + "`n") (@'
import { initNumberInputWheelGuard } from './lib/numberInputWheelGuard'
import { installAttachmentLinkHandler } from './lib/openAttachmentWindow'
'@ + "`n") 1
Edit 'main.tsx' (@'
initNumberInputWheelGuard()
'@ + "`n") (@'
initNumberInputWheelGuard()
installAttachmentLinkHandler()
'@ + "`n") 1

# ===== Build fix: EmployeeAttendancePage mein PageSkeleton do baar import tha =====
$emp = 'pages\employees\EmployeeAttendancePage.tsx'
$empPath = Join-Path $src $emp
if (Test-Path $empPath) {
  $t = [IO.File]::ReadAllText($empPath)
  $dup = 'import { PageSkeleton } from "../../components/ui/Skeleton";'
  if ($t.Contains('from "@/components/ui/PageSkeleton"') -and $t.Contains($dup)) {
    Edit $emp ($dup + "`n") ''
  }
}

# ===== Write (sirf tab jab sab match ho) =====
if ($errors.Count) {
  Write-Host 'Koi file change nahi hui. Code match nahi hua:' -ForegroundColor Red
  $errors | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
  exit 1
}

$helperCode = @'
const LEVELS = [50, 75, 100, 125, 150];

const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  svg: "image/svg+xml",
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

const extOf = (value: string) => value.split(/[?#]/)[0].split(".").pop()?.toLowerCase() ?? "";

/** source: file ka URL, ya function jo Blob laye (protected API ke liye). */
export function openAttachmentWindow(source: string | (() => Promise<Blob>), name: string) {
  const url = typeof source === "string" ? source : "";
  // Bahar ki site wali file CORS ki wajah se fetch nahi hoti, seedha tab kholo
  if (/^https?:/i.test(url) && new URL(url).origin !== window.location.origin) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  const width = Math.round(window.outerWidth * 0.85);
  const height = Math.round(window.outerHeight * 0.9);
  const left = window.screenX + Math.round((window.outerWidth - width) / 2);
  const top = window.screenY + Math.round((window.outerHeight - height) / 2);
  // Click ke foran baad kholna zaroori hai, warna popup blocker rok deta hai
  const popup = window.open("", "_blank", `popup,width=${width},height=${height},left=${left},top=${top}`);
  if (!popup) {
    if (url) window.open(url, "_blank");
    else window.alert("Popup blocked hai. Browser mein popups allow karein.");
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

  let type: string | undefined = TYPES[extOf(name)] ?? TYPES[extOf(url)];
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

  const load =
    typeof source === "string"
      ? fetch(source, { credentials: "include" }).then((r) => {
          // text/html ka matlab file nahi mili (app ka index page aa gaya)
          if (!r.ok || r.headers.get("content-type")?.includes("text/html")) throw new Error(String(r.status));
          return r.blob();
        })
      : source();

  load
    .then((blob) => {
      if (popup.closed) return;
      if (!type && Object.values(TYPES).includes(blob.type)) type = blob.type;
      const makeUrl = (popup as Window & typeof globalThis).URL;
      blobUrl = makeUrl.createObjectURL(type ? new Blob([blob], { type }) : blob);
      download.href = blobUrl;
      const ext = Object.keys(TYPES).find((key) => TYPES[key] === type);
      download.download = !ext || TYPES[extOf(name)] ? name : `${name}.${ext}`;
      render();
    })
    .catch(() => {
      main.textContent = "";
      add(main, "p", "File load nahi ho saki.");
    });
}

/** target="_blank" wale upload links bhi isi window mein kholta hai. */
export function installAttachmentLinkHandler() {
  document.addEventListener(
    "click",
    (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const link = (e.target as Element | null)?.closest?.('a[target="_blank"]');
      const href = link?.getAttribute("href") ?? "";
      if (!link || link.hasAttribute("download") || !/(^|\/)uploads\//.test(href)) return;
      e.preventDefault();
      const file = href.split(/[?#]/)[0].split("/").pop() || "Attachment";
      openAttachmentWindow(href, file);
    },
    true,
  );
}
'@

[IO.File]::WriteAllText($helper, (LF $helperCode) + "`n", $utf8)
Write-Host 'Naya: lib\openAttachmentWindow.ts'

$old = Join-Path $src 'components\goodsReceived\openAttachmentWindow.ts'
[IO.File]::WriteAllText($old, "export { openAttachmentWindow } from `"../../lib/openAttachmentWindow`";`n", $utf8)
Write-Host 'Updated: components\goodsReceived\openAttachmentWindow.ts'

foreach ($file in $files.Keys) {
  $text = $files[$file]
  if ($crlf[$file]) { $text = $text.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText((Join-Path $src $file), $text, $utf8)
  Write-Host "Updated: $file"
}
Write-Host 'Done. Browser mein Ctrl+F5 karein.' -ForegroundColor Green