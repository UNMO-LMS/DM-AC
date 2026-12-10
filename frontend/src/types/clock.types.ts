export interface ClockPinVerifyResult {
  ok: boolean;
  userId?: number;
  fullName?: string;
  message?: string;
  lockedOut?: boolean;
}

export interface ClockActionResult {
  ok: boolean;
  message?: string;
  alreadyClockedIn?: boolean;
  alreadyClockedOut?: boolean;
  clockInAt?: string;
  clockOutAt?: string;
  totalMinutes?: number;
  totalMinutesToday?: number;
}

export interface ClockSessionRow {
  id: number;
  userId?: number;
  fullName?: string;
  role?: string;
  date: string;
  clockInAt: string;
  clockOutAt?: string | null;
  clockOutDisplay?: string | null;
  entryType?: "attendance" | "machine_check" | string;
  clockInLocation?: string | null;
  clockInPhotoUrl?: string | null;
  clockOutLocation?: string | null;
  clockOutPhotoUrl?: string | null;
  durationMinutes?: number | null;
  totalMinutes?: number | null;
}

export type ClockMode = "in" | "out" | "machine_check";

export interface KioskAuthUser {
  id: number;
  fullName: string;
  role: string;
  kiosk?: boolean;
}
