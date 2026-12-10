/** Guess MIME from URL path when the server omits Content-Type. */
export function guessMimeFromUrl(url: string): string | undefined {
  const clean = url.split("?")[0].split("#")[0].toLowerCase();
  if (clean.endsWith(".pdf")) return "application/pdf";
  if (clean.endsWith(".png")) return "image/png";
  if (clean.endsWith(".jpg") || clean.endsWith(".jpeg")) return "image/jpeg";
  if (clean.endsWith(".webp")) return "image/webp";
  if (clean.endsWith(".gif")) return "image/gif";
  if (clean.endsWith(".svg")) return "image/svg+xml";
  return undefined;
}

export function isApiPreviewUrl(url: string): boolean {
  return url.includes("/api/");
}

function extractUploadPathFromApiUrl(url: string): string | null {
  try {
    const parsed = new URL(url, "http://local");
    const pathParam = parsed.searchParams.get("path");
    if (!pathParam) return null;
    const decoded = decodeURIComponent(pathParam);
    if (decoded.startsWith("/uploads/")) return decoded;
    if (decoded.startsWith("uploads/")) return `/${decoded}`;
    return `/uploads/items and inventory/${decoded.replace(/^\/+/, "")}`;
  } catch {
    return null;
  }
}

async function fetchBlobFromUrl(targetUrl: string): Promise<Blob> {
  const safeUrl = targetUrl.startsWith("blob:") || targetUrl.startsWith("data:") ? targetUrl : encodeURI(targetUrl);
  const res = await fetch(safeUrl, {
    credentials: "include",
    headers: { Accept: "*/*" },
  });
  const contentType = (res.headers.get("content-type") || "").toLowerCase();

  if (!res.ok) {
    let message = "Could not load file";
    try {
      const data = await res.json();
      if (data?.message) message = String(data.message);
    } catch {
      /* not json */
    }
    throw new Error(message);
  }

  if (contentType.includes("application/json") || contentType.includes("text/html")) {
    let message = "File not found on server";
    if (contentType.includes("application/json")) {
      try {
        const data = await res.json();
        if (data?.message) message = String(data.message);
      } catch {
        /* not json */
      }
    }
    throw new Error(message);
  }

  let blob = await res.blob();
  if (!blob.type || blob.type === "application/octet-stream") {
    const guessed = guessMimeFromUrl(targetUrl);
    if (guessed) blob = new Blob([blob], { type: guessed });
  }
  return blob;
}

/**
 * Load a protected preview URL with session cookies.
 * Tries API route first, then falls back to static /uploads path when available.
 */
export async function fetchAuthenticatedBlobUrl(
  url: string
): Promise<{ objectUrl: string; revoke: () => void }> {
  const trimmed = url.trim();
  if (!trimmed) throw new Error("Missing file URL");

  if (trimmed.startsWith("blob:") || trimmed.startsWith("data:")) {
    return {
      objectUrl: trimmed,
      revoke: () => {},
    };
  }

  const candidates: string[] = [];
  if (isApiPreviewUrl(trimmed)) {
    candidates.push(trimmed);
    const uploadPath = extractUploadPathFromApiUrl(trimmed);
    if (uploadPath) candidates.push(uploadPath);
  } else {
    candidates.push(trimmed);
  }

  const seen = new Set<string>();
  let lastError: Error | null = null;

  for (const candidate of candidates) {
    if (!candidate || seen.has(candidate)) continue;
    seen.add(candidate);

    try {
      const blob = await fetchBlobFromUrl(candidate);
      const objectUrl = URL.createObjectURL(blob);
      return {
        objectUrl,
        revoke: () => URL.revokeObjectURL(objectUrl),
      };
    } catch (err: any) {
      lastError = err instanceof Error ? err : new Error(String(err?.message || err));
    }
  }

  throw lastError || new Error("Could not load file");
}

/** Fetch raw bytes (for pdf.js). */
export async function fetchAuthenticatedArrayBuffer(url: string): Promise<ArrayBuffer> {
  const { objectUrl, revoke } = await fetchAuthenticatedBlobUrl(url);
  try {
    const res = await fetch(objectUrl);
    return res.arrayBuffer();
  } finally {
    revoke();
  }
}
