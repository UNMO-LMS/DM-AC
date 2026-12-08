/** Keep panels clear of the collapsed app sidebar (approx). */
export const FLOATING_PANEL_SIDEBAR_INSET = 88;

export function placeFixedPanelBelowAnchor(
  anchor: DOMRect,
  panelWidth: number,
  panelHeightEstimate = 200
): { top: number; left: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 12;
  const gap = 6;
  const sidebar = FLOATING_PANEL_SIDEBAR_INSET;

  let left = anchor.right - panelWidth;
  let top = anchor.bottom + gap;

  if (left < sidebar) {
    left = anchor.right + gap;
  }
  if (left + panelWidth > vw - pad) {
    left = vw - panelWidth - pad;
  }
  if (left < sidebar) {
    left = sidebar;
  }

  if (top + panelHeightEstimate > vh - pad) {
    top = Math.max(pad, anchor.top - panelHeightEstimate - gap);
  }

  return { top, left };
}

/** Hover detail panel beside a trigger (e.g. inside a left-aligned dropdown). */
export function placeFixedPanelBesideAnchor(
  anchor: DOMRect,
  panelWidth: number,
  preferRight = true
): { top: number; left: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 12;
  const gap = 8;
  const sidebar = FLOATING_PANEL_SIDEBAR_INSET;

  let left = preferRight ? anchor.right + gap : anchor.left - panelWidth - gap;
  let top = anchor.top;

  if (preferRight && left + panelWidth > vw - pad) {
    left = anchor.left - panelWidth - gap;
  }
  if (!preferRight && left < sidebar) {
    left = anchor.right + gap;
  }
  if (left < sidebar) {
    left = anchor.right + gap;
  }
  if (left + panelWidth > vw - pad) {
    left = Math.max(sidebar, vw - panelWidth - pad);
  }

  top = Math.max(pad, Math.min(top, vh - pad - 80));
  return { top, left };
}
