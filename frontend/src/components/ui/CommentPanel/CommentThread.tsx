import { useState } from "react";
import { ThumbsUp, ThumbsDown, ChevronDown, Reply as ReplyIcon, FileText, Trash2, Loader2 } from "lucide-react";
import type { CommentNode, Reaction } from "./types";
import { EmployeeAvatar } from "../../shared/EmployeeAvatar";
import { EmployeeHoverCard } from "../../employees/EmployeeHoverCard";
import {
  renderRichText,
  looksLikeHtml,
  sanitizeCommentHtml,
  prepareCommentForDisplay,
} from "./richText";

const CommentBody = ({ content, mentionNames }: { content: string; mentionNames?: string[] }) => {
  const displayContent = prepareCommentForDisplay(content);
  if (looksLikeHtml(displayContent)) {
    return (
      <div
        className="comment-rich-body"
        style={{ fontSize: 13, color: "#374151", margin: 0, lineHeight: 1.5, wordBreak: "break-word" }}
        dangerouslySetInnerHTML={{ __html: sanitizeCommentHtml(displayContent) }}
      />
    );
  }
  return (
    <p
      style={{
        fontSize: 13,
        color: "#374151",
        margin: 0,
        lineHeight: 1.5,
        wordBreak: "break-word",
        whiteSpace: "pre-wrap",
      }}
    >
      {renderRichText(displayContent, mentionNames)}
    </p>
  );
};

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;

const CommentAttachmentView = ({ path, name }: { path: string; name?: string | null }) => {
  if (path.startsWith("draft-file:")) {
    // change3: file abhi upload nahi hui (quotation save hone par upload hogi)
    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          marginTop: 8,
          background: "#F9FAFB",
          border: "1px dashed #D1D5DB",
          borderRadius: 8,
          padding: "6px 10px",
          fontSize: 12,
          color: "#374151",
          maxWidth: "100%",
        }}
      >
        <FileText size={14} style={{ color: "#A00000", flexShrink: 0 }} />
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {name || path.slice("draft-file:".length)}
        </span>
        <span style={{ color: "#9CA3AF", flexShrink: 0 }}>(uploads on save)</span>
      </span>
    );
  }
  const url = path.startsWith("http") ? path : `/${path.replace(/^\//, "")}`;
  const isImage = IMAGE_EXT.test(path);
  if (isImage) {
    return (
      <a href={url} target="_blank" rel="noreferrer" style={{ display: "inline-block", marginTop: 8 }}>
        <img
          src={url}
          alt={name || "attachment"}
          style={{ maxWidth: "100%", maxHeight: 220, borderRadius: 8, border: "1px solid #E5E7EB", display: "block" }}
        />
      </a>
    );
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        marginTop: 8,
        background: "#F9FAFB",
        border: "1px solid #E5E7EB",
        borderRadius: 8,
        padding: "6px 10px",
        fontSize: 12,
        color: "#374151",
        textDecoration: "none",
        maxWidth: "100%",
      }}
    >
      <FileText size={14} style={{ color: "#A00000", flexShrink: 0 }} />
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {name || path.split("/").pop()}
      </span>
    </a>
  );
};

/** Thumbs are modelled as two reserved emoji reactions so they reuse the
 * existing reaction toggle/data shape with no backend change. */
const THUMB_UP = "👍";
const THUMB_DOWN = "👎";

interface CommentThreadProps {
  comments: CommentNode[];
  onReact: (commentId: string | number, emoji: string) => void;
  onReply: (commentId: string | number) => void;
  /** Full names of mentionable users, used to highlight @mentions. */
  mentionNames?: string[];
  enableReplies?: boolean;
  enableReactions?: boolean;
  /** change5: apne comment ko delete karna (undefined ho to delete button nahi dikhega) */
  onDelete?: (commentId: string | number) => void | Promise<void>;
}

function reactionFor(reactions: Reaction[], emoji: string): Reaction | undefined {
  return reactions.find((r) => r.emoji === emoji);
}

