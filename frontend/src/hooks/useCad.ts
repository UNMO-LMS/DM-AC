import { useCallback, useEffect, useState } from "react";
import { cadService } from "../api/cadService";
import type { CadModel } from "../types/cad.types";

export function useCad(itemId: number | string | null) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [models, setModels] = useState<CadModel[]>([]);

  const refetch = useCallback(async (opts?: { silent?: boolean }) => {
    if (!itemId) return;
    const silent = opts?.silent === true;
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const list = await cadService.listItemModels(itemId);
      setModels(list);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Failed to load CAD models");
      if (!silent) setModels([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [itemId]);

  useEffect(() => {
    if (!itemId) return;
    refetch();
  }, [itemId, refetch]);

  return { loading, error, models, refetch };
}

