/** Inventory 2 detail — shared radii / buttons (matches Change image control). */

import type { WheelEvent } from "react";

/** Section shells: Basic Info, Sizes, Docs, Vendors, etc. */
export const inv2SectionCardClass =
  "rounded-2xl border border-[#C9C9C9] bg-[#FBFBFB] overflow-hidden";

export const inv2SectionCardHeaderClass =
  "px-5 sm:px-6 py-4 border-b border-[#C9C9C9] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3";

export const inv2FieldRadius = "rounded-[12px]";
export const inv2BtnRadius = "rounded-[9px]";

export const inv2FieldInputClass = `w-full border border-[#E4E4E4] ${inv2FieldRadius} px-4 py-2.5 text-sm text-[#1F192F] bg-white min-h-[47px]`;

const inv2SelectChevronBg =
  "appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20width%3D%2220%22%20height%3D%2220%22%20viewBox%3D%220%200%2020%2020%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cpath%20d%3D%22M5%207.5L10%2012.5L15%207.5%22%20stroke%3D%22%236B7280%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E')] bg-[length:20px_20px] bg-[right_12px_center] bg-no-repeat pr-10";

/** Select fields in Inv2 modals / forms (hides native arrow, aligned chevron). */
export const inv2FieldSelectClass = `${inv2FieldInputClass} ${inv2SelectChevronBg} focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors`;

/** Locked identity fields (matches Inventory v2 detail summary). */
export const inv2LockedFieldClass = `${inv2FieldInputClass} !bg-[#EBEBEB] !border-[#E4E4E4] border-[1.5px] cursor-not-allowed opacity-100 focus:ring-0 focus:border-[#E4E4E4]`;
export const inv2LockedSelectClass = `${inv2LockedFieldClass} ${inv2SelectChevronBg}`;

export const inv2PrimaryButtonClass = `h-[39px] px-4 text-sm font-semibold ${inv2BtnRadius} border inline-flex items-center justify-center gap-1.5 transition-colors bg-[#A00000] text-white border-[#A00000] hover:bg-[#8A0000] shrink-0`;

export const inv2GhostButtonClass = `h-[39px] px-4 text-sm font-semibold ${inv2BtnRadius} border inline-flex items-center justify-center gap-1.5 transition-colors bg-white text-[#1F192F] border-[#B3B3B3] hover:bg-gray-50 shrink-0`;

/** Stop mouse wheel from incrementing/decrementing focused `type="number"` fields. */
export function preventWheelOnNumberInput(e: WheelEvent<HTMLElement>) {
  const el = e.target;
  if (el instanceof HTMLInputElement && el.type === "number") {
    e.preventDefault();
  }
}

export function inv2TableActionButtonClass(enabled: boolean): string {
  const base = `h-[39px] min-w-[108px] px-3 text-sm font-semibold ${inv2BtnRadius} border inline-flex items-center justify-center transition-colors`;
  if (enabled) {
    return `${base} bg-white text-[#A00000] border-[#A00000] hover:bg-red-50`;
  }
  return `${base} bg-white text-[#9CA3AF] border-[#B3B3B3] cursor-not-allowed`;
}
