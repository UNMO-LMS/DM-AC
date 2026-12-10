/**
 * Shared helpers for email image assets.
 * Prefer public HTTPS URLs so Outlook VML backgrounds work and Gmail
 * does not list decorative images as downloadable attachments.
 */

export function resolveEmailAssetBase(): string {
  const candidates = [
    process.env.EMAIL_ASSETS_BASE_URL,
    process.env.PUBLIC_APP_URL,
    process.env.APP_URL,
    process.env.CLIENT_URL,
  ];
  for (const raw of candidates) {
    const v = (raw || "").trim().replace(/\/$/, "");
    if (/^https?:\/\//i.test(v)) return v;
  }
  const reset = (process.env.RESET_LINK_BASE_URL || "").trim();
  if (reset) {
    try {
      return new URL(reset).origin;
    } catch {
      /* ignore */
    }
  }
  return "";
}

export function isPublicUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  try {
    const u = new URL(url);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '::1') {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function usesHostedEmailAssets(): boolean {
  return isPublicUrl(resolveEmailAssetBase());
}

/** Decorative backgrounds — never CID-attach (Gmail shows them as attachments). */
export const EMAIL_DECORATIVE_IMAGE_KEYS = new Set<string>();

type CidAttachment = {
  filename: string;
  content: Buffer;
  cid?: string;
  contentDisposition?: "inline" | "attachment";
  contentType?: string;
};

/**
 * Drop CID parts that are not referenced by <img src="cid:..."> in the HTML.
 * Orphaned inline CIDs (e.g. unused watermarks) appear as Gmail "Attachments".
 * Real file attachments (CSV/PDF without cid) are kept.
 */
export function pruneUnusedCidAttachments<T extends CidAttachment>(
  html: string,
  attachments: T[]
): T[] {
  return attachments.filter((att) => {
    if (!att.cid) return true;
    const id = String(att.cid).replace(/^cid:/i, "");
    if (html.includes(`cid:${id}`)) return true;
    // Also allow referenced without cid: prefix in rare VML cases — still require img usage
    return false;
  });
}

/** Clock-in / shared email images public path segment. */
export function clockInImagesUrl(assetBase: string, filename: string): string {
  const base = assetBase.replace(/\/$/, "");
  return `${base}/assets/clock-in-email/images/${encodeURIComponent(filename)}`;
}
