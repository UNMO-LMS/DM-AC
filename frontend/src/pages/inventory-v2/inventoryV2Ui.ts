/** Inventory 2 detail — shared radii / buttons (matches Change image control). */

import type { WheelEvent } from "react";

/** Section shells: Basic Info, Sizes, Docs, Vendors, etc. (matches Items 2 card chrome). */
export const inv2SectionCardClass =
  "rounded-[10px] border border-[#CBD5E1] bg-white overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.05),0_4px_16px_rgba(15,23,42,0.04)]";

export const inv2SectionCardHeaderClass =
  "px-3.5 py-2.5 border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3";

export const inv2FieldRadius = "rounded-[6px]";
export const inv2BtnRadius = "rounded-[6px]";

export const inv2FieldInputClass = `w-full border border-[#CBD5E1] ${inv2FieldRadius} px-3.5 py-2 text-sm text-[#0F172A] bg-white min-h-[44px]`;

const inv2SelectChevronBg =
  "appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20width%3D%2220%22%20height%3D%2220%22%20viewBox%3D%220%200%2020%2020%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cpath%20d%3D%22M5%207.5L10%2012.5L15%207.5%22%20stroke%3D%22%2364748B%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E')] bg-[length:20px_20px] bg-[right_12px_center] bg-no-repeat pr-10";

/** Select fields in Inv2 modals / forms (hides native arrow, aligned chevron). */
export const inv2FieldSelectClass = `${inv2FieldInputClass} ${inv2SelectChevronBg} focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors`;

/** Locked identity fields (matches Items 2 locked field styling). */
export const inv2LockedFieldClass = `${inv2FieldInputClass} !bg-[#F1F5F9] !border-[#CBD5E1] cursor-default opacity-100 focus:ring-0 focus:border-[#CBD5E1]`;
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
