import systemIcon from "../../assets/system-icon.png";
import { initialsColorFromPreset, isInitialsAvatar, PRESET_AVATAR_MAP, presetIdFromName } from "../../lib/avatarPresets";
import { EntityAvatar, type EntityAvatarSize } from "./EntityAvatar";

interface EmployeeAvatarProps {
  avatarUrl?: string | null;
  avatarPresetId?: string | null;
  name: string;
  size?: EntityAvatarSize;
  className?: string;
  /** Avoid flashing while the real user/avatar is still loading. */
  pending?: boolean;
}

function cleanUploadUrl(url?: string | null): string {
  if (url == null) return "";
  const trimmed = String(url).trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  if (lower === "null" || lower === "undefined" || lower === "none") return "";
  return trimmed;
}

/** Thin wrapper: employee image / preset / color initials via EntityAvatar. */
export function EmployeeAvatar({
  avatarUrl,
  avatarPresetId,
  name,
  size = "md",
  className = "",
  pending = false,
}: EmployeeAvatarProps) {
  const isSystem = name?.trim().toLowerCase() === "system";

  if (isSystem) {
    return (
      <EntityAvatar
        imageUrl={systemIcon}
        fallbackImageUrl={systemIcon}
        name="System"
        size={size}
        shape="circle"
        className={`${className} bg-black border border-gray-800 [&_img]:scale-135 [&_img]:object-cover overflow-hidden`}
        pending={pending}
      />
    );
  }

  if (isInitialsAvatar(avatarPresetId)) {
    return (
      <EntityAvatar
        name={name}
        accentColor={initialsColorFromPreset(avatarPresetId) ?? undefined}
        size={size}
        shape="circle"
        className={className}
        pending={pending}
      />
    );
  }

  const presetFromId =
    avatarPresetId && PRESET_AVATAR_MAP[String(avatarPresetId)]
      ? String(avatarPresetId)
      : null;
  const presetSrc = presetFromId ? PRESET_AVATAR_MAP[presetFromId] : null;
  const uploaded = cleanUploadUrl(avatarUrl);

  const fallbackPresetId = presetIdFromName(name);
  const fallbackSrc = PRESET_AVATAR_MAP[fallbackPresetId];

  // Explicit preset wins (employees pick these intentionally). Then upload. Then name-based default preset avatar.
  const imageUrl = presetSrc || uploaded || fallbackSrc;

  return (
    <EntityAvatar
      imageUrl={imageUrl}
      fallbackImageUrl={fallbackSrc}
      name={name}
      size={size}
      shape="circle"
      className={className}
      pending={pending}
    />
  );
}


