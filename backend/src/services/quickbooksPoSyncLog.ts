/**
 * Structured JSON logs for QuickBooks purchase order sync (stdout for aggregators).
 */

export type QuickBooksPoSyncAction =
  | "fetch"
  | "dedupe"
  | "link"
  | "create"
  | "update"
  | "skip"
  | "error"
  | "webhook_dispatch"
  | "webhook_result";

const LEVELS = ["debug", "info", "warn", "error"] as const;
type LogLevel = (typeof LEVELS)[number];

function configuredMinLevel(): number {
  const raw = (process.env.QUICKBOOKS_PO_SYNC_LOG_LEVEL || "info").toLowerCase();
  const idx = LEVELS.indexOf(raw as LogLevel);
  return idx >= 0 ? idx : 1;
}

function shouldLog(level: LogLevel): boolean {
  const min = configuredMinLevel();
  return LEVELS.indexOf(level) >= min;
}

export interface QuickBooksPoSyncLogEntry {
  ts: string;
  level: LogLevel;
  component: "quickbooks-po-sync";
  realmId?: string;
  qbPoId?: string;
  mrpPoId?: number;
  action: QuickBooksPoSyncAction;
  reason?: string;
  durationMs?: number;
  errorMessage?: string;
  extra?: Record<string, unknown>;
}

export function logQuickBooksPoSync(partial: Omit<QuickBooksPoSyncLogEntry, "ts" | "component" | "level"> & { level?: LogLevel }): void {
  const level: LogLevel = partial.level || "info";
  if (!shouldLog(level)) return;
  const { level: _partialLevel, ...rest } = partial as typeof partial & { level?: LogLevel };
  const entry: QuickBooksPoSyncLogEntry = {
    ts: new Date().toISOString(),
    component: "quickbooks-po-sync",
    level,
    ...rest,
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else {
    console.log(line);
  }
}
