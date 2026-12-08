import { useCallback, useEffect, useState } from "react";
import { contractService } from "../api/contractService";
import type { Contract } from "../types/contract.types";

export function useContracts() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [contracts, setContracts] = useState<Contract[]>([]);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await contractService.getAll();
      setContracts(list);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Failed to load contracts");
      setContracts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const stats = {
    total: contracts.length,
    pending: contracts.filter((c) => {
      if (isContractCancelled(c)) return false;
      return normalizeContractStatus(c) === "pending";
    }).length,
    approved: contracts.filter((c) => {
      if (isContractCancelled(c)) return false;
      return normalizeContractStatus(c) === "approved";
    }).length,
    cancelled: contracts.filter((c) => isContractCancelled(c)).length,
  };

  return { loading, error, contracts, stats, refetch };
}

export function isContractCancelled(c: Contract): boolean {
  const cancel = String(c.cancellation || "").trim().toLowerCase();
  if (cancel === "yes" || cancel === "true" || cancel === "1") return true;
  return normalizeContractStatus(c) === "cancelled";
}

export function normalizeContractStatus(c: Contract): string {
  if (c.quotationContext?.isRejected) return "rejected";
  const raw = String(c.status || "").trim().toLowerCase();
  if (raw === "rejected") return "rejected";
  if (raw === "approved" || raw === "complete" || raw === "completed") return "approved";
  if (raw === "cancelled" || raw === "canceled") return "cancelled";
  if (c.is_completed === true) return "approved";
  return raw || "pending";
}
