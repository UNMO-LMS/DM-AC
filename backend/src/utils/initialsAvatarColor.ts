import { AppDataSource } from "../config/data-source";

/** Keep in sync with `frontend/src/lib/avatarPresets.ts`. */
const INITIALS_AVATAR_ID = "initials";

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

export function initialsColorForUser(userId: string | number): string {
  const seed = initialsSeed(userId);
  const hue = (seed * 137) % 360;
  const sat = 55 + (seed % 21);
  const light = 34 + ((seed * 3) % 10);
  return hslToHex(hue, sat, light);
}

export function initialsPresetForUser(userId: string | number): string {
  return `${INITIALS_AVATAR_ID}|${initialsColorForUser(userId)}`;
}

export function isInitialsAvatar(avatarPresetId?: string | null): boolean {
  const value = String(avatarPresetId || "").trim().toLowerCase();
  return value === INITIALS_AVATAR_ID || value.startsWith(`${INITIALS_AVATAR_ID}|`) || value.startsWith(`${INITIALS_AVATAR_ID}#`);
}

/** Picture presets pass through. Initials are rewritten to this employee's own color. */
export function stampInitialsAvatarPreset(
  preset: string | null | undefined,
  userId: string | number
): string | null {
  if (preset == null) return null;
  const raw = String(preset).trim();
  if (!raw) return null;
  if (!isInitialsAvatar(raw)) return raw;
  return initialsPresetForUser(userId);
}

/** Give existing initials avatars their employee color so every screen matches. */
export async function backfillInitialsAvatarColors(): Promise<number> {
  const rows: { id: number; avatar_preset_id: string }[] = await AppDataSource.query(
    `SELECT id, avatar_preset_id FROM users
     WHERE avatar_preset_id IS NOT NULL
       AND (
         LOWER(avatar_preset_id) = 'initials'
         OR LOWER(avatar_preset_id) LIKE 'initials|%'
         OR LOWER(avatar_preset_id) LIKE 'initials#%'
       )`
  );
  let updated = 0;
  for (const row of rows) {
    const next = initialsPresetForUser(row.id);
    if (String(row.avatar_preset_id) === next) continue;
    await AppDataSource.query(`UPDATE users SET avatar_preset_id = ? WHERE id = ?`, [next, row.id]);
    updated += 1;
  }
  return updated;
}
