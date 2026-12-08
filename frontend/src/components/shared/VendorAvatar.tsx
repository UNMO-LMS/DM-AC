import { EntityAvatar, type EntityAvatarSize } from "./EntityAvatar";

/** Thin wrapper for vendor / subcontractor logos (rounded square). */
export function VendorAvatar({
  logoUrl,
  name,
  size = "md",
  className = "",
}: {
  logoUrl?: string | null;
  name: string;
  size?: EntityAvatarSize;
  className?: string;
}) {
  return (
    <EntityAvatar
      imageUrl={logoUrl}
      name={name}
      size={size}
      shape="rounded-square"
      className={className}
    />
  );
}
