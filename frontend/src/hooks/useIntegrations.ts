import { useCallback, useEffect, useState } from "react";
import { integrationService } from "../api/integrationService";
import type {
  ExternalEntity,
  IntegrationEntityType,
  IntegrationProvider,
  MappingRow,
  QuickBooksStatusResponse,
  XeroStatusResponse,
} from "../types/integration.types";

export function useIntegrations(provider: IntegrationProvider, entity: IntegrationEntityType) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [quickbooksStatus, setQuickbooksStatus] = useState<QuickBooksStatusResponse | null>(null);
  const [xeroStatus, setXeroStatus] = useState<XeroStatusResponse | null>(null);

  const [mappings, setMappings] = useState<MappingRow[]>([]);
  const [external, setExternal] = useState<ExternalEntity[]>([]);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [qb, xr] = await Promise.all([
        integrationService.quickbooksStatus().catch((e) => ({ ok: false, error: e?.message || "Failed" })),
        integrationService.xeroStatus().catch((e) => ({ ok: false, error: e?.message || "Failed" })),
      ]);
      setQuickbooksStatus(qb as any);
      setXeroStatus(xr as any);

      const list = await integrationService.listMappings(provider, entity);
      const rows = (list as any)[entity] ?? [];
      setMappings(rows);

      if (entity === "items") setExternal(await integrationService.listExternalItems(provider));
      if (entity === "vendors") setExternal(await integrationService.listExternalVendors(provider));
      if (entity === "customers") setExternal(await integrationService.listExternalCustomers(provider));
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.response?.data?.message || err?.message || "Failed to load integrations");
      setMappings([]);
      setExternal([]);
    } finally {
      setLoading(false);
    }
  }, [provider, entity]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return {
    loading,
    error,
    quickbooksStatus,
    xeroStatus,
    mappings,
    external,
    refetch,
  };
}

