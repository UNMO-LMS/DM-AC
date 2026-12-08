/**
 * Prevent mouse wheel / trackpad scroll from changing focused `<input type="number">` values.
 * Keyboard arrow keys and typed digits still work.
 */

function isFocusedNumberInput(target: EventTarget | null): target is HTMLInputElement {
  if (!(target instanceof HTMLInputElement)) return false;
  if (target.type !== "number") return false;
  if (target.disabled || target.readOnly) return false;
  return document.activeElement === target;
}

/** Install once at app startup. */
export function initNumberInputWheelGuard() {
  if (typeof document === "undefined") return;
  const g = globalThis as typeof globalThis & { __mrpNumberInputWheelGuard?: boolean };
  if (g.__mrpNumberInputWheelGuard) return;
  g.__mrpNumberInputWheelGuard = true;

  document.addEventListener(
    "wheel",
    (event) => {
      if (!isFocusedNumberInput(event.target)) return;
      event.preventDefault();
    },
    { passive: false, capture: true }
  );
}
