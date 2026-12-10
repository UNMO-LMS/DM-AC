export type RfqScope = "item" | "inventory";
export type RfqStatus = "Draft" | "Sent" | "Answered" | "Closed" | string;

export interface RfqItemLine {
  id?: number | string;
  name?: string;
  quantity?: number;
  targetPrice?: number;
  [key: string]: unknown;
}

export interface Rfq {
  id: number;
  rfqNumber: string;
  scope: RfqScope | string;
  status: RfqStatus;
  items?: string | RfqItemLine[] | null;
  vendors?: string | (number | string)[] | null;
  internalNotes?: string | null;
  attachments?: string | string[] | null;
  subject?: string | null;
  message?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export function parseRfqJson<T>(value: string | T[] | null | undefined, fallback: T[] = []): T[] {
  if (!value) return fallback;
  if (Array.isArray(value)) return value;
  if (typeof value === "object") return [value as T];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function rfqScopeLabel(scope?: string | null): string {
  if (scope === "item") return "Item (Make)";
  if (scope === "inventory") return "Inventory (Buy)";
  return scope || "—";
}

export function normalizeRfqStatus(status?: string | null): string {
  return (status || "draft").toLowerCase().trim();
}
