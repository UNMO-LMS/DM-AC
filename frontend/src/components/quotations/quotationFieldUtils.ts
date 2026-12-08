/** Empty vs filled field backgrounds for quotation form fields. */
export function getQuotationFieldFillClass(
  value: string | undefined | null,
  options?: { tier?: boolean }
): string {
  const empty = !String(value ?? "").trim();
  if (options?.tier && empty) return "q-field-box--tier-empty";
  return empty ? "q-field-box--empty" : "q-field-box--filled";
}

/**
 * Whole-box click for normal (b) inputs: focus the first enabled control
 * when the click landed on padding/label chrome (not the control itself).
 * Clicks on nested interactive elements are ignored so icons/checkboxes/clears
 * keep their own handlers (native <label htmlFor> still focuses via the browser).
 */
export function focusQuotationFieldControl(
  box: HTMLElement,
  target: EventTarget | null
): void {
  const el = target as HTMLElement | null;
  if (
    el?.closest?.(
      "input, textarea, select, button, a, [data-q-field-affordance], .q-field-clear, .q-field-search, [role='button'], [role='switch'], [role='checkbox']"
    )
  ) {
    return;
  }
  const control = box.querySelector<HTMLElement>(
    "input:not([disabled]):not([type='hidden']), textarea:not([disabled]), select:not([disabled])"
  );
  control?.focus();
}

/** Status field box container styling across Quotation, SO, and PO. */
export function getQuotationStatusFieldBoxClass(status: string): string {
  const v = String(status || "").trim().toLowerCase();
  if (v === "draft") return "q-field-box--status-draft";
  if (v === "issued") return "q-field-box--status-sent";
  if (v === "pending") return "q-field-box--status-pending";
  if (v === "ready") return "q-field-box--status-ready";
  if (v === "sent") return "q-field-box--status-sent";
  if (v === "ordered") return "q-field-box--status-ordered";
  if (v === "in progress" || v === "in production") return "q-field-box--status-in-progress";
  if (
    v === "partially received" ||
    v === "partially shipped" ||
    v === "partially dispatched" ||
    v === "partial"
  ) {
    return "q-field-box--status-partially-received";
  }
  if (v === "partially won" || v === "partially paid" || v === "partially raised") {
    return "q-field-box--status-partial";
  }
  if (
    v === "received" ||
    v === "won" ||
    v === "approved" ||
    v === "completed" ||
    v === "shipped" ||
    v === "dispatched" ||
    v === "paid" ||
    v === "invoice raised"
  ) {
    return "q-field-box--status-won";
  }
  if (
    v === "cancelled" ||
    v === "rejected" ||
    v === "lost" ||
    v === "on hold" ||
    v === "unpaid"
  ) {
    return "q-field-box--status-rejected";
  }
  return "";
}

/** Status dropdown option row modifier (Figma 784:30354). */
export function getQuotationStatusOptionClass(status: string): string {
  const v = String(status || "").trim().toLowerCase();
  if (v === "draft") return "q-status-opt--draft";
  if (v === "issued") return "q-status-opt--sent";
  if (v === "pending") return "q-status-opt--pending";
  if (v === "ready") return "q-status-opt--ready";
  if (v === "sent") return "q-status-opt--sent";
  if (v === "ordered") return "q-status-opt--ordered";
  if (v === "active") return "q-status-opt--active";
  if (v === "in progress" || v === "in production" || v === "running") {
    return "q-status-opt--in-progress";
  }
  if (
    v === "partially received" ||
    v === "partially shipped" ||
    v === "partially dispatched" ||
    v === "partial" ||
    v === "waiting for reserve" ||
    v === "waiting for release" ||
    v === "awaiting reserve" ||
    v === "waiting for free issue material"
  ) {
    return "q-status-opt--partially-received";
  }
  if (v === "partially won" || v === "partially paid" || v === "partially raised") {
    return "q-status-opt--partial";
  }
  if (
    v === "received" ||
    v === "won" ||
    v === "approved" ||
    v === "completed" ||
    v === "delivered" ||
    v === "shipped" ||
    v === "dispatched" ||
    v === "paid" ||
    v === "invoice raised"
  ) {
    return "q-status-opt--won";
  }
  if (
    v === "cancelled" ||
    v === "rejected" ||
    v === "lost" ||
    v === "on hold" ||
    v === "unpaid"
  ) {
    return "q-status-opt--rejected";
  }
  return "q-status-opt--default";
}

/** Status trigger value color (field box stays standard 10px / 38px). */
export function getQuotationStatusValueClass(status: string): string {
  const v = String(status || "").trim().toLowerCase();
  if (v === "draft") return "q-field-input--status-draft";
  if (v === "issued") return "q-field-input--status-sent";
  if (v === "pending") return "q-field-input--status-pending";
  if (v === "ready") return "q-field-input--status-ready";
  if (v === "sent") return "q-field-input--status-sent";
  if (v === "ordered") return "q-field-input--status-ordered";
  if (v === "in progress" || v === "in production") return "q-field-input--status-in-progress";
  if (
    v === "partially received" ||
    v === "partially shipped" ||
    v === "partially dispatched" ||
    v === "partial" ||
    v === "waiting for reserve" ||
    v === "waiting for release" ||
    v === "awaiting reserve"
  ) {
    return "q-field-input--status-partially-received";
  }
  if (v === "partially won" || v === "partially paid" || v === "partially raised") {
    return "q-field-input--status-partial";
  }
  if (
    v === "received" ||
    v === "won" ||
    v === "approved" ||
    v === "completed" ||
    v === "shipped" ||
    v === "dispatched" ||
    v === "paid" ||
    v === "invoice raised"
  ) {
    return "q-field-input--status-won";
  }
  if (
    v === "cancelled" ||
    v === "rejected" ||
    v === "lost" ||
    v === "on hold" ||
    v === "unpaid"
  ) {
    return "q-field-input--status-rejected";
  }
  return "";
}

/** Solid status pill for associated records tables (Q / SO / PO). */
export function getQuotationStatusPillClass(status: string): string {
  const opt = getQuotationStatusOptionClass(status);
  const suffix = opt.replace(/^q-status-opt--/, "") || "default";
  return `q-entity-status-pill q-entity-status-pill--${suffix}`;
}

export function formatQuotationLastModifiedDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}
