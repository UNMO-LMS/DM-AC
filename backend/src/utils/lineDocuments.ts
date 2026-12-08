export type LineDocumentFile = { name: string; path: string };

const fileNameFromPath = (path: string) => path.split("/").pop() || path.split("\\").pop() || "File";

/** Same rules as the sales order / quotation document panel. */
function documentNameKey(nameOrPath: string | null | undefined): string {
  const raw = String(nameOrPath || "").trim();
  let base = (raw.split(/[/\\]/).pop() || raw).trim().toLowerCase();
  base = base.replace(/^\d{10,}-\d+-/, "");
  base = base.replace(/\s*\(\d+\)(?=\.[^.]+$)/, "");
  return base;
}

/** Canonical JSON for equality checks. Empty lists become null. */
export function canonicalLineDocuments(raw: unknown): string | null {
  const docs = parseLineDocuments(raw);
  if (!docs.length) return null;
  return JSON.stringify(docs);
}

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
    const storedPath = path.trim().toLowerCase();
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

/** Manual/subcon line has a user-uploaded supporting document (subcontract path or line documents JSON). */
export function lineHasSupportingDocument(item: {
  subcontract_document?: string | null;
  documents?: unknown;
}): boolean {
  if (item.subcontract_document?.trim()) return true;
  return parseLineDocuments(item.documents).length > 0;
}

/** Merge two line-document lists (e.g. when consolidating onto an existing SO line). */
export function mergeLineDocuments(existing: unknown, incoming: unknown): LineDocumentFile[] {
  return parseLineDocuments([
    ...parseLineDocuments(existing),
    ...parseLineDocuments(incoming),
  ]);
}
