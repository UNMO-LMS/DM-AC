/**
 * Shared table design tokens used by every entity list (Customers, Vendors, …).
 *
 * Single source of truth — never duplicate these in a page. If both lists need
 * to look identical, they must read from here.
 */

export interface StatusStyle {
  bg: string;
  color: string;
  dot: string;
}

export const STATUS_CONFIG: Record<string, StatusStyle> = {
  active: { bg: "#ECFDF5", color: "#059669", dot: "#10B981" },
  pending: { bg: "#FFFBEB", color: "#D97706", dot: "#F59E0B" },
  new: { bg: "#EFF6FF", color: "#2563EB", dot: "#3B82F6" },
  draft: { bg: "#F3F4F6", color: "#6B7280", dot: "#9CA3AF" },
  inactive: { bg: "#FEF2F2", color: "#DC2626", dot: "#EF4444" },
};

/** Fallback style for any unknown status string. */
export const STATUS_FALLBACK: StatusStyle = { bg: "#F3F4F6", color: "#6B7280", dot: "#9CA3AF" };

const AVATAR_COLORS = [
  "#A00000", "#1D4ED8", "#059669", "#D97706",
  "#7C3AED", "#0891B2", "#BE185D", "#374151",
];

/** Deterministic avatar colour from a name's first character. */
export const getAvatarColor = (name?: string | null): string => {
  const c = (name || "").charCodeAt(0);
  return AVATAR_COLORS[(Number.isNaN(c) ? 0 : c) % AVATAR_COLORS.length];
};

/** First two letters of a name, upper-cased (e.g. "Acme" → "AC"). */
export const initialsOf = (name?: string | null): string =>
  name ? name.substring(0, 2).toUpperCase() : "U";

/** Customer emblem: keyword (e.g. WEA, ACC) when set, otherwise name initials. */
export const customerEmblemOf = (
  customer?: { industry?: string | null; customerName?: string | null } | null
): string => {
  const keyword = (customer?.industry || "").trim();
  if (keyword) return keyword.toUpperCase().slice(0, 4);
  return initialsOf(customer?.customerName);
};
