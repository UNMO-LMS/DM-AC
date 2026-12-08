/**
 * Shared header for every create/edit page (Customers, Vendors, ...). Keep it
 * data-agnostic: the parent supplies breadcrumbs, title and the save/cancel
 * handlers. Never build a one-off edit header again — extend this via props.
 */

export interface BreadcrumbItem {
  label: string;
  /** When set (and not the last crumb), the label becomes a clickable link. */
  href?: string;
}

export interface PageEditHeaderProps {
  breadcrumbs: BreadcrumbItem[];
  title: string;
  subtitle?: string;
  /** Free-form status (e.g. "Active", "Pending"). Matched case-insensitively. */
  status?: string;
  onCancel: () => void;
  onSave: () => void;
  isSaving?: boolean;
  saveLabel?: string;
  /**
   * When provided, a comment button (💬 + count badge) renders before Cancel.
   * Used on edit pages to open the CommentDrawer. Omit on create pages.
   */
  onCommentsClick?: () => void;
  commentCount?: number;
}
