/**
 * Resolve a display image for a machine/process card.
 * Prefers DB imageUrl, then first gallery image, then public design fallbacks by name.
 */

const MACHINE_FALLBACKS: Array<{ match: RegExp; path: string }> = [
  { match: /hanwha|xd38/i, path: "/app/images/machines/Hanwha XD38.webp" },
  { match: /xp\s*26|citizen/i, path: "/app/images/machines/Hanwha XD38.webp" },
  { match: /az-?400|az400/i, path: "/app/images/machines/AZ-400A EDM Machine (AZ400A).webp" },
  { match: /ga-?43|ga43/i, path: "/app/images/machines/GA-43SAL EDM Machine.webp" },
  { match: /ona|ad\s*35|ad35/i, path: "/app/images/machines/GA-43SAL EDM Machine.webp" },
  { match: /dnm\s*5700|doosan\s*dnm/i, path: "/app/images/machines/Doosan DNM5700.webp" },
  { match: /puma|gt\s*3100/i, path: "/app/images/machines/Puma GT 3100M.webp" },
  { match: /star\s*sr\s*20|sr20/i, path: "/app/images/machines/Star SR20.webp" },
];

const PROCESS_FALLBACKS: Array<{ match: RegExp; path: string }> = [
  { match: /assembl/i, path: "/app/images/processes/Assembly.webp" },
  { match: /build/i, path: "/app/images/processes/Build.webp" },
  { match: /deburr/i, path: "/app/images/processes/Deburr.webp" },
  { match: /dispatch/i, path: "/app/images/processes/Dispatch.webp" },
  { match: /goods\s*in|goods-in/i, path: "/app/images/processes/Goods In.webp" },
  { match: /inspect/i, path: "/app/images/processes/Inspection.webp" },
  { match: /pack/i, path: "/app/images/processes/Pack Parts.webp" },
  { match: /test/i, path: "/app/images/processes/Test.webp" },
  { match: /wire/i, path: "/app/images/processes/Wire.webp" },
  { match: /pick/i, path: "/app/images/processes/Pack Parts.webp" },
];

function firstGallery(gallery: unknown): string | null {
  if (!Array.isArray(gallery) || gallery.length === 0) return null;
  const first = gallery.find((g) => typeof g === "string" && g.trim());
  return typeof first === "string" ? first.trim() : null;
}

function fallbackByName(name: string, category?: string | null): string | null {
  const list = String(category || "").toLowerCase() === "process" ? PROCESS_FALLBACKS : MACHINE_FALLBACKS;
  const hit = list.find((f) => f.match.test(name));
  return hit?.path || null;
}

function normalizePath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("http") || trimmed.startsWith("/")) return trimmed;
  return `/${trimmed}`;
}

export function resolveMachineDisplayImage(input: {
  name: string;
  category?: string | null;
  imageUrl?: string | null;
  galleryImages?: string[] | null;
  /** When true, prefer public design assets over /uploads paths (local/demo). */
  preferPublicFallback?: boolean;
}): string | null {
  const direct = input.imageUrl ? normalizePath(String(input.imageUrl)) : "";
  const gallery = firstGallery(input.galleryImages);
  const galleryPath = gallery ? normalizePath(gallery) : "";
  const publicFb = fallbackByName(input.name || "", input.category);

  if (input.preferPublicFallback && publicFb) {
    // Keep non-upload custom URLs (CDN /app/images) ahead of design fallbacks
    if (direct && !direct.includes("/uploads/")) return direct;
    return publicFb;
  }

  if (direct) return direct;
  if (galleryPath) return galleryPath;
  return publicFb;
}
