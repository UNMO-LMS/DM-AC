import { useEffect, useState } from "react";
import { getColorForEntity, getInitials } from "../../lib/entityColor";

export type EntityAvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

export const ENTITY_AVATAR_SIZE_MAP: Record<EntityAvatarSize, string> = {
  xs: "w-6 h-6 text-[10px]",
  sm: "w-8 h-8 text-[11px]",
  md: "w-12 h-12 text-sm",
  lg: "w-20 h-20 text-xl",
  xl: "w-28 h-28 text-3xl",
};

export function normalizeEntityImageUrl(url?: string | null) {
  if (!url) return "";
  const trimmed = String(url).trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("data:") || trimmed.startsWith("blob:")) return trimmed;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  if (trimmed.startsWith("/")) return trimmed;

  // Uploaded / relative paths like "uploads/avatars/x.png"
  if (/^(uploads|static|assets|media|images)\//i.test(trimmed) || /\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(trimmed)) {
    return `/${trimmed.replace(/^\/+/, "")}`;
  }

  // Raw base64 blobs (often contain "/" and "+") — do NOT prefix with "/"
  const compact = trimmed.replace(/\s+/g, "");
  if (compact.length > 80 && /^[A-Za-z0-9+/]+=*$/.test(compact.slice(0, 120))) {
    const mime = compact.startsWith("/9j/")
      ? "image/jpeg"
      : compact.startsWith("iVBOR")
        ? "image/png"
        : compact.startsWith("R0lGOD")
          ? "image/gif"
          : "image/jpeg";
    return `data:${mime};base64,${compact}`;
  }

  return `/${trimmed.replace(/^\/+/, "")}`;
}

interface EntityAvatarProps {
  imageUrl?: string | null;
  /** Used when the primary image fails to load (e.g. broken upload → preset). */
  fallbackImageUrl?: string | null;
  name: string;
  size?: EntityAvatarSize;
  accentColor?: string;
  shape?: "circle" | "rounded-square";
  className?: string;
  /** When true, show a neutral skeleton instead of a guessed preset/initials. */
  pending?: boolean;
}

export function EntityAvatar({
  imageUrl,
  fallbackImageUrl,
  name,
  size = "md",
  accentColor,
  shape = "circle",
  className = "",
  pending = false,
}: EntityAvatarProps) {
  const sizeClass = ENTITY_AVATAR_SIZE_MAP[size];
  const shapeClass = shape === "circle" ? "rounded-full" : "rounded-[10px]";
  const color = accentColor ?? getColorForEntity(name);
  const primary = imageUrl ? normalizeEntityImageUrl(imageUrl) : "";
  const fallback = fallbackImageUrl ? normalizeEntityImageUrl(fallbackImageUrl) : "";
  const [useFallback, setUseFallback] = useState(false);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const src =
    useFallback && fallback && fallback !== primary
      ? fallback
      : primary || fallback;

  useEffect(() => {
    setLoadedSrc(null);
    setFailed(false);
    setUseFallback(false);
  }, [primary, fallback]);

  // If an image hangs (e.g. broken path never errors), fall through after a short wait.
  useEffect(() => {
    if (!src || failed || loadedSrc === src) return;
    const t = window.setTimeout(() => {
      if (!useFallback && fallback && fallback !== src) {
        setUseFallback(true);
        setLoadedSrc(null);
      } else {
        setFailed(true);
      }
    }, 7500);
    return () => window.clearTimeout(t);
  }, [src, failed, loadedSrc, fallback, useFallback]);

  if (pending) {
    return (
      <div
        className={`${sizeClass} ${shapeClass} shrink-0 bg-gray-200 animate-pulse ${className}`}
        aria-hidden
      />
    );
  }

  if (src && !failed) {
    const showImg = loadedSrc === src;
    return (
      <span
        title={name}
        className={`relative inline-flex shrink-0 overflow-hidden ${sizeClass} ${shapeClass} ${className}`}
      >
        {!showImg && (
          <span className={`absolute inset-0 ${shapeClass} bg-gray-200 animate-pulse`} aria-hidden />
        )}
        <img
          key={src}
          src={src}
          alt={name}
          title={name}
          className={`absolute inset-0 w-full h-full object-cover bg-gray-100 ${
            showImg ? "opacity-100" : "opacity-0"
          } transition-opacity duration-150`}
          ref={(el) => {
            if (el && el.complete && el.naturalWidth > 0 && loadedSrc !== src) {
              setLoadedSrc(src);
            }
          }}
          onLoad={() => setLoadedSrc(src)}
          onError={() => {
            if (!useFallback && fallback && fallback !== src) {
              setUseFallback(true);
              setLoadedSrc(null);
              return;
            }
            setFailed(true);
          }}
        />
      </span>
    );
  }

  return (
    <div
      className={`${sizeClass} ${shapeClass} flex items-center justify-center text-white font-semibold shrink-0 ${className}`}
      style={{ backgroundColor: color }}
      title={name}
    >
      {getInitials(name)}
    </div>
  );
}
