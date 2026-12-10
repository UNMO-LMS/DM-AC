/** Same rules as Vendor form → Matching inventory (3-letter vendor tags). */

export function normalizeVendorTagNeedle(label: string): string {
  return String(label || "").trim().toUpperCase().slice(0, 3);
}

export function catalogRowMatchesVendorTag(
  nameOrTitle: string | null | undefined,
  code: string | null | undefined,
  tagLabel: string
): boolean {
  const needle = normalizeVendorTagNeedle(tagLabel);
  if (needle.length !== 3) return false;
  const name = String(nameOrTitle || "").trim().toUpperCase();
  const itemCode = String(code || "").trim().toUpperCase();
  return name.startsWith(needle) || itemCode.startsWith(needle);
}

export type VendorTagLike = { label: string };

export type VendorWithTagsLike = {
  id: number;
  vendorName: string;
  vendorCode?: string | null;
  speciality?: string | null;
  vendorTags?: VendorTagLike[] | null;
};

export function vendorMatchesCatalogIdentity(
  vendor: VendorWithTagsLike,
  nameOrTitle: string | null | undefined,
  code: string | null | undefined
): string | null {
  const tags = vendor.vendorTags || [];
  for (const tag of tags) {
    if (catalogRowMatchesVendorTag(nameOrTitle, code, tag.label)) {
      return normalizeVendorTagNeedle(tag.label);
    }
  }
  return null;
}

export function listVendorsMatchingCatalogItem(
  vendors: VendorWithTagsLike[],
  identities: Array<{ nameOrTitle?: string | null; code?: string | null }>
): Array<{
  vendorId: number;
  vendorName: string;
  vendorCode?: string | null;
  speciality?: string | null;
  matchedTag: string;
}> {
  const out: Array<{
    vendorId: number;
    vendorName: string;
    vendorCode?: string | null;
    speciality?: string | null;
    matchedTag: string;
  }> = [];
  const seen = new Set<number>();

  for (const vendor of vendors) {
    for (const id of identities) {
      const matched = vendorMatchesCatalogIdentity(vendor, id.nameOrTitle, id.code);
      if (!matched || seen.has(vendor.id)) continue;
      seen.add(vendor.id);
      out.push({
        vendorId: vendor.id,
        vendorName: vendor.vendorName,
        vendorCode: vendor.vendorCode,
        speciality: vendor.speciality,
        matchedTag: matched,
      });
      break;
    }
  }

  return out.sort((a, b) => a.vendorName.localeCompare(b.vendorName));
}
