/** Stock Allocation Details modal — Figma chrome (jobs). */

import type { CSSProperties } from "react";

export const jobAllocPoppins = "font-[Poppins,Inter,sans-serif]";

export const jobAllocSectionTitle = `${jobAllocPoppins} text-[20px] sm:text-[24px] font-bold leading-none text-[#474747]`;

export const jobAllocTableShell = "rounded-[15px] border border-[#CCCCCC] overflow-x-auto bg-white";

export const jobAllocTableHeadRow = "bg-[#F2F2F2] border-b border-[#CCCCCC]";

export const jobAllocTh = `${jobAllocPoppins} py-3 px-3 sm:px-4 text-[11px] sm:text-[13px] font-semibold leading-none text-[#727272] whitespace-nowrap`;

export const jobAllocThLeft = `${jobAllocTh} text-left`;

export const jobAllocThCenter = `${jobAllocTh} text-center`;

export const jobAllocComponentCell = `${jobAllocPoppins} py-3 px-3 sm:px-4 text-left text-[14px] font-semibold leading-none tracking-normal text-[#474747]`;

export const jobAllocCategoryLabel = `${jobAllocPoppins} text-[14px] font-medium leading-none text-[#787878]`;

export const jobAllocWarehouseTag = `${jobAllocPoppins} inline-flex mt-1.5 items-center justify-center h-[23px] min-w-[115px] px-2 rounded-[13px] bg-[#E3F0FF] text-[10px] font-medium leading-[17px] text-[#0E57A4]`;

export const jobAllocNumCell = `${jobAllocPoppins} py-3 px-3 sm:px-4 text-center text-[14px] font-medium leading-none text-[#474747]`;

export const jobAllocCompletedPill = `${jobAllocPoppins} inline-flex items-center justify-center h-[23px] min-w-[78px] px-3 rounded-[13px] bg-[#1F9852] text-white text-[11px] font-semibold leading-none cursor-default`;

export const jobAllocChooseStockBtn = `${jobAllocPoppins} inline-flex items-center justify-center shrink-0 h-[35px] w-[157px] max-w-full px-3 rounded-[16px] border border-[#A0000012] text-[11px] font-medium leading-none text-[#A00000] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A00000]/25`;

/** Figma fill — no hover shift (apply via style on the button). */
export const jobAllocChooseStockBtnStyle: CSSProperties = {
  background:
    "linear-gradient(177.52deg, rgba(255, 255, 255, 0.24) 19.64%, rgba(160, 0, 0, 0.37) 331.73%), #FFFFFF",
};

export const jobAllocAllocateBtn = `${jobAllocPoppins} inline-flex items-center justify-center shrink-0 h-[38px] min-w-[173px] max-w-full px-4 rounded-[16px] border-0 bg-[#27AE60] text-white text-[12px] font-semibold leading-none whitespace-nowrap shadow-[inset_0_0_12px_6px_#1A9B50] disabled:cursor-not-allowed`;

/** Same chrome as Allocate Resources when allocation is already locked. */
export const jobAllocResourcesAllocatedBadge = `${jobAllocAllocateBtn} cursor-default select-none`;

export const jobAllocCreatePoBtn = `${jobAllocPoppins} inline-flex items-center justify-center h-[28px] min-w-[88px] px-2.5 rounded-[13px] bg-[#FAF5FF] text-[#7E22CE] border border-[#E9D5FF] text-[10px] sm:text-[11px] font-bold leading-none whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7E22CE]/25`;

export const jobAllocEmptyIconWrap =
  "flex h-14 w-14 items-center justify-center rounded-full bg-[#FAE5E7] mb-3";

export const jobAllocAssignRowBtn = `${jobAllocPoppins} inline-flex items-center justify-center h-[28px] min-w-[72px] px-3 rounded-[13px] bg-[#A00000] text-white text-[11px] font-semibold leading-none whitespace-nowrap hover:bg-[#A00000] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A00000]/35`;

export const jobAllocInventoryCell = `${jobAllocPoppins} py-3 px-3 sm:px-4 text-left text-[15px] font-medium leading-none text-[#474747]`;

export const jobAllocViewMoreBtn = `${jobAllocPoppins} text-[#A00000] hover:text-[#800000] font-semibold text-[16px] leading-none inline-flex items-center gap-1.5 transition-colors`;

export const jobAllocSectionDivider = "border-t border-[#F0F0F0]";

export const jobAllocBodyRow = "border-b border-[#F0F0F0] last:border-b-0 hover:bg-[#FAFAFA]/80 transition-colors";

/** Red modal header (Stock Allocation + Ready to allocate). */
export const jobAllocModalRedHeader =
  "flex items-center gap-3 px-5 py-4 bg-[#A00000] shadow-[inset_0_4px_11px_4px_#0000001F] rounded-t-[14px]";

export const jobAllocModalRedHeaderTitle = `${jobAllocPoppins} text-[20px] sm:text-[22px] font-bold leading-tight text-white`;

/** Ready to allocate — summary table (3 columns). */
export const jobAllocReadyTableShell = "rounded-t-[15px] border border-[#CCCCCC] border-b-0 overflow-hidden bg-white";

export const jobAllocReadyTh = `${jobAllocPoppins} py-2.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-[#727272]`;

export const jobAllocReadyComponentCell = `${jobAllocPoppins} py-2.5 px-3 text-left text-[13px] sm:text-[14px] font-semibold text-[#474747] truncate max-w-[240px]`;

export const jobAllocReadyNumCell = `${jobAllocPoppins} py-2.5 px-3 text-right text-[13px] font-medium text-[#474747]`;

export const jobAllocReadySelectedCell = `${jobAllocPoppins} py-2.5 px-3 text-right text-[13px] font-bold text-[#1F9852]`;

/** Figma total row — #ECFEF4, sides + bottom border #A4D4B8, 21px bottom radius. */
export const jobAllocReadyTotalFooter = `${jobAllocPoppins} flex items-center justify-between h-[39px] px-4 bg-[#ECFEF4] border border-[#A4D4B8] border-t-0 rounded-b-[21px] text-[12px] font-semibold text-[#1F9852]`;

export const jobAllocReadyTotalValue = "text-[15px] font-bold text-[#1F9852]";

export const jobAllocReadyCancelBtn = `${jobAllocPoppins} inline-flex items-center justify-center h-[38px] min-w-[120px] px-5 rounded-[21px] border border-[#CCCCCC] bg-white text-[13px] font-semibold text-[#727272] hover:bg-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A00000]/20`;

export const jobAllocReadyConfirmBtn = `${jobAllocPoppins} inline-flex items-center justify-center h-[38px] min-w-[160px] px-5 rounded-[21px] border-0 bg-[#A00000] text-white text-[13px] font-semibold shadow-[inset_0_4px_11px_4px_#0000001F] hover:bg-[#900000] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A00000]/35 disabled:opacity-60 disabled:cursor-not-allowed`;
