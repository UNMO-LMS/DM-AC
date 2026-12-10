/**
 * Ballooning workspace tracing. Filter console: `[Ballooning]`
 *
 * - Dev builds: on by default (set localStorage.debugBallooning = "0" to silence)
 * - Production: localStorage.debugBallooning = "1" then reload
 */
function ballooningDebugEnabled(): boolean {
  if (typeof window === "undefined") return import.meta.env.DEV;
  try {
    const qs = new URLSearchParams(window.location.search);
    if (qs.get("debugBallooning") === "1") return true;
  } catch {
    /* ignore */
  }
  const flag = window.localStorage?.getItem("debugBallooning");
  if (flag === "0") return false;
  if (flag === "1") return true;
  return import.meta.env.DEV;
}

export function isBallooningDebugEnabled(): boolean {
  return ballooningDebugEnabled();
}

export function logBallooning(phase: string, payload?: Record<string, unknown>): void {
  if (!ballooningDebugEnabled()) return;
  const ts = typeof performance !== "undefined" ? `${performance.now().toFixed(0)}ms` : "";
  console.log(`[Ballooning]${ts ? ` +${ts}` : ""} ${phase}`, payload ?? "");
}

export function logBallooningWarn(phase: string, payload?: Record<string, unknown>): void {
  if (!ballooningDebugEnabled()) return;
  console.warn(`[Ballooning] ${phase}`, payload ?? "");
}
