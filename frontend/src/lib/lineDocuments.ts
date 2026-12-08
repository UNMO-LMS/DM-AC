export type LineDocumentFile = { name: string; path: string };

/** Compare attachment names the way the documents list shows them. */
export function documentNameKey(nameOrPath: string | null | undefined): string {
  const raw = String(nameOrPath || "").trim();
  let base = (raw.split(/[/\\]/).pop() || raw).trim().toLowerCase();
  // Upload storage prefixes a timestamp so the same PDF gets a new path each time.
  base = base.replace(/^\d{10,}-\d+-/, "");
  // macOS/Windows "copy" downloads: "file (1).pdf"
  base = base.replace(/\s*\(\d+\)(?=\.[^.]+$)/, "");
  return base;
}

export function documentAlreadyAttached(
  existing: Array<{ name?: string | null; path?: string | null }>,
  incomingName: string
): boolean {
  const key = documentNameKey(incomingName);
  if (!key) return false;
  return existing.some((file) => documentNameKey(file.name || file.path) === key);
}

const fileNameFromPath = (path: string) => path.split("/").pop() || path.split("\\").pop() || "File";

const pathKey = (path: string) =>
  path.trim().replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase();

export function parseLineDocuments(raw: unknown): LineDocumentFile[] {
  if (raw == null || raw === "") return [];
  let value: unknown = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === "null" || trimmed === "[]") return [];
    try {
      value = JSON.parse(trimmed);
    } catch {
      return [{ name: fileNameFromPath(trimmed), path: trimmed }];
    }
  }
  if (!Array.isArray(value)) return [];
  const seenPaths = new Set<string>();
  const seenNames = new Set<string>();
  const docs: LineDocumentFile[] = [];
  const pushUnique = (name: string, path: string) => {
    const storedPath = pathKey(path);
    const nameKey = documentNameKey(name || path);
    if (!storedPath) return;
    if (seenPaths.has(storedPath)) return;
    if (nameKey && seenNames.has(nameKey)) return;
    seenPaths.add(storedPath);
    if (nameKey) seenNames.add(nameKey);
    docs.push({ name: name || fileNameFromPath(path), path });
  };
  for (const entry of value) {
    if (typeof entry === "string") {
      const path = entry.trim();
      pushUnique(fileNameFromPath(path), path);
      continue;
    }
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as { name?: string; path?: string; filePath?: string };
    const path = String(rec.path || rec.filePath || "").trim();
    pushUnique(String(rec.name || "").trim() || fileNameFromPath(path), path);
  }
  return docs;
}

/** Files shown for a selected line, including a legacy single supporting document. */
export function lineFilesForPanel(item: {
  documents?: unknown;
  subcontract_document?: string | null;
}): LineDocumentFile[] {
  const docs = parseLineDocuments(item.documents);
  const sub = item.subcontract_document?.trim();
  if (sub && !docs.some((d) => pathKey(d.path) === pathKey(sub))) {
    docs.unshift({ name: fileNameFromPath(sub), path: sub });
  }
  return docs;
}

export function newlyAddedLineDocuments(
  previous: LineDocumentFile[],
  next: LineDocumentFile[]
): LineDocumentFile[] {
  const seen = new Set(previous.map((d) => pathKey(d.path)));
  return next.filter((d) => {
    const key = pathKey(d.path);
    return Boolean(key) && !seen.has(key);
  });
}

/** Update quotation/SO line documents only — never mirror into subcontract_document (cover uses catalog uploads). */
export function applyLineDocumentFiles<T extends { documents?: LineDocumentFile[] | null }>(
  item: T,
  files: LineDocumentFile[]
): T {
  const documents = parseLineDocuments(files);
  return { ...item, documents };
}
