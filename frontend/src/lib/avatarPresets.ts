import avatar1 from "../assets/avatars/avatar-1.png";
import avatar2 from "../assets/avatars/avatar-2.png";
import avatar3 from "../assets/avatars/avatar-3.png";
import avatar4 from "../assets/avatars/avatar-4.png";
import avatar5 from "../assets/avatars/avatar-5.png";
import avatar6 from "../assets/avatars/avatar-6.png";
import avatar7 from "../assets/avatars/avatar-7.png";
import avatar8 from "../assets/avatars/avatar-8.png";
import avatar9 from "../assets/avatars/avatar-9.png";
import avatar10 from "../assets/avatars/avatar-10.png";
import avatar11 from "../assets/avatars/avatar-11.png";
import avatar12 from "../assets/avatars/avatar-12.png";
import avatar13 from "../assets/avatars/avatar-13.png";
import avatar14 from "../assets/avatars/avatar-14.png";
import avatar15 from "../assets/avatars/avatar-15.png";
import avatar16 from "../assets/avatars/avatar-16.png";
import avatar17 from "../assets/avatars/avatar-17.png";
import avatar18 from "../assets/avatars/avatar-18.png";
import avatar19 from "../assets/avatars/avatar-19.png";
import avatar20 from "../assets/avatars/avatar-20.png";
import avatar21 from "../assets/avatars/avatar-21.png";
import avatar22 from "../assets/avatars/avatar-22.png";
import avatar23 from "../assets/avatars/avatar-23.png";

/** Preset avatar IDs stored on users (`avatarPresetId`). */
export const AVATAR_PRESETS: { id: string; src: string }[] = [
  { id: "preset_1", src: avatar1 },
  { id: "preset_2", src: avatar2 },
  { id: "preset_3", src: avatar3 },
  { id: "preset_4", src: avatar4 },
  { id: "preset_5", src: avatar5 },
  { id: "preset_6", src: avatar6 },
  { id: "preset_7", src: avatar7 },
  { id: "preset_8", src: avatar8 },
  { id: "preset_9", src: avatar9 },
  { id: "preset_10", src: avatar10 },
  { id: "preset_11", src: avatar11 },
  { id: "preset_12", src: avatar12 },
  { id: "preset_13", src: avatar13 },
  { id: "preset_14", src: avatar14 },
  { id: "preset_15", src: avatar15 },
  { id: "preset_16", src: avatar16 },
  { id: "preset_17", src: avatar17 },
  { id: "preset_18", src: avatar18 },
  { id: "preset_19", src: avatar19 },
  { id: "preset_20", src: avatar20 },
  { id: "preset_21", src: avatar21 },
  { id: "preset_22", src: avatar22 },
  { id: "preset_23", src: avatar23 },
];

export const PRESET_AVATAR_MAP: Record<string, string> = Object.fromEntries(
  AVATAR_PRESETS.map((p) => [p.id, p.src])
);

/** Stored on `avatarPresetId` when the user wants initials instead of a picture. */
export const INITIALS_AVATAR_ID = "initials";

/** Keep in sync with `backend/src/utils/initialsAvatarColor.ts`. */
function initialsSeed(userId: string | number): number {
  const raw = String(userId).trim();
  const numeric = Number(raw);
  if (Number.isFinite(numeric) && numeric > 0 && String(Math.trunc(numeric)) === raw) {
    return Math.trunc(numeric);
  }
  let hash = 0;
  const text = `employee:${raw}`;
  for (let i = 0; i < text.length; i++) {
    hash = text.charCodeAt(i) + ((hash << 5) - hash);
    hash |= 0;
  }
  return Math.abs(hash) + 1;
}

function hslToHex(hue: number, sat: number, light: number): string {
  const s = sat / 100;
  const l = light / 100;
  const a = s * Math.min(l, 1 - l);
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color).toString(16).padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`.toUpperCase();
}

/** Stable background for this employee. Same id always returns the same color. */
export function initialsColorForUser(userId: string | number): string {
  const seed = initialsSeed(userId);
  const hue = (seed * 137) % 360;
  const sat = 55 + (seed % 21);
  const light = 34 + ((seed * 3) % 10);
  return hslToHex(hue, sat, light);
}

/** `initials|#RRGGBB` — the color travels with the preset so every screen matches. */
export function initialsPresetForUser(userId: string | number): string {
  return `${INITIALS_AVATAR_ID}|${initialsColorForUser(userId)}`;
}

export function initialsColorFromPreset(avatarPresetId?: string | null): string | null {
  const match = String(avatarPresetId || "").match(/#([0-9A-Fa-f]{6})/);
  return match ? `#${match[1].toUpperCase()}` : null;
}

/** Attach this employee's color when the choice is initials and a user id is known. */
export function withEmployeeInitialsColor(
  avatarPresetId?: string | null,
  userId?: string | number | null
): string | null {
  if (!avatarPresetId) return null;
  if (!isInitialsAvatar(avatarPresetId)) return avatarPresetId;
  if (initialsColorFromPreset(avatarPresetId)) return `${INITIALS_AVATAR_ID}|${initialsColorFromPreset(avatarPresetId)}`;
  if (userId != null && String(userId).trim() !== "") return initialsPresetForUser(userId);
  return INITIALS_AVATAR_ID;
}

export function isInitialsAvatar(avatarPresetId?: string | null): boolean {
  const value = String(avatarPresetId || "").trim().toLowerCase();
  return value === INITIALS_AVATAR_ID || value.startsWith(`${INITIALS_AVATAR_ID}|`) || value.startsWith(`${INITIALS_AVATAR_ID}#`);
}

/** Pick a stable decorative preset from a name when no avatar is set. */
export function presetIdFromName(name?: string | null): string {
  const n = (name || "?").trim();
  const code = n.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return AVATAR_PRESETS[code % AVATAR_PRESETS.length].id;
}
