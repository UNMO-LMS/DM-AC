import { useCallback, useEffect, useRef, useState } from "react";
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

  const requestId = useRef(0);

  const refetch = useCallback(async () => {
    const current = ++requestId.current;
    const stale = () => current !== requestId.current;
    setLoading(true);
    setError(null);
    let localLoaded = false;
    try {
      const [qb, xr] = await Promise.all([
        integrationService.quickbooksStatus().catch((e) => ({ ok: false, error: e?.message || "Failed" })),
        integrationService.xeroStatus().catch((e) => ({ ok: false, error: e?.message || "Failed" })),
      ]);
      if (stale()) return;
      setQuickbooksStatus(qb as any);
      setXeroStatus(xr as any);

      const list = await integrationService.listMappings(provider, entity);
      if (stale()) return;
      setMappings(
        ((list as any)[entity] ?? [])
          .filter((r: any) => r.external_id)
          .map((r: any) => ({
            ...r,
            // negative id = purana auto link, is ka mapping record nahi hota
            id: r.map_id ?? r.id ?? -r.mrp_id,
            entity_type: entity.slice(0, -1),
            provider,
          }))
      );
      localLoaded = true;

      setExternal([]);
      const rows =
        entity === "items"
          ? await integrationService.listExternalItems(provider)
          : entity === "vendors"
            ? await integrationService.listExternalVendors(provider)
            : await integrationService.listExternalCustomers(provider);
      if (!stale()) setExternal(rows);
    } catch (err: any) {
      if (stale()) return;
      setError(err?.response?.data?.error || err?.response?.data?.message || err?.message || "Failed to load integrations");
      if (!localLoaded) setMappings([]);
      setExternal([]);
    } finally {
      if (!stale()) setLoading(false);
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

