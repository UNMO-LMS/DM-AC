import React, { useEffect, useMemo, useState } from "react";
import { Loader2, Pencil, User } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "./QuotationCollapsibleCardHeader";
import toast from "react-hot-toast";
import { quotationService } from "../../api/quotationService";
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
  const [draftMessage, setDraftMessage] = useState("");
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [sending, setSending] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editingCommentText, setEditingCommentText] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const editWordCount = useMemo(
    () => countInternalNoteWords(editingCommentText),
    [editingCommentText]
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

  const draftWordCount = useMemo(() => countInternalNoteWords(draftMessage), [draftMessage]);

  const fetchComments = async () => {
    if (!quotationId) return;
    setLoadingComments(true);
    try {
      const data = await quotationService.getComments(quotationId);
      setComments(Array.isArray(data) ? (data as any) : []);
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
              <div className="w-full py-2.5 px-4 rounded-md bg-[#F3F4F6] text-center text-xs text-gray-400 font-medium mb-3">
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
                {pendingComments.map((text, idx) => (
                  <div key={`${idx}-${text.slice(0, 12)}`} className="pt-2 first:pt-0">
                    <p className="text-xs text-gray-700 whitespace-pre-wrap">{text}</p>
                  </div>
                ))}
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
                placeholder="Type here to add a message"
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
