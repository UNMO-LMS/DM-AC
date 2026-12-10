import { useCallback, useEffect, useState } from "react";
import { workflowService } from "../api/workflowService";

export function useSectionUnlock(entityType: string, entityId: number | null | undefined) {
  const [sections, setSections] = useState<
    Record<string, { unlocked: boolean; missingPrerequisites: string[] }>
  >({});
  const [loading, setLoading] = useState(false);

  const refetch = useCallback(() => {
    if (!entityType || !entityId) {
      setSections({});
      return Promise.resolve();
    }
    setLoading(true);
    return workflowService
      .sectionUnlock(entityType, entityId)
      .then(setSections)
      .catch(() => setSections({}))
      .finally(() => setLoading(false));
  }, [entityType, entityId]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const isUnlocked = (sectionKey: string) => sections[sectionKey]?.unlocked ?? true;

  return { sections, loading, isUnlocked, refetch };
}
