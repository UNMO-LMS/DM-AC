import { useEffect, type MutableRefObject } from "react";
import { useBlocker } from "react-router-dom";

let bypassBeforeUnload = false;

/** Custom dialog ma "Reload anyway" dabane par: browser ka native box dobara na aaye. */
export const allowNextPageUnload = () => {
  bypassBeforeUnload = true;
};

/**
 * Hook to block navigation if a form has unsaved changes.
 * Pass `isDirtyRef` when navigation must be allowed immediately after a save
 * (state updates are async; the ref clears synchronously).
 *
 * Blocking rule:
 * - Parent `isDirty={false}` always allows leave (e.g. locked / read-only PO).
 * - When `isDirty` is true, use the live ref (if provided) so a just-cleared
 *   save can navigate before React re-renders.
 */
export const useFormDirty = (
  isDirty: boolean,
  isDirtyRef?: MutableRefObject<boolean>
) => {
  const isEffectivelyDirty = (): boolean => {
    if (!isDirty) return false;
    if (isDirtyRef) return Boolean(isDirtyRef.current);
    return true;
  };

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isEffectivelyDirty() && currentLocation.pathname !== nextLocation.pathname
  );

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      // Re-check live state at unload time — do not capture a stale "dirty" from register time.
      if (bypassBeforeUnload) return;
      if (!isEffectivelyDirty()) return;
      e.preventDefault();
      e.returnValue = ""; // Required for Chrome
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty, isDirtyRef]);

  return blocker;
};