const iconBtnStyle = (active: boolean): React.CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  fontSize: 12,
  fontWeight: active ? 600 : 500,
  color: active ? "#A00000" : "#6B7280",
  background: "none",
  border: "none",
  cursor: "pointer",
  padding: "2px 2px",
});

const CommentItem = ({
  comment,
  onReact,
  onReply,
  mentionNames,
  enableReplies = true,
  enableReactions = true,
  onDelete,
}: {
  comment: CommentNode;
  onReact: (commentId: string | number, emoji: string) => void;
  onReply: (commentId: string | number) => void;
  mentionNames?: string[];
  enableReplies?: boolean;
  enableReactions?: boolean;
  onDelete?: (commentId: string | number) => void | Promise<void>;
}) => {
  const [expanded, setExpanded] = useState(false);
  // change5: delete ke liye inline confirm (window.confirm nahi)
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const canDelete = !!onDelete && comment.isMine;
  const runDelete = async () => {
    if (!onDelete || deleting) return;
    setDeleting(true);
    try {
      await onDelete(comment.id);
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const hasReplies = comment.replies.length > 0;
  const up = reactionFor(comment.reactions, THUMB_UP);
  const down = reactionFor(comment.reactions, THUMB_DOWN);

  const authorId = comment.authorId ?? (comment as any).userId;
  const hoverName = comment.authorRealName || (comment.authorName === "You" ? "" : comment.authorName);
  const hoverEmployee = {
    id: authorId,
    name: hoverName,
    avatarUrl: comment.authorAvatarUrl,
    avatarPresetId: comment.authorAvatarPresetId,
  };

  return (
    <div style={{ display: "flex", gap: 10 }}>
      <EmployeeHoverCard
        employee={hoverEmployee}
        className="inline-block"
      >
        <EmployeeAvatar
          name={hoverName || comment.authorName}
          avatarUrl={comment.authorAvatarUrl}
          avatarPresetId={comment.authorAvatarPresetId}
          size="sm"
          className="border border-gray-100 cursor-pointer hover:scale-105 transition-transform"
        />
      </EmployeeHoverCard>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <EmployeeHoverCard
            employee={hoverEmployee}
            className="inline-block"
          >
            <span style={{ fontWeight: 600, fontSize: 13, color: "#111827", cursor: "pointer" }}>{comment.authorName}</span>
          </EmployeeHoverCard>
          <span style={{ fontSize: 11, color: "#9CA3AF", flexShrink: 0 }}>{comment.createdAtLabel}</span>
        </div>
        {comment.content && (
          <div style={{ marginTop: 2 }}>
            <CommentBody content={comment.content} mentionNames={mentionNames} />
          </div>
        )}
        {comment.attachmentPath && (
          <CommentAttachmentView path={comment.attachmentPath} name={comment.attachmentName} />
        )}

        {/* Action row: thumbs (optional), reply, collapse toggle */}
        <div
          style={{
            position: "relative",
            display: "flex",
            alignItems: "center",
            gap: 14,
            marginTop: 6,
            paddingLeft: 4,
            flexWrap: "wrap",
          }}
        >
          {enableReactions && (
            <>
              <button
                type="button"
                title="Like"
                onClick={() => onReact(comment.id, THUMB_UP)}
                style={iconBtnStyle(!!up?.reactedByMe)}
              >
                <ThumbsUp
                  size={14}
                  fill={up?.reactedByMe ? "currentColor" : "none"}
                  strokeWidth={up?.reactedByMe ? 2.25 : 2}
                />{" "}
                {up?.count ?? 0}
              </button>

              <button
                type="button"
                title="Dislike"
                onClick={() => onReact(comment.id, THUMB_DOWN)}
                style={iconBtnStyle(!!down?.reactedByMe)}
              >
                <ThumbsDown
                  size={14}
                  fill={down?.reactedByMe ? "currentColor" : "none"}
                  strokeWidth={down?.reactedByMe ? 2.25 : 2}
                />{" "}
                {down?.count ?? 0}
              </button>
            </>
          )}

          {enableReplies && (
            <button
              type="button"
              onClick={() => onReply(comment.id)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                fontSize: 12,
                fontWeight: 500,
                color: "#6B7280",
                background: "none",
                border: "none",
                cursor: "pointer",
              }}
            >
              <ReplyIcon size={14} /> Reply
            </button>
          )}

          {/* change5: Delete (sirf apne comment par) - pehle inline confirm */}
          {canDelete && !confirmDelete && (
            <button
              type="button"
              title="Delete comment"
              aria-label="Delete comment"
              onClick={() => setConfirmDelete(true)}
              className="text-gray-500 hover:text-[#A00000] hover:bg-red-50 transition-colors"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                fontSize: 12,
                fontWeight: 500,
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: "2px 6px",
                borderRadius: 6,
              }}
            >
              <Trash2 size={14} /> Delete
            </button>
          )}
          {canDelete && confirmDelete && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                fontSize: 12,
                background: "#FEF2F2",
                border: "1px solid #FECACA",
                borderRadius: 8,
                padding: "2px 8px",
                animation: "cmtMentionItemIn 160ms ease-out both",
              }}
            >
              <span style={{ color: "#7F1D1D" }}>
                {comment.replies.length > 0
                  ? `Delete this comment? (${comment.replies.length} repl${comment.replies.length === 1 ? "y" : "ies"} will stay)`
                  : "Delete this comment?"}
              </span>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void runDelete()}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  background: "#A00000",
                  color: "white",
                  border: "none",
                  borderRadius: 6,
                  padding: "2px 10px",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: deleting ? "default" : "pointer",
                  opacity: deleting ? 0.7 : 1,
                }}
              >
                {deleting && <Loader2 size={12} className="animate-spin" />}
                Yes, delete
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
                className="text-gray-600 hover:text-gray-900"
                style={{ background: "none", border: "none", cursor: "pointer", fontSize: 12, fontWeight: 500 }}
              >
                Cancel
              </button>
            </span>
          )}

          {/* Collapse / expand replies */}
          {hasReplies && (
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                fontSize: 12,
                fontWeight: 600,
                color: "#A00000",
                background: "none",
                border: "none",
                cursor: "pointer",
                marginLeft: "auto",
              }}
            >
              <ChevronDown
                size={14}
                style={{
                  transition: "transform 280ms ease",
                  transform: expanded ? "rotate(180deg)" : "rotate(0deg)",
                }}
              />
              {expanded ? "Hide" : "View"} replies ({comment.replies.length})
            </button>
          )}
        </div>

        {/* Nested replies — collapsible, with a connecting line back to parent */}
        {hasReplies && (
          <div
            aria-hidden={!expanded}
            style={{
              display: "grid",
              gridTemplateRows: expanded ? "1fr" : "0fr",
              opacity: expanded ? 1 : 0,
              visibility: expanded ? "visible" : "hidden",
              transition: `grid-template-rows 280ms ease, opacity 220ms ease, visibility 0s linear ${expanded ? 0 : 280}ms`,
            }}
          >
            <div style={{ overflow: "hidden", minHeight: 0 }}>
              <div
                style={{
                  marginTop: 12,
                  paddingLeft: 16,
                  borderLeft: "2px solid #F3F4F6",
                  display: "flex",
                  flexDirection: "column",
                  gap: 14,
                }}
              >
                {comment.replies.map((reply) => (
                  <CommentItem
                    key={reply.id}
                    comment={reply}
                    onReact={onReact}
                    onReply={onReply}
                    mentionNames={mentionNames}
                    enableReplies={enableReplies}
                    enableReactions={enableReactions}
                    onDelete={onDelete}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const CommentThread = ({
  comments,
  onReact,
  onReply,
  mentionNames,
  enableReplies = true,
  enableReactions = true,
  onDelete,
}: CommentThreadProps) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
    {comments.map((comment) => (
      <CommentItem
        key={comment.id}
        comment={comment}
        onReact={onReact}
        onReply={onReply}
        mentionNames={mentionNames}
        enableReplies={enableReplies}
        enableReactions={enableReactions}
        onDelete={onDelete}
      />
    ))}
  </div>
);
