import { useEffect, useState } from "react";
import { workflowService, type SectionPermission } from "../api/workflowService";

export function useTagPermission(entityType: string, sectionKey: string) {
  const [perm, setPerm] = useState<SectionPermission>({
    hasPermission: true,
    requiredTagIds: [],
    requiredTagNames: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!entityType || !sectionKey) {
      setPerm({ hasPermission: true, requiredTagIds: [], requiredTagNames: [] });
      setLoading(false);
      return;
    }
    setLoading(true);
    workflowService
      .myPermissions(entityType)
      .then(({ sections }) => {
        if (cancelled) return;
        setPerm(
          sections[sectionKey] ?? {
            hasPermission: true,
            requiredTagIds: [],
            requiredTagNames: [],
          }
        );
      })
      .catch(() => {
        if (!cancelled) {
          setPerm({ hasPermission: false, requiredTagIds: [], requiredTagNames: [] });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [entityType, sectionKey]);

  const requiredTagName =
    perm.requiredTagNames.length > 0 ? perm.requiredTagNames.join(", ") : perm.requiredTagName || null;

  return {
    hasPermission: perm.hasPermission,
    requiredTagNames: perm.requiredTagNames,
    requiredTagName,
    requiredTagIds: perm.requiredTagIds,
    loading,
  };
}
