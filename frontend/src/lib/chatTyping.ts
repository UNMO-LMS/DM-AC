import { useSyncExternalStore } from "react";

/** Who is typing in which room. Demo data feeds it today; a live "typing" event can call setTyping the same way. */
export interface Typer {
  name: string;
  /** Set once the reply exists, so the dots stay until that message is on screen. */
  untilMessageId?: string;
}

const EXPIRE_MS = 15_000;
const rooms = new Map<string, Typer>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const listeners = new Set<() => void>();

export function setTyping(roomId: string, typer: Typer | null) {
  clearTimeout(timers.get(roomId));
  if (typer) {
    rooms.set(roomId, typer);
    timers.set(roomId, setTimeout(() => setTyping(roomId, null), EXPIRE_MS));
  } else {
    rooms.delete(roomId);
  }
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

export function useTyper(roomId: string | null): Typer | null {
  return useSyncExternalStore(subscribe, () => (roomId ? (rooms.get(roomId) ?? null) : null));
}
