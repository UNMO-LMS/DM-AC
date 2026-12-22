# change3.ps1 - Items 2 > Details tab: Create/Edit Quotation wali typography. Sirf frontend.
# Code2 folder se chalayein:  powershell -ExecutionPolicy Bypass -File .\change3.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { Write-Host 'ERROR: Ye script Code2 folder se chalayein.' -ForegroundColor Red; exit 1 }

$rel  = 'frontend\src\components\items\ItemsCatalogDetailsSummarySection.tsx'
$file = Join-Path $root $rel
if (-not (Test-Path $file)) { Write-Host "ERROR: File nahi mili: $rel" -ForegroundColor Red; exit 1 }

function Get-TextHash([string]$t) {
  $sha = [Security.Cryptography.SHA256]::Create()
  $bytes = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($t))
  return ([BitConverter]::ToString($bytes) -replace '-', '').ToLower()
}

$oldHashes = @(
  '269578da73e416943f34f842dfb9062ad7ba17b70eed0aec939c64fde49a3e21',  # asal file
  'e61ef6cf1124126194e5b9132e14afff53dfa1ba2d0ee41b4b245b00e53b868e'   # change2 ke baad
)
$newHash = '5e6cb0497c07424d36743a3f7c1caa7569bbda6c2f446c32fec915292c0fe475'

$raw  = [IO.File]::ReadAllText($file)
$crlf = $raw.Contains("`r`n")
$text = $raw.Replace("`r`n", "`n")
$current = Get-TextHash $text

if ($current -eq $newHash) { Write-Host 'Ye change pehle se laga hua hai.' -ForegroundColor Yellow; exit 0 }
if ($oldHashes -notcontains $current) {
  Write-Host 'ERROR: File ka code GitHub wale code se mukhtalif hai. Kuch bhi change nahi kiya.' -ForegroundColor Red
  exit 1
}

$new = @'
import React from "react";
import { ChevronDown, Clock, Loader2 } from "lucide-react";
import basicInfoIcon from "../../assets/inventory/basic-info.svg";
import type { CatalogItem } from "../../types/item.types";
import { AuthenticatedImagePreview } from "../shared/AuthenticatedImagePreview";
import { AttachmentPreview } from "../shared/AttachmentPreview";
import { PdfThumbnail } from "../shared/PdfThumbnail";
import { resolveItemSummaryPreview, isCatalogPhotoCoverPath } from "../../lib/itemDetailUtils";
import type { QuotationFile } from "../../pages/quotations/QuotationDocuments";

export type ItemsCatalogSummaryForm = {
  itemName: string;
  itemTitle: string;
  itemSubtitle: string;
  location: string;
  description: string;
  item_type: string;
  tags: string;
  minStockOnHand: string;
  unit_of_measure: string;
};

type Props = {
  item: CatalogItem;
  formData: ItemsCatalogSummaryForm;
  files: QuotationFile[];
  itemImage: string | null;
  uploadingImage: boolean;
  isSaving: boolean;
  hasChanges: boolean;
  qrGenerated: boolean;
  secondsLeft: number;
  qrCodeRef: React.RefObject<HTMLDivElement | null>;
  formatCountdown: (totalSec: number) => string;
  itemTypeOptions: readonly string[];
  onGenerateQr: () => void;
  onPrintQr: () => void;
  onSave: () => void;
  onCancel: () => void;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void;
  onItemTypeChange: (nextType: string) => void;
  onImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveImage: () => void;
};

/* Same type scale as Create / Edit Quotation: label inside the box (11px / 500), value 14px / 400, Inter. */
const controlClass =
  "block w-full rounded-[6px] border border-[#CBD5E1] bg-white px-3.5 text-[14px] leading-[22px] font-normal text-[#0F172A] outline-none transition-[border-color,box-shadow,background-color] placeholder:font-light placeholder:text-[#64748B] hover:border-[rgba(160,0,0,0.55)] hover:bg-[#FFFAFA] focus:border-[#A00000] focus:bg-white focus:shadow-[0_0_0_3px_rgba(160,0,0,0.12)]";
const inputClass = `${controlClass} !h-[50px] !min-h-0 !pt-[21px] !pb-[7px]`;
const selectClass = `${inputClass} appearance-none !pr-10 cursor-pointer`;
const textareaClass = `${controlClass} min-h-[140px] resize-y pt-[26px] pb-3`;
const logInputClass = `${inputClass} !bg-[#F1F5F9] !border-[#CBD5E1] !shadow-none cursor-default`;
const labelClass =
  "pointer-events-none absolute left-[15px] top-[8px] z-[1] text-[11px] leading-[13px] font-medium text-[#64748B]";
