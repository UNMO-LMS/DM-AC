export function parseAttachments(value: unknown): string[] {
  if (!value) return [];
  let list: unknown[] = [];
  if (Array.isArray(value)) {
    list = value;
  } else if (typeof value === "string") {
    const raw = value.trim();
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
      else if (parsed && typeof parsed === "object") list = [parsed];
      else list = [raw];
    } catch {
      list = raw
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);
    }
  } else if (typeof value === "object") {
    list = [value];
  }

  const result: string[] = [];
  for (const item of list) {
    if (!item) continue;
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (!trimmed) continue;
      if ((trimmed.startsWith("[") || trimmed.startsWith("{")) && trimmed.includes('"')) {
        try {
          const nested = JSON.parse(trimmed);
          if (Array.isArray(nested)) {
            result.push(...parseAttachments(nested));
            continue;
          }
        } catch {
          /* ignore */
        }
      }
      result.push(trimmed);
    } else if (typeof item === "object" && item) {
      const obj = item as Record<string, unknown>;
      const path = String(obj.path || obj.filePath || obj.url || obj.fileName || obj.name || "").trim();
      if (path) result.push(path);
    }
  }
  return result;
}

/** Normalize and dedupe attachment paths (keeps first occurrence order). */
export function dedupeAttachments(paths: unknown[] | null | undefined): string[] {
  if (!paths?.length) return [];
  const parsed = parseAttachments(paths);
  const seenKeys = new Set<string>();
  const seenBasenames = new Set<string>();
  const out: string[] = [];

  for (const raw of parsed) {
    if (!raw || typeof raw !== "string") continue;
    let p = raw.trim().replace(/\\/g, "/");
    if (!p) continue;

    if (!p.startsWith("http") && !p.startsWith("/")) {
      if (p.startsWith("uploads/")) {
        p = `/${p}`;
      } else {
        p = `/uploads/items and inventory/${p}`;
      }
    }

    const key = p.toLowerCase();
    const basename = p.split("/").pop()?.toLowerCase() || key;

    if (seenKeys.has(key) || (basename && seenBasenames.has(basename))) continue;

    seenKeys.add(key);
    if (basename) seenBasenames.add(basename);
    out.push(p);
  }
  return out;
}
