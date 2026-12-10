import type { JobTravelerData } from "../types/jobTraveler.types";

export function formatTravelerPriority(priority: string | number | null | undefined): string {
  const n = Number(priority);
  if (!Number.isNaN(n) && String(priority ?? "").trim() !== "") {
    if (n >= 3) return "HIGH";
    if (n === 2) return "MODERATE";
    if (n <= 1) return "LOW";
  }
  return String(priority || "—")
    .replace(/_/g, " ")
    .toUpperCase();
}

export function formatOpTimeHms(hms: string | null | undefined): string {
  const s = String(hms || "").trim();
  if (!s || s === "—") return "00:00:00";
  return s;
}

export function materialBadgeClass(tag: string | null | undefined): string {
  const t = (tag || "").toLowerCase();
  if (t === "buy") return "jt-badge jt-badge-buy";
  if (t === "make") return "jt-badge jt-badge-make";
  if (t === "tool") return "jt-badge jt-badge-tool";
  if (t === "other") return "jt-badge jt-badge-other";
  return "jt-badge jt-badge-default";
}

export function travelerJobTitle(data: JobTravelerData): string {
  const soPart = data.salesOrderNumber
    ? `Sales Order ${data.salesOrderNumber}`
    : data.salesOrderId
      ? `Sales Order ${data.salesOrderId}`
      : "";
  return `Job ${data.jobNumber}${soPart ? ` | ${soPart}` : ""}`;
}

export function travelerMaterialsList(data: JobTravelerData) {
  if (Array.isArray(data.materials) && data.materials.length) return data.materials;
  if (data.material) return [data.material];
  return [];
}

export function formatTravelerQuantity(data: JobTravelerData): string {
  return `${Number(data.quantity).toFixed(2)} ${data.quantityUom || "Pieces"}`;
}

/** Strip leading audit timestamps like `[17/07/2026, 13:32:56]` from job notes. */
export function stripTravelerNoteTimestamp(note: string): string {
  if (!note) return "";
  return note.replace(/^\[[^\]]*\]\s*/, "").trim();
}
