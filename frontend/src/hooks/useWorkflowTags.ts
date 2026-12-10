import { useCallback, useEffect, useState } from "react";
import { workflowService, type WorkflowTag } from "../api/workflowService";

export function useWorkflowTags() {
  const [tags, setTags] = useState<WorkflowTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setTags(await workflowService.listTags());
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Failed to load tags");
      setTags([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  return { tags, loading, error, refetch };
}
