import React from "react";
import { Clock, Loader2 } from "lucide-react";
import basicInfoIcon from "../../assets/inventory/basic-info.svg";
import type { CatalogItem } from "../../types/item.types";
import {
  inv2FieldSelectClass,
  inv2SectionCardClass,
  inv2SectionCardHeaderClass,
} from "../../pages/inventory-v2/inventoryV2Ui";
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

const fieldRadius = "rounded-[12px]";
const inputClass = `w-full border border-[#E4E4E2] ${fieldRadius} px-4 py-2.5 text-sm text-[#1F192F] bg-white focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none transition-colors min-h-[47px]`;
const selectClass = inv2FieldSelectClass;
const textareaClass = `w-full border border-[#E4E4E2] ${fieldRadius} px-4 py-3 text-sm text-[#1F192F] bg-white focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none transition-colors resize-none`;
const labelClass = "block text-[13px] font-semibold text-[#1F192F] mb-1.5";
const logInputClass = `${inputClass} !bg-[#EBEBEB] !border-[#E4E4E4] border-[1.5px] cursor-default focus:ring-0 focus:border-[#E4E4E4]`;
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
    <section className={inv2SectionCardClass}>
      <header className={`${inv2SectionCardHeaderClass} gap-4`}>
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 rounded-full bg-[#F4D5D5] flex items-center justify-center shrink-0"
            aria-hidden
          >
            <img src={basicInfoIcon} alt="" className="w-[22px] h-[22px]" />
          </div>
          <div>
            <h2 className="text-[15px] font-bold text-[#1F192F] leading-tight">Basic Info</h2>
            <p className="text-[12px] text-[#6B7280] mt-0.5">Basic details and information</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <button type="button" onClick={onGenerateQr} className="item-qr-btn">
            {qrGenerated ? "Refresh QR Code" : "Generate QR Code"}
          </button>
          {qrGenerated && (
            <button type="button" onClick={onPrintQr} className="item-qr-btn secondary">
              Print QR Code
            </button>
          )}
          {hasChanges && (
            <>
              <button
                type="button"
                onClick={onCancel}
                disabled={isSaving}
                className="px-4 py-2 text-sm font-semibold text-gray-600 border border-[#E6E4E2] rounded-full hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onSave}
                disabled={isSaving}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#A00000] hover:bg-[#8A0000] rounded-full inline-flex items-center gap-2"
              >
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save changes
              </button>
            </>
          )}
        </div>
      </header>

      <div className="p-5 sm:p-6">
        <div className="flex flex-col xl:flex-row gap-5 xl:gap-6">
          <div className="flex flex-col items-center gap-2 shrink-0 w-[120px] mx-auto xl:mx-0 text-center">
            <div
              className="w-[120px] h-[120px] rounded-full border border-[#A00000] bg-[#FAFAFA] overflow-hidden flex items-center justify-center relative"
            >
              {preview?.variant === "image" ? (
                <AuthenticatedImagePreview
                  url={preview.path}
                  title={formData.itemName || "Cover"}
                  fit="cover"
                  className="w-full h-full"
                />
              ) : preview?.variant === "pdf" ? (
                <PdfThumbnail url={preview.path} height={120} className="w-full h-full object-contain" />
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
            <label className="cursor-pointer w-full flex justify-center">
              <span className="text-[12px] font-semibold text-[#A00000] hover:underline text-center">
                {uploadingImage ? "Uploading…" : "Change image"}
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
                className="text-[11px] font-semibold text-[#727272] hover:text-[#A00000] w-full text-center"
              >
                Remove cover
              </button>
            )}
            {qrGenerated && (
              <div className="item-qr-card mt-2" id="itemQrCard">
                <div className="item-qr-code" ref={qrCodeRef} />
                <div className="font-semibold text-[#1F192F] text-sm mb-1 text-center">Item QR Code</div>
                <div className="text-xs text-gray-500 text-center max-w-[160px]">
                  Scan the QR code to open the details of this item.
                </div>
                <div className="mt-2.5 flex items-center justify-center gap-1.5 text-[11px] text-gray-500 bg-gray-50 px-2.5 py-1 rounded-full border border-gray-100">
                  <Clock className="w-3 h-3 text-gray-400 shrink-0" />
                  <span>
                    Auto-refreshes in{" "}
                    <strong className="text-gray-700 font-mono">{formatCountdown(secondsLeft)}</strong>
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-5 content-start">
            <div>
              <label className={labelClass}>
                Item Name <span className="text-[#A00000]">*</span>
              </label>
              <input
                type="text"
                name="itemName"
                value={formData.itemName}
                readOnly
                className={logInputClass}
              />
            </div>
            <div>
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

            <div>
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
            <div>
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

            <div>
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
            </div>
            <div>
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
            </div>

            <div>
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
            <div>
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
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass}>Internal Item Notes</label>
              <textarea
                name="description"
                value={formData.description}
                onChange={onChange}
                rows={8}
                className={`${textareaClass} min-h-[212px]`}
                placeholder="Add Internal Notes"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
