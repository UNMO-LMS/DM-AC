import { useCallback, useEffect, useState } from "react";
import { machinistPortalService } from "../api/machinistPortalService";
import type { MachinistAssignment, MachinistMachine, MachinistStatusCounts, MachinistStatusTab } from "../types/machinist.types";

export function useMachinistPortal(
  statusTab: MachinistStatusTab,
  search = "",
  machineId?: number,
  runnableOnly = false
) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assignments, setAssignments] = useState<MachinistAssignment[]>([]);
  const [machines, setMachines] = useState<MachinistMachine[]>([]);
  const [statusCounts, setStatusCounts] = useState<MachinistStatusCounts>({
    ready: 0,
    running: 0,
    pending: 0,
    complete: 0,
  });
  const [debouncedSearch, setDebouncedSearch] = useState(search);

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(handle);
  }, [search]);

  const refetch = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!opts?.quiet) setLoading(true);
    setError(null);
    try {
      const status = statusTab === "all" ? undefined : statusTab;
      const data = await machinistPortalService.getJobs({
        status,
        search: debouncedSearch.trim() || undefined,
        machineId,
        runnableOnly,
      });
      setAssignments(data.assignments);
      setMachines(data.machines);
      setStatusCounts(data.statusCounts);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Failed to load assignments");
      if (!opts?.quiet) {
        setAssignments([]);
      }
    } finally {
      if (!opts?.quiet) setLoading(false);
    }
  }, [statusTab, debouncedSearch, machineId, runnableOnly]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { loading, error, assignments, machines, statusCounts, refetch };
}
