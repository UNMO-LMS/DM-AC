// calendarCache: calendar data memory mein rehta hai, is liye page dobara foran khulta hai.
// Har visit par background mein fresh data bhi aata hai.
import { calendarService } from "../api/calendarService";
import type { ApiCalendarEvent, CalendarEvent } from "../types/calendar.types";
import { api } from "./api";
import { apiEventToCalendarEvent } from "./calendarUtils";
import { listenToAuthLogout } from "./profileSync";

let cache: CalendarEvent[] | null = null;
let inflight: Promise<CalendarEvent[]> | null = null;
let session = 0;
let started = 0;
let stored = 0;

export const getCachedCalendar = () => cache;

/** Login / logout par: ek user ka data doosre ko na dikhe. */
export function clearCalendarCache() {
  session += 1;
  cache = null;
  inflight = null;
}

/** force = save/delete ke baad: purani chalti request use nahi hoti. */
export function loadCalendar(force = false): Promise<CalendarEvent[]> {
  if (!force && inflight) return inflight;
  const mySession = session;
  const order = ++started;
  const request: Promise<CalendarEvent[]> = calendarService
    .getAll()
    .then((raw) => {
      const events = raw.map((e: ApiCalendarEvent) => apiEventToCalendarEvent(e));
      if (mySession === session && order > stored) {
        stored = order;
        cache = events;
      }
      return events;
    })
    .finally(() => {
      if (inflight === request) inflight = null;
    });
  inflight = request;
  return request;
}

export function prefetchCalendar() {
  if (!cache && !inflight) loadCalendar().catch(() => undefined);
}

api.interceptors.request.use((config) => {
  if (/\/(login|logout)/.test(config.url ?? "")) clearCalendarCache();
  return config;
});
listenToAuthLogout(clearCalendarCache);
