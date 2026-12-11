import { useCallback, useEffect, useState } from "react";
import { workflowService } from "../api/workflowService";

export type WorkflowPageTag = {
  id: number;
  name: string;
  scope?: "full_page" | "section";
  sectionKeys?: string[];
  members?: {
    employeeId: number;
    name: string;
    avatarUrl?: string | null;
    avatarPresetId?: string | null;
    priorityOrder: number;
  }[];
};

export function useWorkflowPageTags(entityType: string, refreshKey = 0) {
  const [fullPageTags, setFullPageTags] = useState<WorkflowPageTag[]>([]);
  const [allTags, setAllTags] = useState<WorkflowPageTag[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!entityType) {
      setFullPageTags([]);
      setAllTags([]);
      setLoading(false);
      return;
    }
    if (!opts?.silent) setLoading(true);
    try {
      const data = await workflowService.entityPageTags(entityType);
      setFullPageTags((data.fullPageTags ?? []) as WorkflowPageTag[]);
      setAllTags((data.allTags ?? data.tags ?? []) as WorkflowPageTag[]);
    } catch {
      setFullPageTags([]);
      setAllTags([]);
    } finally {
      setLoading(false);
    }
  }, [entityType]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  useEffect(() => {
    const onFocus = () => void load({ silent: true });
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  const displayTags = fullPageTags.length ? fullPageTags : allTags;

  return { fullPageTags, allTags, displayTags, loading, refetch: load };
}
