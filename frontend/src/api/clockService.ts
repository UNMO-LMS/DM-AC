import { api } from "../lib/api";
import type {
  ClockActionResult,
  ClockPinVerifyResult,
  ClockSessionRow,
  KioskAuthUser,
} from "../types/clock.types";
import type { ClockSessionRecord } from "../types/employee.types";

export const clockService = {
  /** Deliberate tablet unlock — sets kiosk_token only (never touches auth_token). */
  unlockKioskDevice: async (email: string, password: string) => {
    const res = await api.post<{ ok: boolean; user?: KioskAuthUser; message?: string; kiosk?: boolean }>(
      "/api/kiosk/unlock",
      { email, password }
    );
    return res.data;
  },

  getKioskDeviceStatus: async () => {
    const res = await api.get<{ ok: boolean; kiosk?: boolean; user?: KioskAuthUser }>("/api/kiosk/status");
    return res.data;
  },

  lockKioskDevice: async () => {
    const res = await api.post("/api/kiosk/lock");
    return res.data;
  },

  refreshKioskDevice: async () => {
    const res = await api.post("/api/kiosk/refresh");
    return res.data;
  },

  /** Normal session check (auth_token). */
  getSession: async () => {
    const res = await api.get<{ ok: boolean; user?: KioskAuthUser; kioskMode?: boolean }>("/api/auth/me");
    return res.data;
  },

  validatePin: async (pin: string): Promise<ClockPinVerifyResult> => {
    const res = await api.post<ClockPinVerifyResult>("/api/auth/validate-pin", { pin });
    return res.data;
  },

  clockIn: async (
    userId: number,
    location?: { lat: number; lng: number } | null,
    photoData?: string | null
  ): Promise<ClockActionResult> => {
    const res = await api.post<ClockActionResult>("/api/clock/clock-in", { userId, location, photoData });
    return res.data;
  },

  clockOut: async (
    userId: number,
    location?: { lat: number; lng: number } | null,
    photoData?: string | null
  ): Promise<ClockActionResult> => {
    const res = await api.post<ClockActionResult>("/api/clock/clock-out", { userId, location, photoData });
    return res.data;
  },

  machineCheck: async (
    userId: number,
    location?: { lat: number; lng: number } | null,
    photoData?: string | null
  ): Promise<ClockActionResult> => {
    const res = await api.post<ClockActionResult>("/api/clock/machine-check", { userId, location, photoData });
    return res.data;
  },

  getRecords: async (params?: {
    from?: string;
    to?: string;
    userId?: number;
  }): Promise<ClockSessionRecord[]> => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set("from", params.from);
    if (params?.to) qs.set("to", params.to);
    if (params?.userId) qs.set("userId", String(params.userId));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const res = await api.get(`/api/clock/records${suffix}`);
    const rows: ClockSessionRow[] = res.data?.records ?? [];
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId ?? 0,
      fullName: r.fullName ?? "",
      role: r.role ?? "",
      date: r.date,
      clockInAt: r.clockInAt,
      clockOutAt: r.clockOutAt ?? null,
      clockOutDisplay: r.clockOutDisplay ?? null,
      entryType: r.entryType ?? "attendance",
      clockInLocation: r.clockInLocation ?? null,
      clockInPhotoUrl: r.clockInPhotoUrl ?? null,
      clockOutLocation: r.clockOutLocation ?? null,
      clockOutPhotoUrl: r.clockOutPhotoUrl ?? null,
      durationMinutes: r.durationMinutes ?? null,
      totalMinutes: r.totalMinutes ?? null,
    }));
  },

  createSession: async (payload: {
    userId: number;
    date: string;
    clockInAt: string;
    clockOutAt?: string | null;
  }) => {
    const res = await api.post("/api/clock/sessions", payload);
    return res.data;
  },

  updateSession: async (
    id: number,
    payload: { date?: string; clockInAt?: string; clockOutAt?: string | null }
  ) => {
    const res = await api.put(`/api/clock/sessions/${id}`, payload);
    return res.data;
  },

  deleteSession: async (id: number) => {
    const res = await api.delete(`/api/clock/sessions/${id}`);
    return res.data;
  },
};
