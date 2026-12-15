import { useRef, useState, useEffect, useLayoutEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { EmployeeAvatar } from "../../shared/EmployeeAvatar";
import {
  Bold,
  Italic,
  Underline,
  Paperclip,
  Image as ImageIcon,
  Smile,
  AtSign,
  X,
  FileText,
  Loader2,
} from "lucide-react";
import type { CommentAttachment, MentionUser } from "./types";
import { normalizeEditorHtml } from "./richText";
import {
  countInternalNoteWords,
  INTERNAL_NOTE_MAX_WORDS,
  restrictInternalNoteInput,
} from "../../../lib/internalNoteLimits";

interface CommentInputProps {
  /** HTML string produced by the editor. */
  value: string;
  onChange: (v: string) => void;
  onPost: (attachment?: CommentAttachment | null) => void;
  replyingTo?: boolean;
  onCancelReply?: () => void;
  /** change4: "Replying to <naam>" banner (cross icon pehle) */
  replyToName?: string;
  /** change4: submit button ka text (default: Submit / Reply) */
  submitLabel?: string;
  /** change4: value badalte hi editor ma focus + cursor end ma */
  focusSignal?: string | number | null;
  placeholder?: string;
  onUploadFile?: (file: File) => Promise<CommentAttachment | null>;
  mentions?: MentionUser[];
  hideSubmit?: boolean;
  hideHint?: boolean;
  /** `embedded` — white editor inside a parent-bordered box (e.g. email modal). */
  /** `sidebar` — single compact box for sidebar panels (e.g. sales order notes). */
  variant?: "default" | "embedded" | "sidebar";
  tools?: Partial<{
    bold: boolean;
    italic: boolean;
    underline: boolean;
    attachFile: boolean;
    image: boolean;
    emoji: boolean;
    mention: boolean;
  }>;
}

const EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🔥", "🎉", "🙏", "👏", "✅"];

const toolIconStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 26,
  height: 26,
  borderRadius: 6,
  color: "#6B7280",
  background: "none",
  border: "none",
  cursor: "pointer",
};

/** Strip tags to test whether the editor is effectively empty. */
function plainText(html: string): string {
  if (typeof document === "undefined") return html.replace(/<[^>]*>/g, "");
  const div = document.createElement("div");
  div.innerHTML = html;
  return (div.textContent || "").replace(/\u00A0/g, " ");
}

