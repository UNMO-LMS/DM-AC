/**
 * Public site origin for QR codes / shareable links.
 * Prefer VITE_PUBLIC_APP_URL in production so QRs generated on localhost still open ampracore.
 */
export function getPublicAppOrigin(): string {
  const fromEnv = String(import.meta.env.VITE_PUBLIC_APP_URL || "").trim().replace(/\/$/, "");
  if (fromEnv) return fromEnv;

  if (typeof window !== "undefined" && window.location?.origin) {
    const origin = window.location.origin.replace(/\/$/, "");
    const host = window.location.hostname;
    // Dev / local preview should still point live QRs at production when possible.
    if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
      return "https://ampracore.com";
    }
    return origin;
  }

  return "https://ampracore.com";
}

export type ItemDetailLinkKind = "items" | "items-v2" | "inventory-v2";

const ITEM_DETAIL_PATH: Record<ItemDetailLinkKind, string> = {
  items: "/app/items/view/",
  "items-v2": "/app/items-v2/view/",
  "inventory-v2": "/app/inventory-v2/view/",
};

type ItemDetailUrlOptions = {
  kind?: ItemDetailLinkKind;
  grn?: string;
} & Record<string, string | undefined>;

/** Deep link to an item detail page (React app route). */
export function getPublicItemDetailUrl(
  itemId: number | string,
  options?: ItemDetailUrlOptions
): string {
  const base = getPublicAppOrigin();
  const opts = options ?? {};
  const kind = opts.kind ?? "items";
  const params = new URLSearchParams();
  const grn = String(opts.grn ?? "").trim();
  if (grn) params.set("grn", grn);
  for (const [key, value] of Object.entries(opts)) {
    if (key === "kind" || key === "grn") continue;
    if (value != null && value !== "") params.set(key, value);
  }
  const qs = params.toString();
  return `${base}${ITEM_DETAIL_PATH[kind]}${encodeURIComponent(String(itemId))}${qs ? `?${qs}` : ""}`;
}
