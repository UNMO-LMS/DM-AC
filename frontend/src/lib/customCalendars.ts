/** User ke banaye hue calendars. Sirf frontend: browser ke localStorage mein save hote hain. */
import { useSyncExternalStore } from "react";

export type CalendarGroup = "my" | "team" | "other";

export interface CustomCalendar {
  id: string;
  name: string;
  color: string;
  charm: string;
  group: CalendarGroup;
  visible: boolean;
}

export const GROUP_LABELS: Record<CalendarGroup, string> = {
  my: "My calendars",
  team: "Team calendars",
  other: "Other calendars",
};

const KEY = "mrp:custom-calendars";
const listeners = new Set<() => void>();

function read(): CustomCalendar[] {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(data) ? data.filter((c) => c && c.id && typeof c.name === "string") : [];
  } catch {
    return [];
  }
}

let cache = read();

function write(next: CustomCalendar[]) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full ya blocked: list is session tak rahegi */
  }
  listeners.forEach((l) => l());
}

window.addEventListener("storage", (e) => {
  if (e.key !== KEY) return;
  cache = read();
  listeners.forEach((l) => l());
});

export function useCustomCalendars() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => cache,
  );
}

export const calendarNameTaken = (name: string, exceptId?: string) =>
  cache.some((c) => c.id !== exceptId && c.name.trim().toLowerCase() === name.trim().toLowerCase());

export const addCalendar = (data: Omit<CustomCalendar, "id" | "visible">) =>
  write([...cache, { ...data, name: data.name.trim(), id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, visible: true }]);

export const updateCalendar = (id: string, patch: Partial<CustomCalendar>) =>
  write(cache.map((c) => (c.id === id ? { ...c, ...patch } : c)));

export const removeCalendar = (id: string) => write(cache.filter((c) => c.id !== id));
