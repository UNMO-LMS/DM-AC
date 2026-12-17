import { useEffect, useMemo, useState } from "react";
import { itemService } from "../api/itemService";
import { resolveCatalogItemCoverPath } from "../lib/itemDetailUtils";
import type { Contract } from "../types/contract.types";

function normPartKey(partNo?: string | null): string {
  return String(partNo || "").trim().toLowerCase();
}

/**
 * When the contracts list API has no partCoverPath, resolve covers the same way as the Items catalog
 * (full item record → image or PDF drawing path).
 */
export function useContractPartCoverFallback(contracts: Contract[]): Record<string, string> {
  const [byPartKey, setByPartKey] = useState<Record<string, string>>({});

  const missingKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const c of contracts) {
      if (c.partCoverPath) continue;
      const key = normPartKey(c.partNo);
      if (key) keys.add(key);
    }
    return [...keys];
  }, [contracts]);

  useEffect(() => {
    if (!missingKeys.length) {
      setByPartKey({});
      return;
    }

    let cancelled = false;
    (async () => {
      const next: Record<string, string> = {};
      await Promise.all(
        missingKeys.map(async (key) => {
          const row = contracts.find((c) => normPartKey(c.partNo) === key);
          if (!row) return;
          try {
            let catalogId = row.partCatalogItemId ?? null;
            if (!catalogId) {
              const hit = await itemService.checkNameExists(row.partNo || key);
              catalogId = hit.item?.id ?? null;
            }
            if (!catalogId) return;
            const item = await itemService.getById(catalogId);
            const path = resolveCatalogItemCoverPath(item);
            if (path) next[key] = path;
          } catch {
            /* ignore per-row failures */
          }
        })
      );
      if (!cancelled) setByPartKey(next);
    })();

    return () => {
      cancelled = true;
    };
  }, [contracts, missingKeys]);

  return byPartKey;
}