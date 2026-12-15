import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Loader2, Pencil, Trash2, User } from "lucide-react";
import { createPortal } from "react-dom";
import "../ui/unsaved-changes-modal.css";
import { QuotationCollapsibleCardHeader } from "./QuotationCollapsibleCardHeader";
import toast from "react-hot-toast";
import { quotationService } from "../../api/quotationService";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { showConfirmModal } from "../ui/ConfirmModal";
import {
  clampInternalNoteToMaxWords,
  countInternalNoteWords,
  INTERNAL_NOTE_MAX_WORDS,
  internalNoteWordLimitError,
  restrictInternalNoteInput,
  shouldBlockInternalNoteInsert,
} from "../../lib/internalNoteLimits";

interface CommentRecord {
  id: number;
  comment: string;
  created_by: string;
  created_at: string;
  attachment_path?: string | null;
}

interface Props {
  quotationId?: number | string;
  readOnly?: boolean;
  defaultCollapsed?: boolean;
  /** Draft comments before the quotation exists (flushed on create). */
  pendingComments?: string[];
  onPendingCommentsChange?: (comments: string[]) => void;
}

/** Sidebar Comments feed (not PDF-facing). Formerly titled "Internal Notes". */
export const QuotationInternalNotesCard: React.FC<Props> = ({
  quotationId,
  readOnly = false,
  defaultCollapsed = true,
  pendingComments = [],
  onPendingCommentsChange,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [deleteDraftIdx, setDeleteDraftIdx] = useState<number | null>(null); // change3-uc-modal
  const { user: currentUser } = useCurrentUser(); // change2-draft-author
  const draftAuthorName = currentUser?.fullName?.trim() || "Draft comment";
  const [draftMessage, setDraftMessage] = useState("");
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [sending, setSending] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editingCommentText, setEditingCommentText] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<number | null>(null);
  const [editingPendingIdx, setEditingPendingIdx] = useState<number | null>(null);
  const [editingPendingText, setEditingPendingText] = useState("");
  const autoExpandedKeyRef = useRef<string | null>(null);

  const editWordCount = useMemo(
    () => countInternalNoteWords(editingCommentText),
    [editingCommentText]
  );
  const pendingEditWordCount = useMemo(
    () => countInternalNoteWords(editingPendingText),
    [editingPendingText]
  );

  const handleSaveCommentEdit = async (commentId: number) => {
    const trimmed = editingCommentText.trim();
    if (!trimmed) {
      toast.error("Comment cannot be empty");
      return;
    }
    const wordLimitErr = internalNoteWordLimitError(trimmed);
    if (wordLimitErr) {
      toast.error(wordLimitErr);
      return;
    }
    setSavingEdit(true);
    try {
      await quotationService.updateComment(commentId, trimmed);
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, comment: trimmed } : c))
      );
      setEditingCommentId(null);
      setEditingCommentText("");
      toast.success("Comment updated");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to update comment");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteComment = (commentId: number) => {
    showConfirmModal({
      title: "Delete Comment?",
      type: "danger",
      message: "This will permanently remove this comment from the quotation.",
      confirmText: "Delete",
      cancelText: "Cancel",
      onConfirm: async () => {
        setDeletingCommentId(commentId);
        try {
          await quotationService.deleteComment(commentId);
          setComments((prev) => prev.filter((c) => c.id !== commentId));
          if (editingCommentId === commentId) {
            setEditingCommentId(null);
            setEditingCommentText("");
          }
          toast.success("Comment deleted");
        } catch (err: any) {
          toast.error(err?.response?.data?.message || err?.message || "Failed to delete comment");
        } finally {
          setDeletingCommentId(null);
        }
      },
    });
  };

  const handleSavePendingEdit = (idx: number) => {
    const trimmed = editingPendingText.trim();
    if (!trimmed) {
      toast.error("Comment cannot be empty");
      return;
    }
    const wordLimitErr = internalNoteWordLimitError(trimmed);
    if (wordLimitErr) {
      toast.error(wordLimitErr);
      return;
    }
    const next = pendingComments.map((item, i) => (i === idx ? trimmed : item));
    onPendingCommentsChange?.(next);
    setEditingPendingIdx(null);
    setEditingPendingText("");
    toast.success("Draft comment updated");
  };

  const handleDeletePending = (idx: number) => {
    setDeleteDraftIdx(idx);
  };

  const confirmDeletePending = () => {
    const idx = deleteDraftIdx;
    setDeleteDraftIdx(null);
    if (idx === null) return;
    onPendingCommentsChange?.(pendingComments.filter((_, i) => i !== idx));
    if (editingPendingIdx === idx) {
      setEditingPendingIdx(null);
      setEditingPendingText("");
    }
    toast.success("Draft comment removed");
  };
  const draftWordCount = useMemo(() => countInternalNoteWords(draftMessage), [draftMessage]);

  const fetchComments = async () => {
    if (!quotationId) return;
    setLoadingComments(true);
    try {
      const data = await quotationService.getComments(quotationId);
      const list = Array.isArray(data) ? (data as any) : [];
      setComments(list);
      const key = String(quotationId);
      if (list.length > 0 && autoExpandedKeyRef.current !== key) {
        autoExpandedKeyRef.current = key;
        setCollapsed(false);
      }
    } catch {
      setComments([]);
    } finally {
      setLoadingComments(false);
    }
  };

  useEffect(() => {
    if (quotationId) {
      void fetchComments();
    }
  }, [quotationId]);

  useEffect(() => {
    if (!quotationId && pendingComments.length > 0 && autoExpandedKeyRef.current !== "draft") {
      autoExpandedKeyRef.current = "draft";
      setCollapsed(false);
    }
  }, [quotationId, pendingComments.length]);

  // auto-open-filled:begin (change1) - reload par comments hon to card khud open
  const autoOpenedFilledRef = React.useRef(false);
  const hasAnyComments = comments.length > 0 || pendingComments.length > 0;
  React.useEffect(() => {
    if (hasAnyComments && !autoOpenedFilledRef.current) {
      autoOpenedFilledRef.current = true;
      setCollapsed(false);
    }
  }, [hasAnyComments]);
  // auto-open-filled:end

  const handleSend = async () => {
    const text = draftMessage.trim();
    if (!text) return;

    const wordLimitErr = internalNoteWordLimitError(text);
    if (wordLimitErr) {
      toast.error(wordLimitErr);
      return;
    }

    if (quotationId) {
      setSending(true);
      try {
        await quotationService.addComment(quotationId, text);
        toast.success("Comment added");
        setDraftMessage("");
        await fetchComments();
      } catch (err: any) {
        toast.error(err?.response?.data?.message || err?.message || "Failed to add comment");
      } finally {
        setSending(false);
      }
      return;
    }

    onPendingCommentsChange?.([...pendingComments, text]);
    setDraftMessage("");
    toast.success("Comment added to draft");
  };

  const handleClear = () => {
    setDraftMessage("");
  };

  const hasMessages = quotationId
    ? comments.length > 0
    : pendingComments.length > 0;

  return (
    <div className="q-quotation-card">
      {deleteDraftIdx !== null && typeof document !== "undefined"
        ? createPortal(
            <div
              className="uc-overlay"
              role="presentation"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) setDeleteDraftIdx(null);
              }}
            >
              <div
                className="uc-dialog"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="uc-del-title"
                aria-describedby="uc-del-desc"
              >
                <div className="uc-head">
                  <div className="uc-icon" aria-hidden="true">
                    <AlertTriangle size={18} strokeWidth={2} />
                  </div>
                  <h3 id="uc-del-title" className="uc-title">Delete this comment?</h3>
                  <p id="uc-del-desc" className="uc-desc">
                    This comment will be removed from the quotation. This cannot be undone.
                  </p>
                </div>
                <div className="uc-actions">
                  <button type="button" className="uc-btn uc-btn--outline" onClick={() => setDeleteDraftIdx(null)}>
                    Cancel
                  </button>
                  <button type="button" className="uc-btn uc-btn--primary" autoFocus onClick={confirmDeletePending}>
                    <Trash2 size={15} aria-hidden="true" /> Delete
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? "Expand Comments" : "Collapse Comments"}
      >
        <div className="flex items-center gap-2">
          <h2 className="q-card-title">Comments</h2>
          {(quotationId ? comments.length : pendingComments.length) > 0 && (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-[#8B0000]">
              {quotationId ? comments.length : pendingComments.length}
            </span>
          )}
        </div>
      </QuotationCollapsibleCardHeader>

      <div
        className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body">
            {loadingComments ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-gray-400">
                <Loader2 className="w-4 h-4 animate-spin text-[#8B0000]" />
                <span>Loading messages...</span>
              </div>
            ) : !hasMessages ? (
              <div className="q-comments-empty w-full py-2.5 px-4 rounded-md bg-[#F3F4F6] text-center text-xs text-gray-400 font-medium mb-3">
                No Messages Have Been Created
              </div>
            ) : quotationId && comments.length > 0 ? (
              <div className="mb-3 max-h-48 overflow-y-auto space-y-2 p-2.5 bg-gray-50/70 rounded-lg border border-gray-100 divide-y divide-gray-100">
                {comments.map((c) => {
                  const dateStr = c.created_at
                    ? new Date(c.created_at).toLocaleString([], {
                        dateStyle: "short",
                        timeStyle: "short",
                      })
                    : "";
                  const isEditingThis = !readOnly && editingCommentId === c.id;
                  return (
                    <div key={c.id} className="pt-2 first:pt-0">
                      <div className="flex items-center justify-between text-[11px] text-gray-500 mb-0.5">
                        <span className="font-semibold text-gray-800 flex items-center gap-1">
                          <User className="w-3 h-3 text-gray-400" />
                          {c.created_by || "User"}
                        </span>
                        <div className="flex items-center gap-2">
                          <span>{dateStr}</span>
                          {!readOnly && !isEditingThis && (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCommentId(c.id);
                                  setEditingCommentText(
                                    clampInternalNoteToMaxWords(c.comment || "")
                                  );
                                }}
                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-gray-500 hover:text-[#8B0000] transition-colors cursor-pointer"
                                title="Edit comment"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                disabled={deletingCommentId === c.id}
                                onClick={() => handleDeleteComment(c.id)}
                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-gray-400 hover:text-red-600 transition-colors cursor-pointer disabled:opacity-40"
                                title="Delete comment"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                      {isEditingThis ? (
                        <div className="mt-1 space-y-1.5">
                          <textarea
                            value={editingCommentText}
                            onChange={(e) =>
                              setEditingCommentText(
                                restrictInternalNoteInput(editingCommentText, e.target.value)
                              )
                            }
                            onBeforeInput={(e) => {
                              const t = e.currentTarget;
                              if (
                                shouldBlockInternalNoteInsert(
                                  editingCommentText,
                                  t.selectionStart,
                                  t.selectionEnd,
                                  e.nativeEvent.inputType
                                )
                              ) {
                                e.preventDefault();
                              }
                            }}
                            disabled={savingEdit}
                            rows={3}
                            className="w-full text-xs text-gray-700 bg-white border border-gray-300 focus:border-[#8B0000] rounded-md p-2 outline-none resize-y"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-medium tabular-nums text-gray-400">
                              {editWordCount}/{INTERNAL_NOTE_MAX_WORDS}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={() => {
                                  setEditingCommentId(null);
                                  setEditingCommentText("");
                                }}
                                className="px-2.5 py-1 text-[11px] font-semibold text-gray-600 bg-white border border-gray-300 rounded-md hover:bg-gray-50 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={savingEdit || !editingCommentText.trim()}
                                onClick={() => void handleSaveCommentEdit(c.id)}
                                className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#8B0000] hover:bg-[#730000] rounded-md disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                              >
                                {savingEdit ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                                <span>Save</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-gray-700 whitespace-pre-wrap">{c.comment}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mb-3 max-h-48 overflow-y-auto space-y-2 p-2.5 bg-gray-50/70 rounded-lg border border-gray-100 divide-y divide-gray-100">
                {pendingComments.map((text, idx) => {
                  const isEditingPending = !readOnly && editingPendingIdx === idx;
                  return (
                    <div key={`${idx}-${text.slice(0, 12)}`} className="pt-2 first:pt-0">
                      <div className="flex items-center justify-between text-[11px] text-gray-500 mb-0.5">
                        <span className="font-semibold text-gray-700">{draftAuthorName}</span>
                        {!readOnly && !isEditingPending && (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPendingIdx(idx);
                                setEditingPendingText(clampInternalNoteToMaxWords(text));
                              }}
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-gray-500 hover:text-[#8B0000] transition-colors cursor-pointer"
                              title="Edit draft comment"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePending(idx)}
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-gray-400 hover:text-red-600 transition-colors cursor-pointer"
                              title="Delete draft comment"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </div>
                      {isEditingPending ? (
                        <div className="mt-1 space-y-1.5">
                          <textarea
                            value={editingPendingText}
                            onChange={(e) =>
                              setEditingPendingText(
                                restrictInternalNoteInput(editingPendingText, e.target.value)
                              )
                            }
                            onBeforeInput={(e) => {
                              const t = e.currentTarget;
                              if (
                                shouldBlockInternalNoteInsert(
                                  editingPendingText,
                                  t.selectionStart,
                                  t.selectionEnd,
                                  e.nativeEvent.inputType
                                )
                              ) {
                                e.preventDefault();
                              }
                            }}
                            rows={3}
                            className="w-full text-xs text-gray-700 bg-white border border-gray-300 focus:border-[#8B0000] rounded-md p-2 outline-none resize-y"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-medium tabular-nums text-gray-400">
                              {pendingEditWordCount}/{INTERNAL_NOTE_MAX_WORDS}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPendingIdx(null);
                                  setEditingPendingText("");
                                }}
                                className="px-2.5 py-1 text-[11px] font-semibold text-gray-600 bg-white border border-gray-300 rounded-md hover:bg-gray-50 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={!editingPendingText.trim()}
                                onClick={() => handleSavePendingEdit(idx)}
                                className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#8B0000] hover:bg-[#730000] rounded-md disabled:opacity-40 cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-gray-700 whitespace-pre-wrap">{text}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="border rounded-lg p-3 bg-white mb-3 focus-within:border-gray-400 transition-colors border-gray-200">
              <textarea
                disabled={readOnly || sending}
                value={draftMessage}
                onChange={(e) =>
                  setDraftMessage(restrictInternalNoteInput(draftMessage, e.target.value))
                }
                onBeforeInput={(e) => {
                  const t = e.currentTarget;
                  if (
                    shouldBlockInternalNoteInsert(
                      draftMessage,
                      t.selectionStart,
                      t.selectionEnd,
                      e.nativeEvent.inputType
                    )
                  ) {
                    e.preventDefault();
                  }
                }}
                rows={3}
                aria-describedby="q-comments-word-count"
                className="w-full text-xs text-gray-700 placeholder-gray-400 outline-none resize-none bg-transparent"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
              />
              <div className="flex items-center justify-end gap-2 mt-2 pt-2 border-t border-gray-100">
                <span
                  id="q-comments-word-count"
                  className="text-[11px] font-medium tabular-nums text-gray-400"
                  aria-live="polite"
                >
                  {draftWordCount}/{INTERNAL_NOTE_MAX_WORDS}
                </span>
              </div>
            </div>

            {!readOnly && (
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={sending || !draftMessage}
                  className="px-4 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer shadow-2xs disabled:opacity-40"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={sending || !draftMessage.trim()}
                  className="px-5 py-1.5 text-xs font-semibold text-white bg-[#8B0000] hover:bg-[#730000] rounded-lg transition-colors cursor-pointer shadow-2xs disabled:opacity-40 flex items-center gap-1.5"
                >
                  {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>Send</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