const chevronClass = "pointer-events-none absolute right-3.5 top-[18px] w-3.5 h-3.5 text-[#64748B]";
const headerBtnClass = "item-qr-btn !h-9 !px-4 !text-[13px] !rounded-[6px] justify-center whitespace-nowrap";

function tagSelectValue(tags: string): string {
  const first = tags.split(",")[0]?.trim() || "";
  return ["Material", "Tools", "Other"].includes(first) ? first : first ? "Other" : "";
}

export const ItemsCatalogDetailsSummarySection: React.FC<Props> = ({
  item,
  formData,
  files,
  itemImage,
  uploadingImage,
  isSaving,
  hasChanges,
  qrGenerated,
  secondsLeft,
  qrCodeRef,
  formatCountdown,
  itemTypeOptions,
  onGenerateQr,
  onPrintQr,
  onSave,
  onCancel,
  onChange,
  onItemTypeChange,
  onImageUpload,
  onRemoveImage,
}) => {
  const preview = resolveItemSummaryPreview({
    itemImage,
    documentFiles: files,
    item,
  });

  return (
    <section
      className="rounded-[10px] border border-[#CBD5E1] bg-white overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.05),0_4px_16px_rgba(15,23,42,0.04)]"
      style={{ fontFamily: "Inter, sans-serif" }}
    >
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-3.5 py-2.5 border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)]">
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-full bg-[#F4D5D5] flex items-center justify-center shrink-0"
            aria-hidden
          >
            <img src={basicInfoIcon} alt="" className="w-[18px] h-[18px]" />
          </div>
          <div>
            <h2 className="text-[16px] leading-6 font-semibold text-[#0F172A]">Basic Info</h2>
            <p className="text-[11px] leading-[13px] font-medium text-[#64748B]">Basic details and information</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onGenerateQr} className={headerBtnClass}>
            {qrGenerated ? "Refresh QR Code" : "Generate QR Code"}
          </button>
          {qrGenerated && (
            <button type="button" onClick={onPrintQr} className={`${headerBtnClass} secondary`}>
              Print QR Code
            </button>
          )}
          {hasChanges && (
            <>
              <button
                type="button"
                onClick={onCancel}
                disabled={isSaving}
                className="h-9 px-4 text-[13px] font-semibold text-gray-600 border border-[#CBD5E1] bg-white rounded-[6px] hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onSave}
                disabled={isSaving}
                className="h-9 px-4 text-[13px] font-semibold text-white bg-[#A00000] hover:bg-[#8A0000] rounded-[6px] inline-flex items-center gap-2"
              >
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save changes
              </button>
            </>
          )}
        </div>
      </header>

      <div className="p-3.5 sm:p-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-start gap-4">
          <aside className="flex flex-col items-center shrink-0 w-full max-w-[232px] mx-auto lg:mx-0 rounded-[10px] border border-[#CBD5E1] bg-white p-3.5 text-center">
            <div
              className="w-[152px] h-[152px] shrink-0 rounded-2xl border border-[#E4E4E2] bg-[#FAFAFA] overflow-hidden flex items-center justify-center relative"
            >
              {preview?.variant === "image" ? (
                <AuthenticatedImagePreview
                  url={preview.path}
                  title={formData.itemName || "Cover"}
                  fit="cover"
                  compact
                  className="w-full h-full"
                />
              ) : preview?.variant === "pdf" ? (
                <PdfThumbnail url={preview.path} height={150} className="w-full h-full object-contain" />
              ) : preview?.variant === "file" ? (
                <AttachmentPreview
                  path={preview.path}
                  name={preview.name}
                  showName={false}
                  showHoverPreview={false}
                  thumbnailClassName="w-full h-full object-cover"
                />
              ) : (
                <span className="text-xl font-bold text-[#9CA3AF]">
                  {(formData.itemName || "IN").replace(/\s+/g, "").slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <label className="cursor-pointer w-full flex justify-center mt-3">
              <span className="inline-flex h-8 items-center rounded-full border border-[#E4E4E2] px-4 text-[12.5px] font-semibold text-[#A00000] hover:bg-[#FDF2F2]">
                {uploadingImage ? "Uploading..." : "Change image"}
              </span>
              <input
                type="file"
                className="hidden"
                onChange={onImageUpload}
                disabled={uploadingImage}
              />
            </label>
            {itemImage && isCatalogPhotoCoverPath(itemImage) && (
              <button
                type="button"
                onClick={onRemoveImage}
                className="mt-2 text-[12px] font-semibold text-[#727272] hover:text-[#A00000] w-full text-center"
              >
                Remove cover
              </button>
            )}
            {qrGenerated && (
              <div className="w-full mt-4 pt-4 border-t border-[#EDEDEB] flex flex-col items-center" id="itemQrCard">
                <div className="item-qr-code !mb-3 rounded-xl overflow-hidden" ref={qrCodeRef} />
                <div className="text-[13px] leading-[18px] font-semibold text-[#0F172A]">Item QR Code</div>
                <p className="mt-1 text-[11px] leading-4 text-[#64748B] max-w-[180px]">
                  Scan the QR code to open the details of this item.
                </p>
                <div className="mt-3 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#F4F4F3] px-3 py-1.5 text-[11px] font-medium text-[#475569]">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Auto-refreshes in{" "}
                    <strong className="text-[#1F192F] tabular-nums">{formatCountdown(secondsLeft)}</strong>
                  </span>
                </div>
              </div>
            )}
          </aside>

          <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-3.5 content-start">
            <div className="relative">
              <label className={labelClass}>
                Item Name <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="text"
                name="itemName"
                value={formData.itemName}
                readOnly
                className={logInputClass}
              />
            </div>
            <div className="relative">
              <label className={labelClass}>Item Subtitle</label>
              <input
                type="text"
                name="itemSubtitle"
                value={formData.itemSubtitle}
                onChange={onChange}
                className={inputClass}
                placeholder="Subtitle"
              />
            </div>
            <div className="relative">
              <label className={labelClass}>Supplementary Information</label>
              <input
                type="text"
                name="itemTitle"
                value={formData.itemTitle}
                onChange={onChange}
                className={inputClass}
                placeholder="Add supplementary information"
              />
            </div>
            <div className="relative">
              <label className={labelClass}>Location</label>
              <input
                type="text"
                name="location"
                value={formData.location}
                onChange={onChange}
                className={inputClass}
                placeholder="Storage location"
              />
            </div>
            <div className="relative">
              <label className={labelClass}>Item Type</label>
              <select
                name="item_type"
                value={formData.item_type}
                onChange={(e) => onItemTypeChange(e.target.value)}
                className={selectClass}
              >
                {itemTypeOptions.map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
              <ChevronDown className={chevronClass} aria-hidden />
            </div>
            <div className="relative">
              <label className={labelClass}>Tag</label>
              <select
                name="tags"
                value={tagSelectValue(formData.tags)}
                onChange={onChange}
                className={selectClass}
              >
                <option value="">Select tag</option>
                {["Material", "Tools", "Other"].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <ChevronDown className={chevronClass} aria-hidden />
            </div>
            <div className="relative">
              <label className={labelClass}>Min Stock on Hand</label>
              <input
                type="number"
                name="minStockOnHand"
                value={formData.minStockOnHand}
                onChange={onChange}
                className={inputClass}
                min={0}
              />
            </div>
            <div className="relative">
              <label className={labelClass}>UoM</label>
              <select
                name="unit_of_measure"
                value={formData.unit_of_measure}
                onChange={onChange}
                className={selectClass}
              >
                <option value="">Select UoM</option>
                {["Pieces", "Kg", "Meter", "Liter", "Foot", "Each"].map((unit) => (
                  <option key={unit} value={unit}>{unit}</option>
                ))}
              </select>
              <ChevronDown className={chevronClass} aria-hidden />
            </div>
            <div className="relative sm:col-span-2">
              <label className={labelClass}>Internal Item Notes</label>
              <textarea
                name="description"
                value={formData.description}
                onChange={onChange}
                rows={5}
                className={textareaClass}
                placeholder="Add Internal Notes"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
'@

$new = $new.Replace("`r`n", "`n") + "`n"
if ((Get-TextHash $new) -ne $newHash) { Write-Host 'ERROR: Script file kharab hai, dobara download karein. Kuch change nahi kiya.' -ForegroundColor Red; exit 1 }
if ($crlf) { $new = $new.Replace("`n", "`r`n") }
[IO.File]::WriteAllText($file, $new, (New-Object System.Text.UTF8Encoding($false)))

Write-Host "Updated: $rel" -ForegroundColor Green
Write-Host 'Ab browser mein Ctrl+F5 karein.' -ForegroundColor Green