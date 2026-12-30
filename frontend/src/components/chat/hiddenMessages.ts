import { useSyncExternalStore } from "react";
import { isDemoId } from "../../api/demo/chatDemo";

/** "Delete for me": the message is only hidden for this user in this browser. The server copy is not touched. */
const key = (userId: unknown) => `tc.hidden.v1.${userId}`;
const cache = new Map<string, Set<string>>();
const listeners = new Set<() => void>();

function load(userId: unknown): Set<string> {
  const k = key(userId);
  let set = cache.get(k);
  if (!set) {
    try {
      set = new Set<string>(JSON.parse(localStorage.getItem(k) || "[]"));
    } catch {
      set = new Set<string>();
    }
    cache.set(k, set);
  }
  return set;
}

export function hideForMe(userId: unknown, messageId: string) {
  const next = new Set(load(userId)).add(messageId);
  cache.set(key(userId), next);
  try {
    // Demo ids repeat after a reload, so they are never saved.
    localStorage.setItem(key(userId), JSON.stringify([...next].filter((id) => !isDemoId(id))));
  } catch {
    // Storage full or blocked: the message stays hidden until the page is reloaded.
  }
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

export function useHidden(userId: unknown): Set<string> {
  return useSyncExternalStore(subscribe, () => load(userId));
}
