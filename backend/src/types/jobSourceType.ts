/**
 * First-class job material-sourcing taxonomy (Job Lifecycle Plan A).
 * Purchase Planning and Job UI must consume this — not re-derive from note heuristics.
 */
export type JobSourceType =
  | "reserved"
  | "free_issue"
  | "reserved_partial"
  | "subcontract_full"
  | "standard_manufacture";

export const JOB_SOURCE_TYPES: JobSourceType[] = [
  "reserved",
  "free_issue",
  "reserved_partial",
  "subcontract_full",
  "standard_manufacture",
];

export type DeriveJobSourceInput = {
  freeIssue?: boolean | null;
  fulfillmentMode?: string | null;
  reserveQty?: number | null;
  soQuantity?: number | null;
  isFullySubcontracted?: boolean | null;
  isLineSubcontracted?: boolean | null;
};

export function deriveJobSourceType(input: DeriveJobSourceInput): JobSourceType {
  const reserveQty = Number(input.reserveQty || 0);
  const soQty = Number(input.soQuantity || 0);
  const mode = String(input.fulfillmentMode || "").toUpperCase();

  if (mode === "STOCK_RESERVED" || (reserveQty > 0 && soQty > 0 && reserveQty >= soQty)) {
    return "reserved";
  }

  if (input.isFullySubcontracted || input.isLineSubcontracted) {
    return "subcontract_full";
  }
  if (input.freeIssue) {
    return "free_issue";
  }

  if (mode === "PARTIAL_STOCK" || (reserveQty > 0 && (soQty <= 0 || reserveQty < qtyIfValid(soQty)))) {
    return "reserved_partial";
  }

  return "standard_manufacture";
}

function qtyIfValid(soQty: number): number {
  return soQty > 0 ? soQty : 0;
}

/** Spec wording for Scenario A create notes. */
export function buildReservedJobNote(opts: {
  priorAvailable: number;
  reservedQty: number;
}): string {
  return (
    `Job completed — reserved from warehouse (${opts.reservedQty} unit(s) allocated from warehouse stock; ` +
    `${opts.priorAvailable} total on-hand before reservation).`
  );
}

/** Spec wording for Scenario C create notes. */
export function buildReservedPartialJobNote(opts: {
  reservedQty: number;
  produceQty: number;
  remainderMode?: "produce" | "subcontract";
}): string {
  const remainderLabel =
    opts.remainderMode === "subcontract"
      ? "units to be subcontracted"
      : "units to be produced internally";
  return (
    `${opts.reservedQty} units reserved from warehouse. ` +
    `${opts.produceQty} ${remainderLabel}.`
  );
}

export function buildFreeIssuePendingNote(expectedDate?: string | null): string {
  const eta = expectedDate ? String(expectedDate).slice(0, 10) : null;
  return eta
    ? `Free Issue Material Pending — waiting for customer-supplied material (ETA: ${eta}).`
    : "Free Issue Material Pending — waiting for customer-supplied material.";
}

export function buildSubcontractCustomerFreeIssuePendingNote(expectedDate?: string | null): string {
  const eta = expectedDate ? String(expectedDate).slice(0, 10) : null;
  const etaPart = eta ? ` Expected arrival: ${eta}.` : "";
  return (
    `Fully subcontracted — customer free-issue material required for this job.${etaPart} ` +
    `Receive Free Issue GRN when material arrives; subcontract PO may stay Draft until then.`
  );
}

export function buildSubcontractVendorSourcedNote(): string {
  return (
    "This job is fully subcontracted with no items sourced from the customer or company to the vendor — the vendor sources their own material."
  );
}

/** Compare expected vs received calendar dates (YYYY-MM-DD). */
export function describeFreeIssueArrivalTiming(
  expectedDate: string | null | undefined,
  receivedDate: string
): "earlier" | "later" | "on_time" | "unknown" {
  const exp = expectedDate ? String(expectedDate).slice(0, 10) : "";
  const recv = String(receivedDate).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(exp) || !/^\d{4}-\d{2}-\d{2}$/.test(recv)) return "unknown";
  if (recv < exp) return "earlier";
  if (recv > exp) return "later";
  return "on_time";
}

export function buildFreeIssueReceivedNote(opts: {
  expectedDate: string | null;
  receivedDate: string;
  grnNumber?: string | null;
}): string {
  const expected = opts.expectedDate ? String(opts.expectedDate).slice(0, 10) : "—";
  const received = String(opts.receivedDate).slice(0, 10);
  const timing = describeFreeIssueArrivalTiming(opts.expectedDate, received);
  const timingPhrase =
    timing === "earlier"
      ? " — arrived earlier than expected"
      : timing === "later"
        ? " — arrived later than expected"
        : timing === "on_time"
          ? " — arrived on the expected date"
          : "";
  const grnPart = opts.grnNumber ? ` via ${opts.grnNumber}` : "";
  return `Customer free-issue material was expected on ${expected} — received on ${received}${timingPhrase}${grnPart}.`;
}

export function cleanFreeIssuePendingFromJobNotes(notes: string | null | undefined): string | null {
  if (!notes) return null;
  const lines = notes.split("\n");
  const filtered = lines.filter((line) => {
    const lower = line.toLowerCase().trim();
    if (lower.includes("free issue material pending")) return false;
    if (lower.includes("customer free-issue material required") && (lower.includes("waiting") || lower.includes("pending") || lower.includes("receive free issue grn"))) return false;
    return true;
  });
  const cleaned = filtered.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return cleaned || null;
}

export function updateJobNotesOnFreeIssueReceived(opts: {
  existingNotes: string | null | undefined;
  newNote: string;
}): string {
  const cleaned = cleanFreeIssuePendingFromJobNotes(opts.existingNotes) || "";
  if (!cleaned) return opts.newNote;
  if (cleaned.includes(opts.newNote)) return cleaned;
  return `${cleaned}\n\n${opts.newNote}`;
}

export function sourceTypeTagLabel(sourceType: JobSourceType): string | null {
  switch (sourceType) {
    case "reserved":
      return "Reserved from Warehouse";
    case "free_issue":
      return "Free Issue Material";
    case "reserved_partial":
      return "Reserved + Partial Production";
    case "subcontract_full":
      return "Fully Subcontracted";
    default:
      return null;
  }
}

