import type { ReactNode } from "react";


export interface HoverCardField {
  label: string;
  value?: string | null;
  icon?: ReactNode;
}

/**
 * Data-agnostic profile preview shown on hover. It knows nothing about
 * customers or vendors — the parent supplies the name, fields and the
 * navigation target (`viewPath`).
 */
export interface HoverProfileCardProps {
  name: string;
  initials: string;
  avatarColor?: string;
  profilePicture?: string | null;
  /** Free-form status (e.g. "Active", "Pending"). Matched case-insensitively. */
  status?: string;
  /** Dynamic detail rows — phone, email, type, etc. */
  fields: HoverCardField[];
  /** Where the CTA navigates, e.g. `/customers/edit/123` or `/vendors/456`. */
  viewPath: string;
  /** CTA label. Defaults to "View Profile". */
  viewLabel?: string;
  onViewClick?: () => void;
  /**
   * The card renders in a portal (outside the row), so the parent can't rely on
   * DOM nesting to keep its hover state alive. Forward these to bridge the gap
   * between the trigger row and the floating card so the CTA stays clickable.
   */
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}
