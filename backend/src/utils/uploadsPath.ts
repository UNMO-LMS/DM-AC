import fs from "fs";
import path from "path";

/** backend/ root — this file lives in backend/src/utils or backend/dist/utils */
function backendRoot(): string {
  return path.join(__dirname, "..", "..");
}

/** Monorepo / deploy root (parent of backend/) */
function repoRoot(): string {
  return path.join(backendRoot(), "..");
}

/**
 * Canonical directory for NEW uploads.
 *
 * On live (Hostinger), set in .env:
 *   UPLOADS_DIR=/var/www/mrp/uploads
 * so the app keeps writing where nginx already serves files and where
 * historical DB paths (/uploads/...) already point. Without this, the
 * backend-split layout would write to backend/uploads and orphan live files.
 */
export function getUploadsRoot(): string {
  const fromEnv = (process.env.UPLOADS_DIR || "").trim();
  if (fromEnv) return path.resolve(fromEnv);
  return path.join(backendRoot(), "uploads");
}

/**
 * All roots to search when serving or resolving existing files.
 * Order matters: prefer the write root, then backend/, then repo-root legacy,
 * then public/uploads variants used by older deploys.
 */
export function getUploadReadRoots(): string[] {
  const ordered = [
    getUploadsRoot(),
    path.join(backendRoot(), "uploads"),
    path.join(repoRoot(), "uploads"),
    path.join(backendRoot(), "public", "uploads"),
    path.join(repoRoot(), "public", "uploads"),
  ];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of ordered) {
    const resolved = path.resolve(p);
    if (seen.has(resolved)) continue;
    seen.add(resolved);
    out.push(resolved);
  }
  return out;
}

export function ensureUploadsRoot(): string {
  const root = getUploadsRoot();
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true });
  }
  return root;
}

/**
 * Normalize a DB/URL upload path for lookup (decode, slashes, optional prefix).
 */
export function normalizeUploadUrlPath(uploadUrlOrRelative: string): string {
  let p = String(uploadUrlOrRelative || "").trim().replace(/\\/g, "/");
  if (!p) return p;
  try {
    p = decodeURIComponent(p);
  } catch {
    /* keep */
  }
  p = p.replace(/\/+/g, "/");
  if (p.startsWith("http://") || p.startsWith("https://")) return p;
  if (!p.startsWith("/")) {
    if (p.startsWith("uploads/")) p = `/${p}`;
    else p = `/uploads/items and inventory/${p}`;
  }
  return p;
}

const UPLOAD_SEARCH_DIRS = [
  "items and inventory",
  "items-cad",
  "misc",
  "customers",
  "vendors",
  "profiles",
  "quotations",
  "purchase-orders",
  "goods-receipts",
];

function tryFileAt(root: string, rel: string): string | null {
  const full = path.normalize(path.join(root, rel));
  const rootResolved = path.resolve(root);
  if (full !== rootResolved && !full.startsWith(rootResolved + path.sep)) return null;
  try {
    if (fs.existsSync(full) && fs.statSync(full).isFile()) return full;
  } catch {
    /* try next */
  }
  return null;
}

/**
 * Resolve a DB/URL path like `/uploads/items-cad/foo.stp` (or a relative
 * `items-cad/foo.stp`) to a real file on disk, searching all known roots.
 */
export function resolveUploadOnDisk(uploadUrlOrRelative: string): string | null {
  if (!uploadUrlOrRelative) return null;

  const normalized = normalizeUploadUrlPath(uploadUrlOrRelative);
  if (normalized.startsWith("http://") || normalized.startsWith("https://")) return null;

  let rel = normalized.replace(/^\/+/, "");
  if (rel.startsWith("uploads/")) rel = rel.slice("uploads/".length);
  if (!rel || rel.includes("..")) return null;

  for (const root of getUploadReadRoots()) {
    const hit = tryFileAt(root, rel);
    if (hit) return hit;
  }

  // Basename fallback — DB path prefix may differ from on-disk folder after deploy moves
  const base = path.basename(rel.split("?")[0] || "");
  if (base) {
    for (const dir of UPLOAD_SEARCH_DIRS) {
      for (const root of getUploadReadRoots()) {
        const hit = tryFileAt(root, path.join(dir, base));
        if (hit) return hit;
      }
    }

    for (const root of getUploadReadRoots()) {
      const hit = tryFileAt(root, base);
      if (hit) return hit;
    }
  }

  return null;
}

/**
 * After resolveUploadOnDisk, ensure the real path (symlink-resolved) stays under an uploads root.
 */
export function assertResolvedPathWithinUploadRoots(resolvedFilePath: string): string {
  let realFile: string;
  try {
    realFile = fs.realpathSync.native(resolvedFilePath);
  } catch {
    throw new Error("UPLOAD_FILE_UNRESOLVABLE");
  }

  for (const root of getUploadReadRoots()) {
    let realRoot: string;
    try {
      realRoot = fs.existsSync(root) ? fs.realpathSync.native(root) : path.resolve(root);
    } catch {
      realRoot = path.resolve(root);
    }
    const prefix = realRoot.endsWith(path.sep) ? realRoot : realRoot + path.sep;
    if (realFile === realRoot || realFile.startsWith(prefix)) {
      return realFile;
    }
  }

  throw new Error("UPLOAD_PATH_OUTSIDE_ROOTS");
}
