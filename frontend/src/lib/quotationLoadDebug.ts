/**
 * Dev tracing for quotation line pricing on load (filter console: QuotationLoad).
 * Set localStorage.debugQuotationLoad = "0" to silence.
 */
const ENABLED =
  import.meta.env.DEV &&
  (import.meta.env.VITE_DEBUG_QUOTATION_LOAD === "1" ||
    (typeof window !== "undefined" &&
      window.localStorage?.getItem("debugQuotationLoad") !== "0"));

export function isQuotationLoadDebugEnabled(): boolean {
  return ENABLED;
}

export function logQuotationLoad(
  phase: string,
  payload?: Record<string, unknown>
): void {
  if (!ENABLED) return;
  const ts = performance.now().toFixed(0);
  console.log(`[QuotationLoad +${ts}ms] ${phase}`, payload ?? "");
}
