/**
 * Shared types for the comment system. The CommentPanel is data-agnostic: pass
 * an entityId + entityType ("customer", "vendor", ...) and it handles fetching,
 * posting, replies and (optimistic) reactions. Reuse it in the view page panel
 * AND the edit-page drawer.
 */

export interface Reaction {
  emoji: string;
  count: number;
  reactedByMe: boolean;
}

/** A file/image attached to a comment. */
export interface CommentAttachment {
  /** Server-relative path, e.g. "uploads/customers/comments/123-file.png". */
  path: string;
  name: string;
}

/** A user that can be @mentioned. */
export interface MentionUser {
  id: number | string;
  name: string;
  designation?: string;
  /** change4: @ list ma avatar dikhane ke liye */
  avatarUrl?: string | null;
  avatarPresetId?: string | null;
}

/** A comment shaped for display (already mapped from the API response). */
export interface CommentNode {
  id: number | string;
  authorId?: number | string | null;
  authorRealName?: string;
  authorName: string;
  authorInitials: string;
  authorAvatarUrl?: string | null;
  authorAvatarPresetId?: string | null;
  content: string;
  /** ISO timestamp (used for sorting). */
  createdAt: string;
  /** Human-friendly label (used for display). */
  createdAtLabel: string;
  isMine: boolean;
  reactions: Reaction[];
  replies: CommentNode[];
  attachmentPath?: string | null;
  attachmentName?: string | null;
  /** change3: reply kis comment ka hai (richSidebar threading) */
  parentId?: string | number | null;
}

export interface CommentPanelProps {
  /** Vendor preview page: Activity header ma close (x) button */
  onClose?: () => void;
  /** Custom loading block (skeleton) */
  loadingState?: import("react").ReactNode;
  /** Custom "No comments yet" block */
  emptyState?: import("react").ReactNode;
  entityId: number | string;
  /** e.g. "customer" — used to build the API payload key (`${entityType}Id`). */
  entityType: string;
  /** Fired whenever the total (top-level + replies) count changes. */
  onCountChange?: (count: number) => void;
  /** Compact sidebar layout without the Activity header chrome. */
  variant?: "default" | "sidebar";
  /** If true, user cannot add new comments (view only). */
  readOnly?: boolean;
  /** draft-mode (change1): record abhi save nahi hua (Create page) - comments local rehte hain. */
  draftMode?: boolean;
  draftComments?: string[];
  onDraftCommentsChange?: (comments: string[]) => void;
  /** index -> emoji (thumbs up / down) */
  draftReactions?: Record<number, string>;
  onDraftReactionsChange?: (reactions: Record<number, string>) => void;
  /** change3: Quotation Comments card - replies, @tags, date+time, file attach (draft ma bhi). */
  richSidebar?: boolean;
  /** index -> File (draft comment ke saath attach ki hui file; quotation banne ke baad upload hoti hai) */
  draftFiles?: Record<number, File>;
  onDraftFilesChange?: (files: Record<number, File>) => void;
}

export interface CommentPanelHandle {
  flush: () => Promise<void>;
}
