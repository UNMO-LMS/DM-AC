export const EMBED_QUERY = "embed";
export const EMBED_SAVED_MESSAGE = "mrp-embed-saved";
export const EMBED_READY_MESSAGE = "mrp-embed-ready";

export function isEmbedSearch(search: string): boolean {
  return new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get(EMBED_QUERY) === "1";
}

export function isEmbedMode(): boolean {
  if (typeof window === "undefined") return false;
  return isEmbedSearch(window.location.search);
}

export function isFramedWindow(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function withEmbedParam(path: string): string {
  const url = new URL(path, "http://embed.local");
  url.searchParams.set(EMBED_QUERY, "1");
  return `${url.pathname}${url.search}${url.hash}`;
}
