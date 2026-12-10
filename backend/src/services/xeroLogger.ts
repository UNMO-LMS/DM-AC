import winston from "winston";

export const xeroLogger = winston.createLogger({
  level: (process.env.XERO_SYNC_LOG_LEVEL || "info").toLowerCase(),
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [new winston.transports.Console()],
});

export type XeroLogComponent =
  | "xero-po-inbound"
  | "xero-po-outbound"
  | "xero-so-inbound"
  | "xero-so-outbound"
  | "xero-item-resolve"
  | "xero-webhook";

export type XeroLogAction =
  | "fetch"
  | "dedupe"
  | "link"
  | "create"
  | "update"
  | "skip"
  | "error"
  | "line_map"
  | "item_resolve"
  | "webhook_received"
  | "webhook_dispatched"
  | "webhook_result"
  | "poll_start"
  | "poll_result"
  | "poll_error";

export interface XeroLogEntry {
  level: "debug" | "info" | "warn" | "error";
  component: XeroLogComponent;
  tenantId?: string;
  xeroEntityId?: string;
  mrpEntityId?: number;
  action: XeroLogAction;
  reason?: string;
  lineIndex?: number;
  lineQty?: number;
  lineAmount?: number;
  mrpItemId?: number;
  xeroItemId?: string;
  durationMs?: number;
  errorMessage?: string;
  errorStack?: string;
  extra?: Record<string, unknown>;
}

export function log(entry: XeroLogEntry): void {
  const { level, ...rest } = entry;
  xeroLogger[level]({ ...rest, ts: new Date().toISOString() });
}
