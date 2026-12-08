import React from "react";
import { Clock, Loader2 } from "lucide-react";
import basicInfoIcon from "../../../assets/inventory/basic-info.svg";
import {
  INVENTORY_CATEGORIES,
  ITEM_TYPES_INVENTORY,
  RAW_MATERIAL_FORMS,
  TOOLING_SUBTYPES,
  type CatalogItem,
} from "../../../types/item.types";
import type { QuotationFile } from "../../../pages/quotations/QuotationDocuments";
import {
  inv2FieldSelectClass,
  inv2LockedSelectClass,
  inv2SectionCardClass,
  inv2SectionCardHeaderClass,
} from "../inventoryV2Ui";
import { buildRawMaterialCatalogName } from "../../../lib/rawMaterialCatalogName";

export type InventoryV2SummaryForm = {
  itemName: string;
  itemTitle: string;
  itemSubtitle: string;
  location: string;
  revision: string;
  description: string;
  item_type: string;
  inventory_category: string;
  material_form: string;
  material_grade: string;
  outer_diameter: string;
  inner_diameter: string;
  stock_length: string;
  section_profile: string;
  thickness: string;
  width: string;
  length: string;
  height: string;
  ageYears: string;
  tool_id?: string;
  tooling_subtype?: string;
  tooling_regrindable?: string;
  inventory_group?: string;
  consumables_reorderable?: string;
  unit_of_measure?: string;
};

type Props = {
  item: CatalogItem;
  formData: InventoryV2SummaryForm;
  files: QuotationFile[];
  itemImage: string | null;
  uploadingImage: boolean;
  isSaving: boolean;
  hasChanges: boolean;
  qrGenerated: boolean;
  secondsLeft: number;
  qrCodeRef: React.RefObject<HTMLDivElement | null>;
  formatCountdown: (totalSec: number) => string;
  onGenerateQr: () => void;
  onPrintQr: () => void;
  onSave: () => void;
  onCancel: () => void;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void;
  onCategoryChange: (value: string) => void;
  onItemTypeChange: (nextType: string) => void;
  onImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveImage: () => void;
  isInventoryCategorized: boolean;
  isAssemblies: boolean;
  isBuyType: boolean;
  isConsumables: boolean;
  isTooling: boolean;
  isRawMaterial: boolean;
  isV2GroupParent: boolean;
  /** Size rows inherit cover from the material group parent. */
  mediaReadOnly?: boolean;
  /** Custom group label when inventory_group is Other. */
  consumablesGroupOther?: string;
  quantityOnHand?: number;
  /** Grade hub: show grade only (not "EN8 Round Bar"). */
  gradeHubTitle?: string | null;
};

const fieldRadius = "rounded-[12px]";
const inputClass = `w-full border border-[#E4E4E2] ${fieldRadius} px-4 py-2.5 text-sm text-[#1F192F] bg-white focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none transition-colors min-h-[47px]`;
const selectClass = inv2FieldSelectClass;
const textareaClass = `w-full border border-[#E4E4E2] ${fieldRadius} px-4 py-3 text-sm text-[#1F192F] bg-white focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none transition-colors resize-none`;
const labelClass = "block text-[13px] font-semibold text-[#1F192F] mb-1.5";

const logInputClass = `${inputClass} !bg-[#EBEBEB] !border-[#E4E4E4] border-[1.5px] cursor-default focus:ring-0 focus:border-[#E4E4E4]`;
const logSelectClass = inv2LockedSelectClass;

function materialFormLabel(form: string): string {
  if (form === "Block") return "Billet";
  return form;
}

