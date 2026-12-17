import fs from "fs";
import path from "path";

/** VPS default — outside git deploy tree (`/var/www/mrp-system`). */
export const VENDOR_NDA_DEFAULT_STORAGE_DIR = "/var/lib/ampracore/vendor-nda";

/** Private storage — never under public /uploads or UPLOADS_DIR used by nginx. */
export function getVendorNdaPrivateRoot(): string {
  const fromEnv = (process.env.VENDOR_NDA_STORAGE_DIR || "").trim();
  if (fromEnv) return path.resolve(fromEnv);
  return VENDOR_NDA_DEFAULT_STORAGE_DIR;
}

/**
 * When VENDOR_NDA_REQUIRED is ON, the API must not start unless this directory exists and is writable.
 */
export function assertVendorNdaStorageReady(): void {
  const root = getVendorNdaPrivateRoot();
  if (!fs.existsSync(root)) {
    throw new Error(
      `[VendorNDA] Storage directory missing: ${root}. Create it on the server and set VENDOR_NDA_STORAGE_DIR if using a custom path.`
    );
  }
  try {
    fs.accessSync(root, fs.constants.W_OK);
  } catch {
    throw new Error(
      `[VendorNDA] Storage directory not writable: ${root}. Fix permissions for the Node/PM2 user.`
    );
  }
}

export function ensureVendorNdaPrivateRoot(): string {
  const root = getVendorNdaPrivateRoot();
  if (!fs.existsSync(root)) fs.mkdirSync(root, { recursive: true });
  return root;
}

export function vendorNdaSignaturePath(vendorId: number, requestId: string): string {
  return path.join(ensureVendorNdaPrivateRoot(), String(vendorId), "signatures", `${requestId}.png`);
}

export function vendorNdaSignedPdfPath(vendorId: number, submissionId: string): string {
  return path.join(ensureVendorNdaPrivateRoot(), String(vendorId), "signed", `${submissionId}.pdf`);
}

export function vendorNdaAttachmentDir(
  vendorId: number,
  requestId: string,
  sectionKey: string
): string {
  const safeSection = String(sectionKey || "general").replace(/[^a-zA-Z0-9_-]/g, "_");
  return path.join(
    ensureVendorNdaPrivateRoot(),
    String(vendorId),
    "attachments",
    String(requestId),
    safeSection
  );
}

export function vendorNdaAttachmentAbsolutePath(storageKey: string): string | null {
  const key = String(storageKey || "").trim();
  if (!key || key.includes("..")) return null;
  const root = path.resolve(ensureVendorNdaPrivateRoot());
  const abs = path.resolve(root, key);
  if (!abs.startsWith(root + path.sep) && abs !== root) return null;
  return abs;
}