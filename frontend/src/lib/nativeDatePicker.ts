/** Native `<input type="date">` popover renders outside the DOM; clicks there must not trigger click-outside handlers. */

const PICKER_INTERACTION_MS = 12_000;
const FOCUS_ARM_MS = 60_000;

let suppressClickOutsideUntil = 0;

function bumpSuppress(ms: number) {
  suppressClickOutsideUntil = Math.max(suppressClickOutsideUntil, Date.now() + ms);
}

/** Dev-only tracing for native date picker / click-outside issues. */
export function logDatePickerDebug(label: string, detail?: Record<string, unknown>) {
  if (!import.meta.env.DEV) return;
  console.log(`[date-picker] ${label}`, {
    suppressUntil: suppressClickOutsideUntil,
    now: Date.now(),
    activeElement:
      document.activeElement instanceof HTMLElement
        ? `${document.activeElement.tagName}${document.activeElement instanceof HTMLInputElement ? `[type=${document.activeElement.type}]` : ""}`
        : String(document.activeElement),
    ...detail,
  });
}

/** Call when a native date field is focused or clicked (timeline / forms). */
export function armNativeDatePickerSession() {
  bumpSuppress(PICKER_INTERACTION_MS);
}

/** Install once at app startup — extends the guard while the user clicks inside the OS date picker. */
export function initNativeDatePickerClickOutsideGuard() {
  if (typeof document === "undefined") return;
  const g = globalThis as typeof globalThis & { __mrpNativeDatePickerGuard?: boolean };
  if (g.__mrpNativeDatePickerGuard) return;
  g.__mrpNativeDatePickerGuard = true;

  document.addEventListener(
    "focusin",
    (e) => {
      if (e.target instanceof Element && isNativeDateInput(e.target)) bumpSuppress(FOCUS_ARM_MS);
    },
    true
  );

  document.addEventListener(
    "focusout",
    (e) => {
      if (e.target instanceof Element && isNativeDateInput(e.target)) {
        bumpSuppress(PICKER_INTERACTION_MS);
      }
    },
    true
  );

  // Month/year arrows in the picker fire mousedown without keeping focus on the input.
  document.addEventListener(
    "mousedown",
    (e) => {
      const t = e.target;
      if (t === document.body || t === document.documentElement) {
        bumpSuppress(PICKER_INTERACTION_MS * 3);
        logDatePickerDebug("mousedown on document root (likely OS date picker chrome)", {
          type: t === document.body ? "body" : "html",
        });
      } else if (Date.now() < suppressClickOutsideUntil) {
        bumpSuppress(PICKER_INTERACTION_MS);
      }
    },
    true
  );
}

export function isNativeDateInput(el: Element | null | undefined): boolean {
  if (!(el instanceof HTMLInputElement)) return false;
  const type = (el.type || "").toLowerCase();
  return type === "date" || type === "datetime-local" || type === "time" || type === "month" || type === "week";
}

export function isNativeDatePickerSessionActive(): boolean {
  if (isNativeDateInput(document.activeElement)) return true;
  return Date.now() < suppressClickOutsideUntil;
}

/** Skip document-level click-outside handlers while the user is using a native date picker. */
export function shouldSkipClickOutsideForNativeDatePicker(event?: MouseEvent): boolean {
  if (isNativeDatePickerSessionActive()) return true;
  const target = event?.target;
  if (target instanceof Element && isNativeDateInput(target)) return true;
  return false;
}
