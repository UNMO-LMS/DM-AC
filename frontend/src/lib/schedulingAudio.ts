import type { SchedulingSoundEvent } from "./schedulingSoundPreferences";
import {
  isSoundEventEnabled,
  loadSchedulingSoundPrefs,
  type SchedulingSoundPrefs,
} from "./schedulingSoundPreferences";

const UNLOCK_KEY = "schedulingAudioUnlocked";

let ctx: AudioContext | null = null;
let unlocked = false;
let lastPlayAt = 0;
const MIN_GAP_MS = 220;
let cachedPrefs: SchedulingSoundPrefs = loadSchedulingSoundPrefs();

function getCtx(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  return ctx;
}

export function refreshSchedulingSoundPrefs(): SchedulingSoundPrefs {
  cachedPrefs = loadSchedulingSoundPrefs();
  return cachedPrefs;
}

export function getSchedulingSoundPrefs(): SchedulingSoundPrefs {
  return cachedPrefs;
}

export function isSchedulingAudioUnlocked(): boolean {
  if (unlocked) return true;
  try {
    return sessionStorage.getItem(UNLOCK_KEY) === "1";
  } catch {
    return false;
  }
}

/** Call from a user gesture (click/tap) before playing sounds. */
export async function unlockSchedulingAudio(): Promise<boolean> {
  try {
    const audio = getCtx();
    if (audio.state === "suspended") await audio.resume();
    unlocked = true;
    sessionStorage.setItem(UNLOCK_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

function getPitchMultiplier(pitch?: string): number {
  switch (pitch) {
    case "crisp":
      return 1.45;
    case "high":
      return 1.25;
    case "standard":
    default:
      return 1.0;
  }
}

function tone(
  frequency: number,
  durationSec: number,
  startOffsetSec: number,
  type: OscillatorType = "triangle",
  customGain?: number,
  prefs?: SchedulingSoundPrefs
) {
  const p = prefs ?? cachedPrefs;
  const userVol = typeof p.volume === "number" ? Math.min(100, Math.max(0, p.volume)) : 80;
  if (userVol <= 0) return;

  const pitchMult = getPitchMultiplier(p.pitch);
  const actualFreq = frequency * pitchMult;

  // Map 0..100 volume to 0..0.45 gain (much more audible and crisp without digital distortion)
  const baseGain = customGain !== undefined ? customGain : 0.42;
  const targetGain = Math.max(0.0001, (userVol / 100) * baseGain);

  const audio = getCtx();
  const t0 = audio.currentTime + startOffsetSec;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(actualFreq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(targetGain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
  osc.connect(g);
  g.connect(audio.destination);
  osc.start(t0);
  osc.stop(t0 + durationSec + 0.05);
}

function playOpCreated(prefs?: SchedulingSoundPrefs) {
  tone(880, 0.12, 0, "triangle", undefined, prefs);
  tone(1174, 0.14, 0.09, "triangle", undefined, prefs);
}

function playOpCompleted(prefs?: SchedulingSoundPrefs) {
  tone(587, 0.13, 0, "triangle", undefined, prefs);
  tone(880, 0.18, 0.11, "triangle", undefined, prefs);
}

function playJobMoved(prefs?: SchedulingSoundPrefs) {
  tone(659, 0.08, 0, "triangle", undefined, prefs);
  tone(880, 0.08, 0.07, "triangle", undefined, prefs);
  tone(1046, 0.14, 0.14, "triangle", undefined, prefs);
}

/** Test sound bypasses rate-limiting and mute so user can immediately hear volume/pitch changes. */
export function testSchedulingSound(
  event: SchedulingSoundEvent = "op_created",
  prefs?: SchedulingSoundPrefs
): void {
  const p = prefs ?? cachedPrefs;
  try {
    const audio = getCtx();
    if (audio.state === "suspended") void audio.resume();
    unlocked = true;
    switch (event) {
      case "op_created":
        playOpCreated(p);
        break;
      case "op_completed":
        playOpCompleted(p);
        break;
      case "job_moved":
        playJobMoved(p);
        break;
      default:
        playOpCreated(p);
        break;
    }
  } catch {
    /* ignore playback errors */
  }
}

export function playSchedulingSound(event: SchedulingSoundEvent, prefs?: SchedulingSoundPrefs): void {
  const p = prefs ?? cachedPrefs;
  if (!isSchedulingAudioUnlocked()) return;
  if (!isSoundEventEnabled(p, event)) return;

  const now = Date.now();
  if (now - lastPlayAt < MIN_GAP_MS) return;
  lastPlayAt = now;

  try {
    const audio = getCtx();
    if (audio.state === "suspended") void audio.resume();
    switch (event) {
      case "op_created":
        playOpCreated(p);
        break;
      case "op_completed":
        playOpCompleted(p);
        break;
      case "job_moved":
        playJobMoved(p);
        break;
      default:
        break;
    }
  } catch {
    /* ignore playback errors */
  }
}
