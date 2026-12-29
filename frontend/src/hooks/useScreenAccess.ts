import { useCallback, useEffect, useSyncExternalStore } from "react";
import { workflowService, type ScreenAccess } from "../api/workflowService";

/**
 * One request per record, shared by every chip and gate on the page.
 * Call refreshScreenAccess after a save or a pass so tasks and owners stay current.
 */
type Entry = { data: ScreenAccess | null; loading: boolean; inflight?: Promise<void> };

const store = new Map<string, Entry>();
const listeners = new Map<string, Set<() => void>>();
const EMPTY: Entry = { data: null, loading: true };

const keyFor = (entityType: string, entityId?: number | null) => `${entityType}:${entityId || "new"}`;

function emit(key: string) {
  listeners.get(key)?.forEach((fn) => fn());
}

function load(entityType: string, entityId?: number | null): Promise<void> {
  const key = keyFor(entityType, entityId);
  const prev = store.get(key);
  if (prev?.inflight) return prev.inflight;
  const inflight = workflowService
    .screenAccess(entityType, entityId)
    .then((data) => {
      store.set(key, { data, loading: false });
    })
    .catch(() => {
      // Keep what we had: a failed refresh must not hide tags that were showing.
      store.set(key, { data: prev?.data ?? null, loading: false });
    })
    .finally(() => emit(key));
  store.set(key, { data: prev?.data ?? null, loading: !prev?.data, inflight });
  emit(key);
  return inflight;
}

export function refreshScreenAccess(entityType: string, entityId?: number | null) {
  return load(entityType, entityId);
}

export function useScreenAccess(entityType: string | null, entityId?: number | null) {
  const key = entityType ? keyFor(entityType, entityId) : "";

  const subscribe = useCallback(
    (fn: () => void) => {
      if (!key) return () => {};
      const set = listeners.get(key) || new Set();
      set.add(fn);
      listeners.set(key, set);
      return () => set.delete(fn);
    },
    [key]
  );
  const entry = useSyncExternalStore(subscribe, () => (key ? store.get(key) || EMPTY : EMPTY));

  useEffect(() => {
    if (entityType && !store.get(key)?.data) void load(entityType, entityId);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(
    () => (entityType ? load(entityType, entityId) : Promise.resolve()),
    [entityType, entityId]
  );
  return { access: entry.data, loading: entry.loading, refresh };
}