export const CommentInput = ({
  value,
  onChange,
  onPost,
  replyingTo = false,
  onCancelReply,
  replyToName,
  submitLabel,
  focusSignal,
  placeholder = "Add comment...",
  onUploadFile,
  mentions = [],
  hideSubmit = false,
  hideHint = false,
  variant = "default",
  tools,
}: CommentInputProps) => {
  const embedded = variant === "embedded";
  const sidebar = variant === "sidebar";
  const boxed = embedded || sidebar;
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [attachment, setAttachment] = useState<CommentAttachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const [mention, setMention] = useState<{ query: string } | null>(null);
  const [internalMentions, setInternalMentions] = useState<MentionUser[]>([]);
  // change5: @ list ka highlighted item (hover + keyboard dono isi ko chalate hain)
  const [activeIdx, setActiveIdx] = useState(0);
  const [menuPos, setMenuPos] = useState<{
    left: number;
    width: number;
    above: boolean;
    edge: number;
    maxHeight: number;
  } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  // Remembers where the "@query" lives so we can replace it on selection.
  const mentionRange = useRef<{ node: Node; start: number; end: number } | null>(null);

  // change4: Reply dabane par cursor editor ma chala jaye
  useEffect(() => {
    if (focusSignal == null) return;
    const timer = window.setTimeout(() => {
      const el = editorRef.current;
      if (!el) return;
      el.focus();
      const sel = window.getSelection();
      if (sel) {
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 30);
    return () => window.clearTimeout(timer);
  }, [focusSignal]);

  const isEmpty = plainText(value).trim() === "";
  const canPost = (!isEmpty || !!attachment) && !uploading;

  // Sync value from props to DOM when it changes externally (like initial load or clearing)
  useEffect(() => {
    if (!editorRef.current) return;
    if (value === "" && editorRef.current.innerHTML !== "") {
      editorRef.current.innerHTML = "";
    } else if (value !== "" && editorRef.current.innerHTML === "") {
      editorRef.current.innerHTML = value;
    }
  }, [value]);

  // Fallback fetching of employees for mentions if parent didn't provide mentions
  useEffect(() => {
    if (mentions.length > 0) {
      setInternalMentions(mentions);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { api } = await import("../../../lib/api");
        const empRes = await api.get("/api/users/employees").catch(() => null);
        const usersList: any[] = Array.isArray(empRes?.data)
          ? empRes.data
          : Array.isArray(empRes?.data?.employees)
          ? empRes.data.employees
          : Array.isArray(empRes?.data?.users)
          ? empRes.data.users
          : [];

        if (!cancelled && usersList.length > 0) {
          setInternalMentions(
            usersList
              .filter((u: any) => u.fullName || u.name)
              .map((u: any) => ({
                id: u.id,
                name: (u.fullName || u.name || "")
                  .replace(/^(director|admin|machinist|manager|user|staff|operator):\s*/i, "")
                  .trim(),
                designation: u.designation || u.jobTitle || u.role,
                avatarUrl: u.profileImage || u.avatarUrl || null,
                avatarPresetId: u.avatarPresetId || null,
              }))
          );
        }
      } catch {
        /* non-fatal */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mentions]);

  const emitChange = () => {
    if (!editorRef.current) {
      onChange("");
      return;
    }
    const raw = normalizeEditorHtml(editorRef.current.innerHTML);
    const restricted = restrictInternalNoteInput(value, raw);
    if (restricted === raw) {
      onChange(raw);
      return;
    }
    editorRef.current.innerHTML = restricted || "";
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(editorRef.current);
    range.collapse(false);
    sel?.removeAllRanges();
    sel?.addRange(range);
    onChange(normalizeEditorHtml(editorRef.current.innerHTML));
  };

  const exec = (command: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false);
    emitChange();
  };

  const insertText = (snippet: string) => {
    editorRef.current?.focus();
    document.execCommand("insertText", false, snippet);
    emitChange();
  };

  const activeMentions = mentions.length > 0 ? mentions : internalMentions;

  const detectMention = () => {
    if (tools?.mention === false) {
      setMention(null);
      return;
    }
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current) {
      setMention(null);
      return;
    }
    const node = sel.anchorNode;
    if (!node || !editorRef.current.contains(node)) {
      setMention(null);
      return;
    }
    const offset = sel.anchorOffset;
    const before = (node.textContent || "").slice(0, offset);
    const m = /(^|\s)@([\w.'-]*)$/.exec(before);
    if (m && activeMentions.length > 0) {
      mentionRange.current = { node, start: offset - m[2].length - 1, end: offset };
      setMention({ query: m[2] });
    } else {
      setMention(null);
    }
  };

  const handleInput = () => {
    emitChange();
    detectMention();
  };

  const selectMention = (user: MentionUser) => {
    const info = mentionRange.current;
    if (!info) return;
    const range = document.createRange();
    try {
      range.setStart(info.node, info.start);
      range.setEnd(info.node, info.end);
    } catch {
      setMention(null);
      return;
    }
    range.deleteContents();

    const span = document.createElement("span");
    span.className = "mention";
    span.setAttribute("contenteditable", "false");
    span.style.color = "#A00000";
    span.style.fontWeight = "600";
    span.textContent = `@${user.name}`;
    range.insertNode(span);

    const space = document.createTextNode("\u00A0");
    span.after(space);

    const sel = window.getSelection();
    const after = document.createRange();
    after.setStartAfter(space);
    after.collapse(true);
    sel?.removeAllRanges();
    sel?.addRange(after);

    setMention(null);
    mentionRange.current = null;
    emitChange();
  };

  const handleFile = async (file: File | undefined) => {
    if (!file || !onUploadFile) return;
    setUploading(true);
    try {
      const att = await onUploadFile(file);
      if (att) setAttachment(att);
    } finally {
      setUploading(false);
    }
  };

  const submit = () => {
    if (hideSubmit) return;
    if (!canPost) return;
    onPost(attachment);
    setAttachment(null);
  };

  const filteredMentions = mention
    ? activeMentions.filter((u) => u.name.toLowerCase().includes(mention.query.toLowerCase())).slice(0, 8)
    : [];
  const mentionOpen = !!mention && (tools?.mention ?? true) && filteredMentions.length > 0;

  // change5: query ya open/close badalte hi highlight pehle item par
  useEffect(() => {
    setActiveIdx(0);
  }, [mention?.query, mentionOpen]);

  // change5: keyboard se select karte waqt active item list ma visible rahe
  useEffect(() => {
    if (!mentionOpen) return;
    menuRef.current
      ?.querySelector<HTMLElement>(`[data-idx="${activeIdx}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIdx, mentionOpen]);

  // change5: list ko document.body ma portal + position:fixed - card ke overflow:hidden se
  // clip / peeche nahi jayegi. Upar jagah kam ho to neeche khulegi.
  const updateMenuPos = useCallback(() => {
    const el = boxRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const gap = 6;
    const spaceAbove = r.top - 16;
    const spaceBelow = vh - r.bottom - 16;
    const above = spaceAbove >= 200 || spaceAbove >= spaceBelow;
    const maxHeight = Math.max(120, Math.min(280, (above ? spaceAbove : spaceBelow) - gap));
    setMenuPos({
      left: r.left,
      width: r.width,
      above,
      edge: above ? vh - r.top + gap : r.bottom + gap,
      maxHeight,
    });
  }, []);

  useLayoutEffect(() => {
    if (!mentionOpen) return;
    updateMenuPos();
    window.addEventListener("resize", updateMenuPos);
    window.addEventListener("scroll", updateMenuPos, true);
    return () => {
      window.removeEventListener("resize", updateMenuPos);
      window.removeEventListener("scroll", updateMenuPos, true);
    };
  }, [mentionOpen, mention?.query, updateMenuPos]);

  // change5: Down/Right = agla, Up/Left = pichla, Enter/Tab = select, Esc = band
  const handleMentionKey = (e: React.KeyboardEvent): boolean => {
    if (!mentionOpen) return false;
    const n = filteredMentions.length;
    switch (e.key) {
      case "ArrowDown":
      case "ArrowRight":
        e.preventDefault();
        setActiveIdx((i) => (i + 1) % n);
        return true;
      case "ArrowUp":
      case "ArrowLeft":
        e.preventDefault();
        setActiveIdx((i) => (i - 1 + n) % n);
        return true;
      case "Tab":
      case "Enter": {
        if (e.key === "Enter" && e.shiftKey) return false;
        e.preventDefault();
        const pick = filteredMentions[Math.min(activeIdx, n - 1)];
        if (pick) selectMention(pick);
        return true;
      }
      case "Escape":
        e.preventDefault();
        setMention(null);
        return true;
      default:
        return false;
    }
  };

  return (
    <div style={boxed ? undefined : { padding: "12px 16px", borderTop: "0.5px solid #F3F4F6" }}>
      {replyingTo && replyToName && (
        <div
          style={{
            fontSize: 12,
            color: "#A00000",
            marginBottom: 6,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <button
            type="button"
            onClick={onCancelReply}
            title="Cancel reply"
            aria-label="Cancel reply"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 18,
              height: 18,
              padding: 0,
              borderRadius: 999,
              background: "#F3F4F6",
              border: "none",
              cursor: "pointer",
              color: "#6B7280",
            }}
          >
            <X size={12} />
          </button>
          <span>
            Replying to <strong style={{ fontWeight: 600 }}>{replyToName}</strong>
          </span>
        </div>
      )}
      {replyingTo && !replyToName && (
        <div
          style={{
            fontSize: 11,
            color: "#A00000",
            marginBottom: 6,
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <span>Replying to comment</span>
          <button
            type="button"
            onClick={onCancelReply}
            style={{ background: "none", border: "none", cursor: "pointer", color: "#9CA3AF" }}
          >
            ✕
          </button>
        </div>
      )}

      <div
        ref={boxRef}
        style={{
          background: sidebar ? "#f8f7f6" : embedded ? "white" : "#F3F4F6",
          borderRadius: sidebar ? 12 : embedded ? 0 : 12,
          padding: sidebar ? 0 : embedded ? 0 : "10px 12px",
          border: sidebar ? "1px solid #e6e4e2" : embedded ? "none" : "1px solid #E5E7EB",
          position: "relative",
          overflow: "visible",
        }}
      >
        {/* WYSIWYG editor */}
        <div
          style={{
            position: "relative",
            padding: sidebar ? "10px 12px 4px" : embedded ? "12px 16px 0" : undefined,
          }}
        >
          {isEmpty && (
            <span
              style={{
                position: "absolute",
                top: sidebar ? 10 : 0,
                left: sidebar ? 12 : 0,
                color: "#9CA3AF",
                fontSize: 13,
                pointerEvents: "none",
              }}
            >
              {placeholder}
            </span>
          )}
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            onInput={handleInput}
            onBeforeInput={(e) => {
              const inputType = e.nativeEvent.inputType;
              if (inputType.startsWith("delete") || inputType.startsWith("history")) return;
              if (countInternalNoteWords(value) < INTERNAL_NOTE_MAX_WORDS) return;
              const sel = window.getSelection();
              if (sel && !sel.isCollapsed) return;
              e.preventDefault();
            }}
            onBlur={() => setMention(null)}
            onKeyDown={(e) => {
              if (handleMentionKey(e)) return;
              if (e.key === "Escape") setMention(null);
              if (!hideSubmit && e.key === "Enter" && !e.shiftKey && !mentionOpen) {
                e.preventDefault();
                submit();
              }
            }}
            style={{
              fontSize: 13,
              color: "#374151",
              outline: "none",
              minHeight: sidebar ? 72 : embedded ? 120 : 48,
              maxHeight: sidebar ? 120 : embedded ? 200 : 160,
              overflowY: "auto",
              lineHeight: 1.5,
              wordBreak: "break-word",
            }}
          />
        </div>

        {attachment && tools?.attachFile !== false && (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              background: "white",
              border: "1px solid #E5E7EB",
              borderRadius: 8,
              padding: "4px 8px",
              fontSize: 12,
              color: "#374151",
              marginTop: 4,
              marginLeft: sidebar ? 12 : 0,
              marginBottom: sidebar ? 4 : 0,
              maxWidth: "calc(100% - 24px)",
            }}
          >
            <FileText size={14} style={{ color: "#A00000", flexShrink: 0 }} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {attachment.name}
            </span>
            <button
              type="button"
              onClick={() => setAttachment(null)}
              style={{ background: "none", border: "none", cursor: "pointer", color: "#9CA3AF", display: "flex" }}
            >
              <X size={13} />
            </button>
          </div>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: embedded ? 0 : sidebar ? 0 : 6,
            ...(embedded
              ? {
                  borderTop: "1px solid #F3F4F6",
                  background: "#F9FAFB",
                  padding: "6px 12px",
                }
              : sidebar
                ? {
                    borderTop: "1px solid #eceae8",
                    background: "#f3f2f1",
                    padding: "6px 10px",
                  }
                : {}),
          }}
        >
          <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 2 }}>
            {(tools?.bold ?? true) && (
            <button
              type="button"
              title="Bold"
              onMouseDown={(e) => {
                e.preventDefault();
                exec("bold");
              }}
              style={toolIconStyle}
            >
              <Bold size={16} />
            </button>
            )}
            {(tools?.italic ?? true) && (
            <button
              type="button"
              title="Italic"
              onMouseDown={(e) => {
                e.preventDefault();
                exec("italic");
              }}
              style={toolIconStyle}
            >
              <Italic size={16} />
            </button>
            )}
            {(tools?.underline ?? true) && (
            <button
              type="button"
              title="Underline"
              onMouseDown={(e) => {
                e.preventDefault();
                exec("underline");
              }}
              style={toolIconStyle}
            >
              <Underline size={16} />
            </button>
            )}
            {(tools?.attachFile ?? true) && (
              <span style={{ width: 1, height: 16, background: "#D1D5DB", margin: "0 4px" }} />
            )}
            {(tools?.attachFile ?? true) && (
            <button type="button" title="Attach file" onClick={() => fileInputRef.current?.click()} style={toolIconStyle}>
              <Paperclip size={16} />
            </button>
            )}
            {(tools?.image ?? true) && (
            <button type="button" title="Add image" onClick={() => imageInputRef.current?.click()} style={toolIconStyle}>
              <ImageIcon size={16} />
            </button>
            )}
            {(tools?.emoji ?? true) && (
            <button
              type="button"
              title="Emoji"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setEmojiOpen((o) => !o)}
              style={toolIconStyle}
            >
              <Smile size={16} />
            </button>
            )}
            {(tools?.mention ?? true) && (
            <button
              type="button"
              title="Mention"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                insertText("@");
                setTimeout(detectMention, 10);
              }}
              style={toolIconStyle}
            >
              <AtSign size={16} />
            </button>
            )}

            {emojiOpen && (tools?.emoji ?? true) && (
              <div
                style={{
                  position: "absolute",
                  bottom: "120%",
                  left: 0,
                  zIndex: 100,
                  background: "white",
                  border: "1px solid #E5E7EB",
                  borderRadius: 12,
                  padding: 8,
                  display: "grid",
                  gridTemplateColumns: "repeat(5, 1fr)",
                  gap: 4,
                  boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
                }}
              >
                {EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      insertText(em);
                      setEmojiOpen(false);
                    }}
                    style={{
                      fontSize: 18,
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      padding: 4,
                      borderRadius: 6,
                    }}
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!hideSubmit && (
          <button
            type="button"
            onClick={submit}
            disabled={!canPost}
            style={{
              background: canPost ? "#A00000" : "#E5B4B4",
              color: "white",
              border: "none",
              borderRadius: sidebar ? 999 : 8,
              padding: sidebar ? "6px 16px" : "7px 18px",
              fontSize: sidebar ? 12 : 13,
              fontWeight: 600,
              cursor: canPost ? "pointer" : "not-allowed",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            {uploading && <Loader2 size={14} className="animate-spin" />}
            {submitLabel ?? (replyingTo ? "Reply" : "Submit")}
          </button>
          )}
        </div>

        {/* Mention dropdown (change5: portal + hover + keyboard) */}
        {mentionOpen &&
          menuPos &&
          createPortal(
            <div
              ref={menuRef}
              role="listbox"
              aria-label="Mention a user"
              style={{
                position: "fixed",
                left: menuPos.left,
                width: menuPos.width,
                ...(menuPos.above ? { bottom: menuPos.edge } : { top: menuPos.edge }),
                zIndex: 99999,
                background: "white",
                border: "1px solid #E5E7EB",
                borderRadius: 10,
                boxShadow: "0 12px 32px rgba(0,0,0,0.16)",
                overflow: "hidden",
                display: "flex",
                flexDirection: "column",
                maxHeight: menuPos.maxHeight,
                animation: "cmtMentionIn 160ms ease-out",
                transformOrigin: menuPos.above ? "bottom center" : "top center",
              }}
            >
              <style>{`@keyframes cmtMentionIn{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}@keyframes cmtMentionItemIn{from{opacity:0;transform:translateX(-6px)}to{opacity:1;transform:none}}`}</style>
              <div style={{ overflowY: "auto", flex: 1, minHeight: 0 }}>
                {filteredMentions.map((u, mi) => {
                  const active = mi === activeIdx;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      data-idx={mi}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => selectMention(u)}
                      onMouseEnter={() => setActiveIdx(mi)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        width: "100%",
                        textAlign: "left",
                        border: "none",
                        borderLeft: active ? "3px solid #A00000" : "3px solid transparent",
                        background: active ? "#FDF2F2" : "white",
                        cursor: "pointer",
                        padding: "8px 12px 8px 9px",
                        transition: "background 120ms ease, border-color 120ms ease",
                        animation: "cmtMentionItemIn 180ms ease-out both",
                        animationDelay: `${mi * 28}ms`,
                      }}
                    >
                      <EmployeeAvatar
                        name={u.name}
                        avatarUrl={u.avatarUrl}
                        avatarPresetId={u.avatarPresetId}
                        size="sm"
                        className="border border-gray-100 shrink-0"
                      />
                      <span style={{ minWidth: 0 }}>
                        <span
                          style={{
                            display: "block",
                            fontSize: 13,
                            fontWeight: active ? 600 : 500,
                            color: active ? "#A00000" : "#111827",
                          }}
                        >
                          {u.name}
                        </span>
                        {u.designation && (
                          <span style={{ display: "block", fontSize: 11, color: "#9CA3AF" }}>{u.designation}</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div
                style={{
                  flexShrink: 0,
                  borderTop: "1px solid #F3F4F6",
                  background: "#FAFAFA",
                  padding: "4px 12px",
                  fontSize: 10.5,
                  color: "#9CA3AF",
                }}
              >
                Up/Down to move - Enter to select - Esc to close
              </div>
            </div>,
            document.body
          )}
      </div>
      {!hideHint && (
        <p style={{ fontSize: 11, color: sidebar ? "#c4c4c4" : "#D1D5DB", marginTop: 4, marginBottom: 0 }}>
          Shift+Enter for new line
        </p>
      )}

      {(tools?.attachFile ?? true) && (
      <input
        ref={fileInputRef}
        type="file"
        style={{ display: "none" }}
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      )}
      {(tools?.image ?? true) && (
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      )}
    </div>
  );
};
