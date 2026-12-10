/** Ensures only one TimelineDatePicker calendar is open at a time across the page. */
export const TIMELINE_DATE_PICKER_OPEN_EVENT = "mrp:timeline-date-picker-open";

export function broadcastTimelineDatePickerOpen(instanceId: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(TIMELINE_DATE_PICKER_OPEN_EVENT, { detail: { instanceId } })
  );
}
