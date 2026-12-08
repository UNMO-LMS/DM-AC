import { useCallback, useEffect, useState } from "react";
import { workflowService } from "../api/workflowService";

export function useSectionSequence(entityType: string) {
  const [sequence, setSequence] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const refetch = useCallback(() => {
    if (!entityType) {
      setSequence([]);
      return Promise.resolve([] as string[]);
    }
    setLoading(true);
    return workflowService
      .getSectionSequence(entityType)
      .then(setSequence)
      .catch(() => {
        setSequence([]);
        return [] as string[];
      })
      .finally(() => setLoading(false));
  }, [entityType]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const prerequisitesFor = (sectionKey: string) => {
    const idx = sequence.indexOf(sectionKey);
    if (idx <= 0) return [] as string[];
    return sequence.slice(0, idx);
  };

  return { sequence, loading, refetch, prerequisitesFor };
}
