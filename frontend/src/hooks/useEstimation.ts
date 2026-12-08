import { useCallback, useState } from "react";
import { estimationService } from "../api/estimationService";
import type {
  EstimateBomLine,
  EstimateRoutingOp,
  EstimationSession,
} from "../types/estimation.types";

export function useEstimation() {
  const [session, setSession] = useState<EstimationSession | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((s: EstimationSession | undefined | null) => {
    if (s) setSession(s);
  }, []);

  const createSession = useCallback(
    async (payload: {
      file: File;
      itemName: string;
      specification: string;
      quantity: number;
      material: string;
    }) => {
      setLoading(true);
      setError(null);
      try {
        const form = new FormData();
        form.append("drawing", payload.file);
        form.append("itemName", payload.itemName);
        form.append("specification", payload.specification);
        form.append("quantity", String(payload.quantity));
        form.append("material", payload.material);
        const res = await estimationService.createSession(form);
        if (!res.ok || !res.data) {
          throw new Error(res.message || "Failed to create estimate");
        }
        apply(res.data);
        return res.data;
      } catch (e: any) {
        const msg =
          e?.response?.data?.message || e?.message || "Upload failed";
        setError(msg);
        throw new Error(msg);
      } finally {
        setLoading(false);
      }
    },
    [apply]
  );

  const loadSession = useCallback(
    async (id: number) => {
      setLoading(true);
      setError(null);
      try {
        const res = await estimationService.getSession(id);
        if (!res.ok || !res.data) throw new Error(res.message || "Not found");
        apply(res.data);
        return res.data;
      } catch (e: any) {
        const msg = e?.response?.data?.message || e?.message || "Load failed";
        setError(msg);
        throw new Error(msg);
      } finally {
        setLoading(false);
      }
    },
    [apply]
  );

  const scan = useCallback(async (id: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await estimationService.scan(id);
      apply(res.data || null);
      if (!res.ok) setError(res.message || "Scan failed");
      return res;
    } catch (e: any) {
      const msg = e?.response?.data?.message || e?.message || "Scan failed";
      setError(msg);
      throw new Error(msg);
    } finally {
      setLoading(false);
    }
  }, [apply]);

  const confirm = useCallback(
    async (
      id: number,
      body: {
        material?: string;
        grade?: string | null;
        tolerances?: string;
        threads?: string;
        acceptUnknownGrade?: boolean;
      }
    ) => {
      setLoading(true);
      try {
        const res = await estimationService.confirm(id, body);
        apply(res.data || null);
        return res;
      } finally {
        setLoading(false);
      }
    },
    [apply]
  );

  const saveBomRouting = useCallback(
    async (id: number, bom: EstimateBomLine[], routing: EstimateRoutingOp[]) => {
      const res = await estimationService.putBomRouting(id, bom, routing);
      apply(res.data || null);
      return res;
    },
    [apply]
  );

  const cost = useCallback(
    async (id: number, quantity?: number) => {
      setLoading(true);
      try {
        const res = await estimationService.cost(id, quantity);
        apply(res.data || null);
        return res;
      } finally {
        setLoading(false);
      }
    },
    [apply]
  );

  const chat = useCallback(
    async (id: number, message: string) => {
      setLoading(true);
      try {
        const res = await estimationService.chat(id, message);
        apply(res.data || null);
        return res;
      } finally {
        setLoading(false);
      }
    },
    [apply]
  );

  const patchForm = useCallback(
    async (
      id: number,
      patch: Partial<{
        itemName: string;
        specification: string;
        quantity: number;
        material: string;
        grade: string;
      }>
    ) => {
      const res = await estimationService.patchSession(id, patch);
      apply(res.data || null);
      return res;
    },
    [apply]
  );

  return {
    session,
    setSession,
    loading,
    error,
    setError,
    createSession,
    loadSession,
    scan,
    confirm,
    saveBomRouting,
    cost,
    chat,
    patchForm,
  };
}
