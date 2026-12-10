export type IntegrationProvider = "xero" | "quickbooks";

export type IntegrationEntityType = "items" | "vendors" | "customers";

export interface IntegrationStatusCounts {
  purchaseOrders?: { total: number; linkedToQuickBooks?: number; linkedToXero?: number };
  salesOrders?: { total: number; linkedToQuickBooks?: number; linkedToXero?: number };
  invoices?: { total: number; linkedToXero?: number };
  items?: { total: number; linkedToQuickBooks?: number; linkedToXero?: number };
  vendors?: { linkedToXero?: number };
  customers?: { linkedToXero?: number };
}

export interface IntegrationAuthFailure {
  reason: string;
  at?: string;
  status?: number;
  tenantId?: string;
  realmId?: string;
}

export interface QuickBooksConnectionSummary {
  id: number;
  realmId: string;
  companyName?: string | null;
  hasRefreshToken: boolean;
  createdAt?: string;
  updatedAt?: string;
  lastAuthFailure?: IntegrationAuthFailure | string | null;
}

export interface XeroConnectionSummary {
  id: number;
  tenantId: string;
  tenantName?: string | null;
  hasRefreshToken: boolean;
  createdAt?: string;
  updatedAt?: string;
  lastAuthFailure?: IntegrationAuthFailure | string | null;
}

export interface QuickBooksStatusResponse {
  ok: boolean;
  flags?: Record<string, unknown>;
  connections?: QuickBooksConnectionSummary[];
  counts?: IntegrationStatusCounts;
  envHints?: Record<string, unknown>;
  error?: string;
}

export interface XeroStatusResponse {
  ok: boolean;
  flags?: Record<string, unknown>;
  oauthLive?: boolean;
  entityLinksPreserved?: boolean;
  connections?: XeroConnectionSummary[];
  counts?: IntegrationStatusCounts;
  envHints?: Record<string, unknown>;
  error?: string;
}

export interface MappingRow {
  id: number;
  provider: IntegrationProvider;
  entity_type: "item" | "vendor" | "customer";
  mrp_id: number;
  mrp_code?: string | null;
  mrp_name?: string | null;
  external_id: string;
  external_name?: string | null;
  status?: string | null;
}

export interface MappingListResponse {
  ok: boolean;
  provider: IntegrationProvider;
  items?: MappingRow[];
  vendors?: MappingRow[];
  customers?: MappingRow[];
  error?: string;
}

export interface ExternalEntity {
  id: string;
  name: string;
  code?: string | null;
}

