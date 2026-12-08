import { useCallback, useEffect, useRef, useState } from "react";

export type AutosaveState = "idle" | "pending" | "saving" | "saved" | "error";

type Options<T> = {
  value: T;
  baseline: T;
  enabled: boolean;
  delayMs?: number;
  equals?: (a: T, b: T) => boolean;
  validate?: (value: T) => string | null;
  save: (value: T) => Promise<void>;
  onSaved?: (value: T) => void;
};

const defaultEquals = <T,>(a: T, b: T) => a === b;

/**
 * Debounced autosave with in-flight request sequencing (latest write wins).
 */
export function useDebouncedAutosave<T>({
  value,
  baseline,
  enabled,
  delayMs = 1000,
  equals = defaultEquals,
  validate,
  save,
  onSaved,
}: Options<T>) {
  const [state, setState] = useState<AutosaveState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const latestRequestId = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  const runSave = useCallback(
    async (next: T) => {
      const validationError = validate?.(next) ?? null;
      if (validationError) {
        setErrorMessage(validationError);
        setState("error");
        return;
      }
      setErrorMessage(null);
      const requestId = ++latestRequestId.current;
      setState("saving");
      try {
        await save(next);
        if (requestId !== latestRequestId.current) return;
        onSaved?.(next);
        setState("saved");
        window.setTimeout(() => {
          setState((s) => (s === "saved" ? "idle" : s));
        }, 2500);
      } catch (err: unknown) {
        if (requestId !== latestRequestId.current) return;
        const msg =
          (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data
            ?.message ||
          (err as Error)?.message ||
          "Failed to save";
        setErrorMessage(msg);
        setState("error");
      }
    },
    [onSaved, save, validate]
  );

  const retry = useCallback(() => {
    void runSave(valueRef.current);
  }, [runSave]);

  useEffect(() => {
    if (!enabled) {
      setState("idle");
      setErrorMessage(null);
      return;
    }
    if (equals(value, baseline)) {
      setState((s) => (s === "saving" ? s : "idle"));
      return;
    }
    const validationError = validate?.(value) ?? null;
    if (validationError) {
      setErrorMessage(validationError);
      setState("idle");
      return;
    }
    setErrorMessage(null);
    setState("pending");
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void runSave(value);
    }, delayMs);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [baseline, delayMs, enabled, equals, runSave, validate, value]);

  const cancelDebounce = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setState((s) => (s === "pending" ? "idle" : s));
  }, []);

  const flush = useCallback(() => {
    cancelDebounce();
    if (!enabled) return;
    if (equals(valueRef.current, baseline)) return;
    void runSave(valueRef.current);
  }, [baseline, cancelDebounce, enabled, equals, runSave]);

  /** True only while a save HTTP request is running (not during debounce wait). */
  const isSaving = state === "saving";
  /** Block navigation while debouncing or saving. */
  const hasPendingWrite = state === "pending" || state === "saving";

  return { state, errorMessage, retry, flush, cancelDebounce, isSaving, hasPendingWrite };
}