export const InventoryV2DetailsSummarySection: React.FC<Props> = (props) => {
  const {
    item,
    formData,
    isSaving,
    hasChanges,
    qrGenerated,
    secondsLeft,
    qrCodeRef,
    formatCountdown,
    onGenerateQr,
    onPrintQr,
    onSave,
    onCancel,
    onChange,
    onCategoryChange,
    onItemTypeChange,
    isAssemblies,
    isBuyType,
    isConsumables,
    isTooling,
    isRawMaterial,
    consumablesGroupOther = "",
    quantityOnHand = 0,
    gradeHubTitle = null,
  } = props;

  const displayTitle =
    gradeHubTitle?.trim() ||
    (isRawMaterial
      ? buildRawMaterialCatalogName(
          formData.material_grade,
          formData.material_form,
          formData.itemName
        )
      : formData.itemName);

  const rawIdentityLocked = isRawMaterial;
  /** Match raw material: all Inventory v2 tooling rows use locked identity fields on detail. */
  const toolingIdentityLocked = isTooling;
  const consumablesIdentityLocked = isConsumables;
  const assembliesIdentityLocked = isAssemblies;
  const categoryIdentityLocked =
    rawIdentityLocked ||
    toolingIdentityLocked ||
    consumablesIdentityLocked ||
    assembliesIdentityLocked;
  const consumablesGroupLabel = (() => {
    const stored = String(item.inventory_group || "").trim();
    const select = String(formData.inventory_group || "").trim();
    if (select === "Other") {
      const custom = consumablesGroupOther.trim() || stored;
      return custom || "—";
    }
    if (select) return select;
    return stored || "—";
  })();
  const consumablesReorderLabel =
    formData.consumables_reorderable === "true" || item.consumables_reorderable
      ? "Yes"
      : formData.consumables_reorderable === "false" || item.consumables_reorderable === false
        ? "No"
        : "—";
  const onHandUnit = String(formData.unit_of_measure || item.unit_of_measure || "Pieces").trim();
  const toolingSubtypeLabel = (() => {
    const s = String(formData.tooling_subtype || item.tooling_subtype || "").trim();
    if (!s) return "—";
    if (s === "Other") return "—";
    if (TOOLING_SUBTYPES.includes(s as (typeof TOOLING_SUBTYPES)[number])) return s;
    return s;
  })();
  const toolingRegrindLabel =
    formData.tooling_regrindable === "true" || item.tooling_regrindable
      ? "Yes"
      : formData.tooling_regrindable === "false" || item.tooling_regrindable === false
        ? "No"
        : "—";
  const toolingIdDisplay = String(formData.tool_id || item.tool_id || "").trim() || "—";

  const avatarInitials = (displayTitle || "IN").replace(/\s+/g, "").slice(0, 2).toUpperCase();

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
        <div className="flex flex-col xl:flex-row gap-8 xl:gap-10">
          <div className="flex flex-col items-center gap-3 shrink-0 mx-auto xl:mx-0">
            <div
              className="w-[120px] h-[120px] rounded-full border border-[#E8E8E8] bg-[#FAFAFA] overflow-hidden flex items-center justify-center select-none"
              aria-hidden
            >
              <span className="text-xl font-bold text-[#9CA3AF]">{avatarInitials}</span>
            </div>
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
              {isRawMaterial ? (
                <>
                  <div>
                    <label className={labelClass}>
                      Material Grade <span className="text-[#A00000]">*</span>
                    </label>
                    <input
                      type="text"
                      name="material_grade"
                      value={formData.material_grade}
                      onChange={onChange}
                      readOnly
                      className={logInputClass}
                      placeholder="e.g. EN8"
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
                      placeholder="e.g. Ø88.9mm × 25mm billet"
                    />
                  </div>
                </>
              ) : isTooling ? (
                <>
                  <div>
                    <label className={labelClass}>
                      Inventory Name <span className="text-[#A00000]">*</span>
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
                    />
                  </div>
                  <div>
                    <label className={labelClass}>
                      Tool ID <span className="text-[#A00000]">*</span>
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={toolingIdDisplay}
                      className={logInputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>
                      Sub-type <span className="text-[#A00000]">*</span>
                    </label>
                    <input type="text" readOnly value={toolingSubtypeLabel} className={logInputClass} />
                  </div>
                  <div>
                    <label className={labelClass}>
                      Reusable <span className="text-[#A00000]">*</span>
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={toolingRegrindLabel}
                      className={logInputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Item Type</label>
                    <select
                      name="item_type"
                      value={formData.item_type}
                      onChange={(e) => onItemTypeChange(e.target.value)}
                      disabled={isAssemblies || categoryIdentityLocked}
                      className={categoryIdentityLocked ? logSelectClass : selectClass}
                    >
                      {ITEM_TYPES_INVENTORY.map((type) => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                    </select>
                  </div>
                </>
              ) : isConsumables ? (
                <>
                  <div>
                    <label className={labelClass}>
                      Inventory Name <span className="text-[#A00000]">*</span>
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
                    />
                  </div>
                  <div>
                    <label className={labelClass}>
                      Group <span className="text-[#A00000]">*</span>
                    </label>
                    <input type="text" readOnly value={consumablesGroupLabel} className={logInputClass} />
                  </div>
                  <div>
                    <label className={labelClass}>
                      Reorder? <span className="text-[#A00000]">*</span>
                    </label>
                    <input type="text" readOnly value={consumablesReorderLabel} className={logInputClass} />
                  </div>
                  <div>
                    <label className={labelClass}>
                      On Hand <span className="text-[#A00000]">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        readOnly
                        value={String(quantityOnHand)}
                        className={`${logInputClass} pr-16`}
                        aria-label="Quantity on hand"
                      />
                      <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-[#6B7280]">
                        {onHandUnit}
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className={labelClass}>Item Type</label>
                    <select
                      name="item_type"
                      value={formData.item_type}
                      onChange={(e) => onItemTypeChange(e.target.value)}
                      disabled={isAssemblies || categoryIdentityLocked}
                      className={categoryIdentityLocked ? logSelectClass : selectClass}
                    >
                      {ITEM_TYPES_INVENTORY.map((type) => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                    </select>
                  </div>
                </>
              ) : isAssemblies ? (
                <>
                  <div>
                    <label className={labelClass}>
                      Inventory Name <span className="text-[#A00000]">*</span>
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
                    />
                  </div>
                  <div>
                    <label className={labelClass}>
                      On Hand <span className="text-[#A00000]">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        readOnly
                        value={String(quantityOnHand)}
                        className={`${logInputClass} pr-16`}
                        aria-label="Quantity on hand"
                      />
                      <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-[#6B7280]">
                        {onHandUnit}
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className={labelClass}>Item Type</label>
                    <select
                      name="item_type"
                      value={formData.item_type}
                      onChange={(e) => onItemTypeChange(e.target.value)}
                      disabled
                      className={logSelectClass}
                    >
                      {ITEM_TYPES_INVENTORY.map((type) => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>
                      Inventory Name <span className="text-[#A00000]">*</span>
                    </label>
                    <input
                      type="text"
                      name="itemName"
                      value={formData.itemName}
                      onChange={onChange}
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Item Subtitle</label>
                    <input
                      type="text"
                      name="itemSubtitle"
                      value={formData.itemSubtitle}
                      onChange={onChange}
                      className={inputClass}
                    />
                  </div>
                </>
              )}

              {!isTooling && !isConsumables && !isAssemblies && !isRawMaterial && (
                <div>
                  <label className={labelClass}>Item Type</label>
                  <select
                    name="item_type"
                    value={formData.item_type}
                    onChange={(e) => onItemTypeChange(e.target.value)}
                    disabled={isAssemblies || categoryIdentityLocked}
                    className={categoryIdentityLocked ? logSelectClass : selectClass}
                  >
                    {ITEM_TYPES_INVENTORY.map((type) => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                </div>
              )}

              {isRawMaterial && !gradeHubTitle && (
                <div>
                  <label className={labelClass}>
                    Material Form <span className="text-[#A00000]">*</span>
                  </label>
                  <select
                    name="material_form"
                    value={formData.material_form}
                    onChange={onChange}
                    disabled={rawIdentityLocked}
                    className={rawIdentityLocked ? logSelectClass : selectClass}
                  >
                    <option value="">Select material form</option>
                    {RAW_MATERIAL_FORMS.map((f) => (
                      <option key={f} value={f}>{materialFormLabel(f)}</option>
                    ))}
                  </select>
                </div>
              )}

              {isBuyType && isRawMaterial && (
                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-5">
                  <div>
                    <label className={labelClass}>Category</label>
                    <select
                      name="inventory_category"
                      value={formData.inventory_category}
                      onChange={(e) => onCategoryChange(e.target.value)}
                      disabled={categoryIdentityLocked}
                      className={categoryIdentityLocked ? logSelectClass : selectClass}
                    >
                      <option value="">Select category</option>
                      {INVENTORY_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Item Type</label>
                    <select
                      name="item_type"
                      value={formData.item_type}
                      onChange={(e) => onItemTypeChange(e.target.value)}
                      disabled={categoryIdentityLocked}
                      className={categoryIdentityLocked ? logSelectClass : selectClass}
                    >
                      {ITEM_TYPES_INVENTORY.map((type) => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Warehouse</label>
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
                    <label className={labelClass}>Revision</label>
                    <input
                      type="text"
                      name="revision"
                      value={formData.revision}
                      onChange={onChange}
                      className={inputClass}
                      placeholder="Revision"
                    />
                  </div>
                </div>
              )}

              {isBuyType && !isRawMaterial && (
                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-5">
                  <div>
                    <label className={labelClass}>Category</label>
                    <select
                      name="inventory_category"
                      value={formData.inventory_category}
                      onChange={(e) => onCategoryChange(e.target.value)}
                      disabled={categoryIdentityLocked}
                      className={categoryIdentityLocked ? logSelectClass : selectClass}
                    >
                      <option value="">Select category</option>
                      {INVENTORY_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Warehouse</label>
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
                    <label className={labelClass}>Revision</label>
                    <input
                      type="text"
                      name="revision"
                      value={formData.revision}
                      onChange={onChange}
                      className={inputClass}
                      placeholder="Revision"
                    />
                  </div>
                </div>
              )}

              <div className="sm:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
                <div className="space-y-5">
                  <div>
                    <label className={labelClass}>Age</label>
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        step={1}
                        name="ageYears"
                        value={formData.ageYears}
                        onChange={onChange}
                        className={`${inputClass} pr-[4.5rem]`}
                      />
                      <span
                        className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-[#6B7280]"
                      >
                        Years
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className={labelClass}>Supplementary Information</label>
                    <textarea
                      name="itemTitle"
                      value={formData.itemTitle}
                      onChange={onChange}
                      rows={4}
                      className={`${textareaClass} min-h-[112px]`}
                      placeholder="Add a Supplementary information"
                    />
                  </div>
                </div>
                <div>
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
      </div>
    </section>
  );
};
