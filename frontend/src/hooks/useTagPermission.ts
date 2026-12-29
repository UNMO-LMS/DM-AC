import { useEffect, useState } from "react";
import {
  workflowService,
  type EntityPermissions,
  type SectionPermission,
} from "../api/workflowService";

const DEFAULT_PERM: SectionPermission = {
  hasPermission: true,
  enforcementMode: "warn",
  requiredTagIds: [],
  requiredTagNames: [],
  isFieldOverride: false,
};

export function useEntityPermissions(entityType: string) {
  const [data, setData] = useState<EntityPermissions>({
    sections: {},
    fields: {},
    pageTags: [],
    allPageTags: [],
  });
  const [loading, setLoading] = useState(Boolean(entityType));

  useEffect(() => {
    let cancelled = false;
    if (!entityType) {
      setData({ sections: {}, fields: {}, pageTags: [], allPageTags: [] });
      setLoading(false);
      return;
    }
    setLoading(true);
    workflowService
      .myPermissions(entityType)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {
        if (!cancelled) {
          setData({ sections: {}, fields: {}, pageTags: [], allPageTags: [] });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [entityType]);

  return { permissions: data, loading };
}

export function useTagPermission(
  entityType: string,
  sectionKey: string,
  fieldKey?: string
) {
  const [perm, setPerm] = useState<SectionPermission>(DEFAULT_PERM);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!entityType || !sectionKey) {
      setPerm(DEFAULT_PERM);
      setLoading(false);
      return;
    }
    setLoading(true);
    workflowService
      .myPermissions(entityType)
      .then(({ sections, fields }) => {
        if (cancelled) return;
        const fieldPerm = fieldKey ? fields?.[`${sectionKey}.${fieldKey}`] : undefined;
        setPerm(fieldPerm ?? sections[sectionKey] ?? DEFAULT_PERM);
      })
      .catch(() => {
        if (!cancelled) {
          setPerm({
            hasPermission: false,
            enforcementMode: "warn",
            requiredTagIds: [],
            requiredTagNames: [],
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [entityType, sectionKey, fieldKey]);

  const requiredTagName =
    perm.requiredTagNames.length > 0
      ? perm.requiredTagNames.join(", ")
      : perm.requiredTagName || null;

  return {
    hasPermission: perm.hasPermission,
    enforcementMode: perm.enforcementMode ?? "warn",
    isFieldOverride: Boolean(perm.isFieldOverride),
    requiredTagNames: perm.requiredTagNames,
    requiredTagName,
    requiredTagIds: perm.requiredTagIds,
    loading,
  };
}
