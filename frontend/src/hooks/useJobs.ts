import { useCallback, useEffect, useState } from "react";
import { jobService } from "../api/jobService";
import { computeJobStats } from "../lib/jobUtils";
import type { JobListItem } from "../types/job.types";

export function useJobs(filter?: string, origin?: string) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<JobListItem[]>([]);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await jobService.getAll(undefined, filter, origin);
      setJobs(list);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Failed to load jobs");
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }, [filter, origin]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const typeFilter =
    filter === "operations" ? "operations" : filter === "all" ? "all" : "production";
  const stats = computeJobStats(jobs, typeFilter);

  return { loading, error, jobs, stats, refetch };
}
