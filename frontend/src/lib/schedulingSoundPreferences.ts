export type SchedulingSoundEvent = "op_created" | "op_completed" | "job_moved";

export type SchedulingPitch = "standard" | "high" | "crisp";

export type SchedulingSoundPrefs = {
  /** Master switch — when false, no scheduling sounds play. */
  master: boolean;
  /** Volume from 0 to 100 (default 80). */
  volume: number;
  /** Pitch/Frequency profile: standard (1.0x), high (1.25x), crisp (1.45x). */
  pitch: SchedulingPitch;
  opCreated: boolean;
  opCompleted: boolean;
  jobMoved: boolean;
};

const PREFS_KEY = "schedulingSoundPrefs";

export const DEFAULT_SCHEDULING_SOUND_PREFS: SchedulingSoundPrefs = {
  master: true,
  volume: 80,
  pitch: "high",
  opCreated: true,
  opCompleted: true,
  jobMoved: true,
};

export function loadSchedulingSoundPrefs(): SchedulingSoundPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_SCHEDULING_SOUND_PREFS };
    const parsed = JSON.parse(raw) as Partial<SchedulingSoundPrefs>;
    const vol =
      typeof parsed.volume === "number" && !isNaN(parsed.volume)
        ? Math.min(100, Math.max(0, Math.round(parsed.volume)))
        : 80;
    const pitch: SchedulingPitch =
      parsed.pitch === "standard" || parsed.pitch === "crisp" || parsed.pitch === "high"
        ? parsed.pitch
        : "high";
    return {
      master: parsed.master !== false,
      volume: vol,
      pitch,
      opCreated: parsed.opCreated !== false,
      opCompleted: parsed.opCompleted !== false,
      jobMoved: parsed.jobMoved !== false,
    };
  } catch {
    return { ...DEFAULT_SCHEDULING_SOUND_PREFS };
  }
}

export function saveSchedulingSoundPrefs(prefs: SchedulingSoundPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

export function isSoundEventEnabled(prefs: SchedulingSoundPrefs, event: SchedulingSoundEvent): boolean {
  if (!prefs.master) return false;
  switch (event) {
    case "op_created":
      return prefs.opCreated;
    case "op_completed":
      return prefs.opCompleted;
    case "job_moved":
      return prefs.jobMoved;
    default:
      return true;
  }
}

export const SCHEDULING_SOUND_LABELS: Record<SchedulingSoundEvent, string> = {
  op_created: "Operation created / added to board",
  op_completed: "Operation completed",
  job_moved: "Job moved (machine or queue)",
};
