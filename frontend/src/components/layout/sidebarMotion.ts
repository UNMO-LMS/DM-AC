// Isolated sidebar animation controller (change4).
// React se bahar chalta hai: sirf <html> ke data attributes badalta hai, CSS baqi sab animate karta hai.
//   data-sidebar="open|closed"  -> --sidebar-w (80px <-> 280px): aside width + content padding-left
//   data-sb-anim                -> sirf animation ke dauran (charts par containment, index.css smooth4)

const SB_DURATION_MS = 250; // index.css ke --sb-duration ke barabar
let rafId: number | null = null;
let doneTimer: number | null = null;

export function setSidebarOpen(open: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const next = open ? 'open' : 'closed';

  if (rafId !== null) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(() => {
    rafId = null;
    if (root.dataset.sidebar === next) return;
    root.dataset.sbAnim = '1';
    root.dataset.sidebar = next;
    if (doneTimer !== null) window.clearTimeout(doneTimer);
    doneTimer = window.setTimeout(() => {
      doneTimer = null;
      delete root.dataset.sbAnim;
    }, SB_DURATION_MS + 80);
  });
}

// change5: sirf Dashboard page par extra CSS fast-paths on karta hai (React state nahi, sirf <html data-page>).
export function setDashboardMode(on: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (on) root.dataset.page = 'dashboard';
  else if (root.dataset.page === 'dashboard') delete root.dataset.page;
}

export function resetSidebarMotion(): void {
  if (typeof document === 'undefined') return;
  if (rafId !== null) cancelAnimationFrame(rafId);
  if (doneTimer !== null) window.clearTimeout(doneTimer);
  rafId = null;
  doneTimer = null;
  const root = document.documentElement;
  delete root.dataset.sidebar;
  delete root.dataset.sbAnim;
}
