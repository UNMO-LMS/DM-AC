import { api } from "../lib/api";
import type { ApiCalendarEvent } from "../types/calendar.types";

export const calendarService = {
  getAll: async (): Promise<ApiCalendarEvent[]> => {
    const res = await api.get("/api/calendar-events/all");
    return res.data?.events ?? [];
  },

  search: async (q: string): Promise<ApiCalendarEvent[]> => {
    const res = await api.get(`/api/calendar-events/search?q=${encodeURIComponent(q)}`);
    return res.data?.events ?? [];
  },

  getOne: async (id: number | string): Promise<ApiCalendarEvent> => {
    const res = await api.get(`/api/calendar-events/${id}`);
    return res.data?.event;
  },

  create: async (payload: Record<string, unknown>) => {
    const res = await api.post("/api/calendar-events/create", payload);
    return res.data;
  },

  update: async (id: number | string, payload: Record<string, unknown>) => {
    const res = await api.put(`/api/calendar-events/update/${id}`, payload);
    return res.data;
  },

  delete: async (id: number | string) => {
    const res = await api.delete(`/api/calendar-events/delete/${id}`);
    return res.data;
  },

  markComplete: async (id: number | string, completed = true) => {
    const res = await api.put(`/api/calendar-events/update/${id}`, { isCompleted: completed });
    return res.data;
  },
};
