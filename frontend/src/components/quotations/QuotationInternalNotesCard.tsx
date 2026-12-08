import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, Loader2, Pencil, User } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "./QuotationCollapsibleCardHeader";
import { CardIcon } from "./design/CardIcon";
import toast from "react-hot-toast";
import { quotationService } from "../../api/quotationService";
import {
  countInternalNoteWords,
  INTERNAL_NOTE_MAX_WORDS,
  internalNoteWordLimitError,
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
  notes: string;
  readOnly?: boolean;
  defaultCollapsed?: boolean;
  fieldErrors?: Record<string, string>;
  emphasizeMissing?: boolean;
  onNotesChange: (val: string) => void;
}

export const QuotationInternalNotesCard: React.FC<Props> = ({
  quotationId,
  notes,
  readOnly = false,
  defaultCollapsed = true,
  fieldErrors = {},
  emphasizeMissing = false,
  onNotesChange,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const hasMissing = Boolean(fieldErrors.notes);

  useEffect(() => {
    if (emphasizeMissing && hasMissing) setCollapsed(false);
  }, [emphasizeMissing, hasMissing]);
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
  const editOverWordLimit = editWordCount > INTERNAL_NOTE_MAX_WORDS;
  const editWordLimitError = useMemo(
    () => (editingCommentText.trim() ? internalNoteWordLimitError(editingCommentText) : null),
    [editingCommentText]
  );

  const handleSaveCommentEdit = async (commentId: number) => {
    const trimmed = editingCommentText.trim();
    if (!trimmed) {
      toast.error("Note cannot be empty");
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
      const updatedList = comments.map((c) =>
        c.id === commentId ? { ...c, comment: trimmed } : c
      );
      onNotesChange(updatedList.map((c) => c.comment).join("\n"));
      setEditingCommentId(null);
      setEditingCommentText("");
      toast.success("Note updated");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to update note");
    } finally {
      setSavingEdit(false);
    }
  };

  const draftWordCount = useMemo(() => countInternalNoteWords(draftMessage), [draftMessage]);
  const draftOverWordLimit = draftWordCount > INTERNAL_NOTE_MAX_WORDS;
  const draftWordLimitError = useMemo(
    () => (draftMessage.trim() ? internalNoteWordLimitError(draftMessage) : null),
    [draftMessage]
  );

  // Fetch real comments from server when quotationId is available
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
        toast.success("Note added");
        setDraftMessage("");
        // Keep form-level notes in sync so Won validation clears "Notes" missing.
        const stamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        const next = notes ? `${notes}\n[${stamp}] ${text}` : `[${stamp}] ${text}`;
        onNotesChange(next);
        await fetchComments();
      } catch (err: any) {
        toast.error(err?.response?.data?.message || err?.message || "Failed to add note");
      } finally {
        setSending(false);
      }
    } else {
      // For draft quotations not yet saved
      const timestamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const updated = notes ? `${notes}\n[${timestamp}] ${text}` : `[${timestamp}] ${text}`;
      onNotesChange(updated);
      setDraftMessage("");
      toast.success("Note added to draft");
    }
  };

  const handleClear = () => {
    setDraftMessage("");
  };

  // Determine if there are messages
  const hasMessages = quotationId ? comments.length > 0 : Boolean(notes?.trim());

  return (
    <div className={`q-quotation-card${hasMissing ? " q-quotation-card--missing" : ""}`}>
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? "Expand Internal Notes" : "Collapse Internal Notes"}
      >
        <div className="flex items-center gap-2">
          <h2 className="q-card-title"><CardIcon name="notes" />
            Internal Notes
            {hasMissing ? (
              <span className="q-quotation-card__missing-pill">
                <AlertCircle className="w-3 h-3" aria-hidden />
                Missing
              </span>
            ) : null}
          </h2>
          {comments.length > 0 && (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-[#8B0000]">
              {comments.length}
            </span>
          )}
        </div>
      </QuotationCollapsibleCardHeader>

      <div
        className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body">
          {/* Messages Area */}
          {loadingComments ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-gray-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#8B0000]" />
              <span>Loading messages...</span>
            </div>
          ) : !hasMessages ? (
            <div className="w-full py-2.5 px-4 rounded-md bg-[#F3F4F6] text-center text-xs text-gray-400 font-medium mb-3">
              No Messages Have Been Created
            </div>
          ) : quotationId ? (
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
                              setEditingCommentText(c.comment || "");
                            }}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-gray-500 hover:text-[#8B0000] transition-colors cursor-pointer"
                            title="Edit note"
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
                          onChange={(e) => setEditingCommentText(e.target.value)}
                          disabled={savingEdit}
                          rows={3}
                          className={`w-full text-xs text-gray-700 bg-white border rounded-md p-2 outline-none resize-y ${
                            editOverWordLimit ? "border-red-400" : "border-gray-300 focus:border-[#8B0000]"
                          }`}
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[10px] font-medium tabular-nums ${
                              editOverWordLimit ? "text-red-600" : "text-gray-400"
                            }`}
                          >
                            {editWordCount}/{INTERNAL_NOTE_MAX_WORDS} words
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
                              disabled={savingEdit || !editingCommentText.trim() || editOverWordLimit}
                              onClick={() => void handleSaveCommentEdit(c.id)}
                              className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#8B0000] hover:bg-[#730000] rounded-md disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                            >
                              {savingEdit ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                              <span>Save</span>
                            </button>
                          </div>
                        </div>
                        {editWordLimitError ? (
                          <span className="text-[10px] text-red-600 block">{editWordLimitError}</span>
                        ) : null}
                      </div>
                    ) : (
                      <p className="text-xs text-gray-700 whitespace-pre-wrap">{c.comment}</p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : readOnly ? (
            <div className="mb-3 max-h-36 overflow-y-auto p-2.5 bg-gray-50 rounded-lg border border-gray-100 text-xs text-gray-700 whitespace-pre-wrap">
              {notes}
            </div>
          ) : (
            <div className="mb-3 p-2.5 bg-gray-50 rounded-lg border border-gray-200 focus-within:border-gray-400 transition-colors">
              <textarea
                value={notes}
                onChange={(e) => onNotesChange(e.target.value)}
                rows={3}
                className="w-full text-xs text-gray-700 bg-transparent outline-none resize-y"
                aria-label="Edit draft internal notes"
              />
            </div>
          )}

          {/* Textarea */}
          <div
            className={`border rounded-lg p-3 bg-white mb-3 focus-within:border-gray-400 transition-colors ${
              hasMissing || draftOverWordLimit ? "border-red-400" : "border-gray-200"
            }`}
          >
            <textarea
              disabled={readOnly || sending}
              value={draftMessage}
              onChange={(e) => setDraftMessage(e.target.value)}
              placeholder="Type here to add a message"
              rows={3}
              aria-describedby="q-internal-notes-word-count"
              className="w-full text-xs text-gray-700 placeholder-gray-400 outline-none resize-none bg-transparent"
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
            />
            <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-gray-100">
              <span
                id="q-internal-notes-word-count"
                className={`text-[11px] font-medium tabular-nums ${
                  draftOverWordLimit ? "text-red-600" : "text-gray-400"
                }`}
                aria-live="polite"
              >
                {draftWordCount}/{INTERNAL_NOTE_MAX_WORDS} words
              </span>
              <span className="text-[10px] text-gray-400">Max {INTERNAL_NOTE_MAX_WORDS} words per message</span>
            </div>
          </div>
          {draftWordLimitError ? (
            <span className="q-field-helper mb-3 block text-red-600">{draftWordLimitError}</span>
          ) : null}
          {hasMissing ? (
            <span className="q-field-helper mb-3 block">
              {fieldErrors.notes || "Notes are required."}
            </span>
          ) : null}

          {/* Buttons: Clear & Send */}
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
                onClick={handleSend}
                disabled={sending || !draftMessage.trim() || draftOverWordLimit}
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
