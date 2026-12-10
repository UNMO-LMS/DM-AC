import { useCallback, useEffect, useState } from "react";
import { workflowService } from "../api/workflowService";

export function useSectionAccess(
  entityType: string,
  entityId: number | null | undefined,
  sectionKey: string,
  enabled = true
) {
  const [allowed, setAllowed] = useState(true);
  const [reason, setReason] = useState<string | undefined>();
  const [canHandoff, setCanHandoff] = useState(false);
  const [tagId, setTagId] = useState<number | null>(null);
  const [settled, setSettled] = useState(false);
  const [loading, setLoading] = useState(false);

  const refetch = useCallback(() => {
    if (!enabled || !entityType || !entityId || !sectionKey) {
      setAllowed(true);
      setReason(undefined);
      setCanHandoff(false);
      setTagId(null);
      setSettled(false);
      return Promise.resolve();
    }
    setLoading(true);
    return workflowService
      .sectionAccess(entityType, entityId, sectionKey)
      .then((res) => {
        setAllowed(res.allowed);
        setReason(res.reason);
        setCanHandoff(Boolean(res.canHandoff));
        setTagId(res.tagId ?? null);
        setSettled(Boolean(res.settled));
      })
      .catch(() => {
        setAllowed(true);
        setReason(undefined);
        setCanHandoff(false);
        setTagId(null);
        setSettled(false);
      })
      .finally(() => setLoading(false));
  }, [enabled, entityType, entityId, sectionKey]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  return { allowed, reason, canHandoff, tagId, settled, loading, refetch };
}
