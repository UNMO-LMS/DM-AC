import winston from "winston";

export const qbLogger = winston.createLogger({
  level: (process.env.QUICKBOOKS_PO_SYNC_LOG_LEVEL || "info").toLowerCase(),
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [new winston.transports.Console()],
});

export type QBLogComponent =
  | "qb-po-inbound"
  | "qb-po-outbound"
  | "qb-so-inbound"
  | "qb-so-outbound"
  | "qb-item-resolve"
  | "qb-webhook";

export type QBLogAction =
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
  | "webhook_result";

export interface QBLogEntry {
  level: "debug" | "info" | "warn" | "error";
  component: QBLogComponent;
  realmId?: string;
  qbEntityId?: string;
  mrpEntityId?: number;
  action: QBLogAction;
  reason?: string;
  lineIndex?: number;
  lineQty?: number;
  lineAmount?: number;
  mrpItemId?: number;
  qbItemId?: string;
  durationMs?: number;
  errorMessage?: string;
  errorStack?: string;
  extra?: Record<string, unknown>;
}

export function log(entry: QBLogEntry): void {
  const { level, ...rest } = entry;
  qbLogger[level]({ ...rest, ts: new Date().toISOString() });
}
