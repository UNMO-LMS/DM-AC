import { useCallback, useEffect, useMemo, useRef, useState, forwardRef, useImperativeHandle } from "react";
import { api } from "../../../lib/api";
import { CommentThread } from "./CommentThread";
import { CommentInput } from "./CommentInput";
import type { CommentNode, Reaction, CommentPanelProps, CommentAttachment, MentionUser } from "./types";
import { EmployeeAvatar } from "../../shared/EmployeeAvatar";
import { EmployeeHoverCard } from "../../employees/EmployeeHoverCard";
import { sanitizeCommentHtml, looksLikeHtml, prepareCommentForDisplay } from "./richText";
import {
  countInternalNoteWords,
  INTERNAL_NOTE_MAX_WORDS,
  internalNoteWordLimitError,
  restrictInternalNoteInput,
} from "../../../lib/internalNoteLimits";
import toast from "react-hot-toast";
import { ThumbsUp, ThumbsDown, X } from "lucide-react";

// draft-mode (change1)
const EMPTY_DRAFTS: string[] = [];
const THUMB_UP = "\uD83D\uDC4D";
const THUMB_DOWN = "\uD83D\uDC4E";

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatLabel(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diff = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function countAll(nodes: CommentNode[]): number {
  return nodes.reduce((sum, n) => sum + 1 + countAll(n.replies), 0);
}

/** change3: full date + time (richSidebar) */
function formatDateTime(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

/** change3: reply / mention markers comment text ke saath store hote hain (backend change ke baghair). */
function parseThreadMarkers(raw: string): { content: string; parentId: string | null } {
  const m = /<span data-reply-to="([^"]*)"><\/span>/.exec(raw);
  const content = raw
    .replace(/<span data-reply-to="[^"]*"><\/span>/g, "")
    .replace(/<span data-mention-ids="[\d,]*"><\/span>/g, "");
  return { content, parentId: m ? m[1] : null };
}

/** change3: editor ke "@Name" text se mentioned user ids nikalo */
function mentionIdsFromHtml(html: string, users: MentionUser[]): number[] {
  const text = html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/Â /g, " ");
  const ids = new Set<number>();
  users.forEach((u) => {
    if (!u.name) return;
    if (text.includes("@" + u.name)) {
      const n = Number(u.id);
      if (n > 0) ids.add(n);
    }
  });
  return Array.from(ids);
}

function normalizeQuotationComment(c: any) {
  return {
    id: c.id,
    authorId: c.authorId ?? c.userId ?? c.user?.id ?? c.commentedByUserId ?? null,
    authorAvatarUrl: c.authorAvatarUrl ?? c.user?.avatarUrl ?? c.user?.profileImage ?? c.avatarUrl ?? null,
    authorAvatarPresetId: c.authorAvatarPresetId ?? c.user?.avatarPresetId ?? c.avatarPresetId ?? null,
    commentText: c.comment ?? c.message ?? c.commentText ?? "",
    createdAt: c.created_at ?? c.createdAt,
    userName: c.created_by ?? c.authorName ?? c.user?.fullName ?? "",
    user: c.user ?? { fullName: c.created_by ?? c.authorName },
    attachmentPath: c.attachment_path ?? c.attachmentPath ?? null,
    attachmentName: (c.attachment_path || c.attachmentPath) ? (c.attachment_path || c.attachmentPath).split("/").pop() : null,
    replies: [],
    _serverReactions: c.reactions ?? [],
    _myReactions: c.myReactions ?? [],
  };
}

function reactionsFromQuotationRow(c: any): Reaction[] {
  const mine = new Set(c._myReactions ?? c.myReactions ?? []);
  return (c._serverReactions ?? c.reactions ?? []).map((r: any) => ({
    emoji: r.emoji,
    count: Number(r.count) || 0,
    reactedByMe: Boolean(r.reactedByMe) || mine.has(r.emoji),
  }));
}

/** Build reactionsMap from API comment trees (roots + nested replies). */
function reactionsMapFromCommentTree(roots: any[]): Record<string, Reaction[]> {
  const fromServer: Record<string, Reaction[]> = {};
  const walk = (nodes: any[]) => {
    for (const c of nodes) {
      const rx = reactionsFromQuotationRow(c);
      if (rx.length) fromServer[c.id] = rx;
      if (Array.isArray(c.replies) && c.replies.length) walk(c.replies);
    }
  };
  walk(roots);
  return fromServer;
}

import type { CommentPanelHandle } from "./types";

function canonicalReactionNoteType(
  entityKind: string,
  flags: {
    isQuotation: boolean;
    isSalesOrder: boolean;
    isPurchaseOrder: boolean;
    isVendor: boolean;
    isContract: boolean;
  }
): string {
  if (flags.isContract) return "contract";
  if (flags.isVendor) return "vendor";
  if (flags.isQuotation) return "quotation";
  if (flags.isSalesOrder) return "sales_order";
  if (flags.isPurchaseOrder) return "purchase_order";
  if (entityKind === "customer") return "customer";
  return entityKind;
}

export const CommentPanel = forwardRef<CommentPanelHandle, CommentPanelProps>(({ entityId, entityType, onCountChange, variant = "default", readOnly = false, draftMode = false, draftComments, onDraftCommentsChange, draftReactions, onDraftReactionsChange, richSidebar = false, draftFiles, onDraftFilesChange, onClose, emptyState, loadingState }, ref) => {
  const isSidebar = variant === "sidebar";
  const isDraft = draftMode; // draft-mode (change1)
  const entityKind = String(entityType || "").trim().toLowerCase();
  const isQuotation = entityKind === "quotation";
  const isSalesOrder = entityKind === "sales_order" || entityKind === "sales-order";
  const isPurchaseOrder = entityKind === "purchase_order" || entityKind === "purchase-order";
  const isVendor = entityKind === "vendor";
  const isContract =
    entityKind === "contract" || entityKind === "contract-review" || entityKind === "contract_review";
  const isLegacyNotes = isQuotation || isSalesOrder || isPurchaseOrder;
  const reactionNoteType = canonicalReactionNoteType(entityKind, {
    isQuotation,
    isSalesOrder,
    isPurchaseOrder,
    isVendor,
    isContract,
  });

  const [rawComments, setRawComments] = useState<any[]>([]);
  const [userId, setUserId] = useState<number | null>(null);
  const [userName, setUserName] = useState<string>("You");
  const [userAvatarUrl, setUserAvatarUrl] = useState<string | null>(null);
  const [userAvatarPresetId, setUserAvatarPresetId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [replyText, setReplyText] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [replyingTo, setReplyingTo] = useState<string | number | null>(null);
  const [replyFocusTick, setReplyFocusTick] = useState(0); // change4
  const [reactionsMap, setReactionsMap] = useState<Record<string, Reaction[]>>({});
  const [mentions, setMentions] = useState<MentionUser[]>([]);
  const [employeeMap, setEmployeeMap] = useState<Record<string, { id: number; name: string; avatarUrl?: string | null; avatarPresetId?: string | null }>>({});

  const fetchComments = useCallback(async () => {
    if (isDraft) {
      // draft-mode (change1): record abhi bana nahi, server se kuch fetch nahi hoga
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      if (isQuotation) {
        const res = await api.get(`/api/quotation-comments/${entityId}`);
        const list = Array.isArray(res.data) ? res.data : res.data?.comments ?? [];
        const normalized = list.map(normalizeQuotationComment);
        setRawComments(normalized);
        const fromServer: Record<string, Reaction[]> = {};
        normalized.forEach((c: ReturnType<typeof normalizeQuotationComment>) => {
          const rx = reactionsFromQuotationRow(c);
          if (rx.length) fromServer[c.id] = rx;
        });
        setReactionsMap(fromServer);
      } else if (isSalesOrder) {
        const res = await api.get(`/api/sales-order-comments/${entityId}`);
        const list = Array.isArray(res.data) ? res.data : res.data?.comments ?? [];
        const normalized = list.map(normalizeQuotationComment);
        setRawComments(normalized);
        const fromServer: Record<string, Reaction[]> = {};
        normalized.forEach((c: ReturnType<typeof normalizeQuotationComment>) => {
          const rx = reactionsFromQuotationRow(c);
          if (rx.length) fromServer[c.id] = rx;
        });
        setReactionsMap(fromServer);
      } else if (isPurchaseOrder) {
        const res = await api.get(`/api/purchase-comment/${entityId}`);
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        const normalized = list.map(normalizeQuotationComment);
        setRawComments(normalized);
        const fromServer: Record<string, Reaction[]> = {};
        normalized.forEach((c: ReturnType<typeof normalizeQuotationComment>) => {
          const rx = reactionsFromQuotationRow(c);
          if (rx.length) fromServer[c.id] = rx;
        });
        setReactionsMap(fromServer);
      } else if (isVendor) {
        const res = await api.get(`/api/vendor-comments/${entityId}`);
        const roots = res.data?.comments ?? [];
        setRawComments(roots);
        setReactionsMap(reactionsMapFromCommentTree(roots));
      } else if (isContract) {
        const res = await api.get(`/api/contract-comments/${entityId}`);
        const roots = res.data?.comments ?? [];
        setRawComments(roots);
        setReactionsMap(reactionsMapFromCommentTree(roots));
      } else {
        const res = await api.get(`/api/comments/${entityId}`);
        const roots = res.data?.comments ?? [];
        setRawComments(roots);
        setReactionsMap(reactionsMapFromCommentTree(roots));
      }
    } catch (err) {
      console.error("Failed to fetch comments", err);
      setRawComments([]);
      setReactionsMap({});
    } finally {
      setLoading(false);
    }
  }, [entityId, isQuotation, isSalesOrder, isPurchaseOrder, isVendor, isContract]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get("/api/dashboard-data");
        if (!cancelled && res.data?.user) {
          setUserId(res.data.user.id ?? null);
          setUserName(res.data.user.fullName || "You");
          setUserAvatarUrl(res.data.user.profileImage ?? null);
          setUserAvatarPresetId(res.data.user.avatarPresetId ?? null);
        }
      } catch {
        /* non-fatal: posting will simply be disabled */
      }
    })();
    (async () => {
      try {
        const empRes = await api.get("/api/users/employees").catch(() => null);
        const usersList: any[] = Array.isArray(empRes?.data)
          ? empRes.data
          : Array.isArray(empRes?.data?.employees)
            ? empRes.data.employees
            : Array.isArray(empRes?.data?.users)
              ? empRes.data.users
              : [];

        if (!cancelled && usersList.length > 0) {
          const map: Record<string, { id: number; name: string; avatarUrl?: string | null; avatarPresetId?: string | null }> = {};
          usersList.forEach((u: any) => {
            const raw = (u.fullName || u.name || "").trim();
            const clean = raw.replace(/^(director|admin|machinist|manager|user|staff|operator):\s*/i, "").trim();
            if (clean) {
              const info = {
                id: u.id,
                name: clean,
                avatarUrl: u.profileImage || u.avatarUrl || null,
                avatarPresetId: u.avatarPresetId || null,
              };
              map[clean.toLowerCase()] = info;
              map[raw.toLowerCase()] = info;
            }
          });
          setEmployeeMap(map);

          setMentions(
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
      } catch (err) {
        console.error("Failed to fetch mentions users:", err);
      }
    })();
    fetchComments();
    return () => {
      cancelled = true;
    };
  }, [fetchComments]);

  const mapNode = useCallback(
    (c: any): CommentNode => {
      const rawAuthorLabel = c.user?.fullName || c.authorName || c.userName || c.created_by || "User";
      const cleanAuthorLabel = rawAuthorLabel.replace(/^(director|admin|machinist|manager|user|staff|operator):\s*/i, "").trim();

      const isMine =
        isLegacyNotes
          ? userName !== "You" && (cleanAuthorLabel.toLowerCase() === userName.toLowerCase() || rawAuthorLabel.toLowerCase() === userName.toLowerCase())
          : ((c.user?.id ?? c.userId ?? c.authorId) === userId && userId != null) || (userName !== "You" && cleanAuthorLabel.toLowerCase() === userName.toLowerCase());

      const name = isMine
        ? richSidebar && userName !== "You"
          ? userName
          : "You"
        : cleanAuthorLabel;
      const realName = isMine ? (userName !== "You" ? userName : cleanAuthorLabel) : cleanAuthorLabel;

      const matchedEmployee = !isMine
        ? (employeeMap[cleanAuthorLabel.toLowerCase()] || employeeMap[rawAuthorLabel.toLowerCase()] || null)
        : null;

      const authorId = isMine
        ? userId
        : c.authorId ?? c.user?.id ?? c.userId ?? matchedEmployee?.id ?? null;

      const authorAvatarUrl =
        isMine
          ? userAvatarUrl
          : c.authorAvatarUrl ??
          c.avatarUrl ??
          c.createdByUserAvatarUrl ??
          c.user?.profileImage ??
          c.user?.avatarUrl ??
          matchedEmployee?.avatarUrl ??
          null;

      const authorAvatarPresetId =
        isMine
          ? userAvatarPresetId
          : c.authorAvatarPresetId ??
          c.user?.avatarPresetId ??
          c.avatarPresetId ??
          matchedEmployee?.avatarPresetId ??
          null;

      const createdAt = c.createdAt ?? c.created_at ?? "";
      const parsed = parseThreadMarkers(String(c.commentText || c.content || c.comment || c.message || ""));
      return {
        id: c.id,
        authorId,
        authorRealName: realName,
        authorName: name,
        authorInitials: initialsOf(realName),
        authorAvatarUrl,
        authorAvatarPresetId,
        content: parsed.content,
        createdAt,
        createdAtLabel: richSidebar ? formatDateTime(createdAt) : formatLabel(createdAt),
        isMine,
        reactions: reactionsMap[c.id] ?? reactionsFromQuotationRow(c),
        replies: Array.isArray(c.replies) ? c.replies.map(mapNode) : [],
        parentId: parsed.parentId,
        attachmentPath: c.attachmentPath ?? c.attachment_path ?? null,
        attachmentName: c.attachmentName ?? null,
      };
    },
    [isLegacyNotes, reactionsMap, userId, userName, userAvatarUrl, userAvatarPresetId, employeeMap, richSidebar]
  );

    // draft-mode (change1): Create page ke local comments ko normal comment rows jaisa banao
  const draftTimesRef = useRef<Record<number, number>>({});
  const draftRaw = useMemo(() => {
    const list = draftComments ?? EMPTY_DRAFTS;
    if (list.length === 0) draftTimesRef.current = {};
    return list.map((t, i) => {
      if (draftTimesRef.current[i] === undefined) draftTimesRef.current[i] = Date.now();
      const emoji = draftReactions ? draftReactions[i] : undefined;
      return {
        id: `draft-${i}`,
        comment: t,
        created_by: userName,
        created_at: new Date(draftTimesRef.current[i]).toISOString(),
        ...(draftFiles && draftFiles[i]
          ? { attachment_path: `draft-file:${draftFiles[i].name}`, attachmentName: draftFiles[i].name }
          : {}),
        ...(emoji ? { reactions: [{ emoji, count: 1 }], myReactions: [emoji] } : {}),
      };
    });
  }, [draftComments, draftReactions, draftFiles, userName]);
  const effectiveRaw: any[] = isDraft ? draftRaw : rawComments;

  
const tree = useMemo(() => {
    const nodes = effectiveRaw.map(mapNode);
    let tops: CommentNode[] = nodes;
    if (richSidebar) {
      // change3: replies ko parent ke neeche thread karo
      const byId = new Map<string, CommentNode>();
      nodes.forEach((n) => byId.set(String(n.id), n));
      tops = [];
      nodes.forEach((n) => {
        const p = n.parentId != null ? byId.get(String(n.parentId)) : undefined;
        if (p && p !== n) p.replies.push(n);
        else tops.push(n);
      });
      nodes.forEach((n) =>
        n.replies.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      );
    }
    return [...tops].sort((a, b) =>
      sort === "newest"
        ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        : new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }, [effectiveRaw, mapNode, sort, richSidebar]);

  // change4: "Replying to <naam>" ke liye jis comment par reply ho raha hai uska author
  const replyTargetName = useMemo(() => {
    if (replyingTo == null) return "";
    const find = (list: CommentNode[]): CommentNode | undefined => {
      for (const n of list) {
        if (String(n.id) === String(replyingTo)) return n;
        const r = find(n.replies);
        if (r) return r;
      }
      return undefined;
    };
    const n = find(tree);
    return n ? n.authorRealName || n.authorName : "";
  }, [replyingTo, tree]);

  useEffect(() => {
    onCountChange?.(countAll(effectiveRaw.map(mapNode)));
  }, [effectiveRaw, mapNode, onCountChange]);

  const draftFileStoreRef = useRef<Record<string, File>>({}); // change3
  const uploadFile = useCallback(async (file: File): Promise<CommentAttachment | null> => {
    if (isDraft) {
      if (richSidebar && onDraftFilesChange) {
        // change3: quotation abhi save nahi hui - file local rakho, save ke baad upload hogi
        const key = `draft-file:${Date.now()}-${file.name}`;
        draftFileStoreRef.current[key] = file;
        return { path: key, name: file.name };
      }
      toast.error("Save the order first to attach files");
      return null;
    }
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (isQuotation) fd.append("quotation_id", String(entityId));
      if (isSalesOrder) fd.append("sales_order_id", String(entityId));
      if (isPurchaseOrder) fd.append("purchase_order_id", String(entityId));
      const uploadUrl = isQuotation
        ? "/api/quotation-comments/upload"
        : isSalesOrder
          ? "/api/sales-order-comments/upload"
          : isPurchaseOrder
            ? "/api/purchase-comment/upload"
            : isVendor
              ? "/api/vendor-comments/upload"
              : isContract
                ? "/api/contract-comments/upload"
                : "/api/comments/upload";
      const res = await api.post(uploadUrl, fd);
      if (res.data?.ok && res.data.filePath) {
        return { path: res.data.filePath, name: res.data.fileName || file.name };
      }
    } catch (err) {
      console.error("Failed to upload attachment", err);
    }
    return null;
  }, [entityId, isQuotation, isSalesOrder, isPurchaseOrder, isVendor, isContract]);

  const postComment = async (
    commentText: string,
    parentCommentId?: string | number,
    attachment?: CommentAttachment | null
  ) => {
    if (!commentText.trim() && !attachment) return;
    // change3: sirf file ho to filename ko comment text bana do
    if (richSidebar && !commentText.trim() && attachment) commentText = attachment.name;
    const mentionIds = richSidebar ? mentionIdsFromHtml(commentText, mentions) : [];
    if (isDraft) {
      let draftText = commentText.trim();
      if (!draftText) return;
      const draftErr = internalNoteWordLimitError(draftText);
      if (draftErr) {
        toast.error(draftErr);
        return;
      }
      if (richSidebar) {
        // change3: mention ids + reply marker draft text ke saath, QuotationForm save par use karta hai
        if (mentionIds.length) draftText = `<span data-mention-ids="${mentionIds.join(",")}"></span>` + draftText;
        if (parentCommentId != null) draftText = `<span data-reply-to="${parentCommentId}"></span>` + draftText;
        const draftFile = attachment ? draftFileStoreRef.current[attachment.path] : undefined;
        if (draftFile) {
          const fileIdx = (draftComments ?? EMPTY_DRAFTS).length;
          onDraftFilesChange?.({ ...(draftFiles ?? {}), [fileIdx]: draftFile });
        }
      }
      onDraftCommentsChange?.([...(draftComments ?? EMPTY_DRAFTS), draftText]);
      return;
    }
    if (!isLegacyNotes && userId == null) return;
    const wordLimitErr = internalNoteWordLimitError(commentText);
    if (wordLimitErr) {
      toast.error(wordLimitErr);
      return;
    }
    try {
      if (isQuotation) {
        await api.post("/api/quotation-comments/add", {
          quotation_id: Number(entityId),
          comment:
            richSidebar && parentCommentId != null
              ? `<span data-reply-to="${parentCommentId}"></span>${commentText}`
              : commentText,
          ...(mentionIds.length ? { mentioned_user_ids: mentionIds } : {}),
          ...(attachment ? { attachment_path: attachment.path } : {}),
        });
      } else if (isSalesOrder) {
        // change6: reply marker + mention ids Sales Order ke liye bhi
        await api.post("/api/sales-order-comments/add", {
          sales_order_id: Number(entityId),
          comment:
            richSidebar && parentCommentId != null
              ? `<span data-reply-to="${parentCommentId}"></span>${commentText}`
              : commentText,
          ...(mentionIds.length ? { mentioned_user_ids: mentionIds } : {}),
          ...(attachment ? { attachment_path: attachment.path } : {}),
        });
      } else if (isPurchaseOrder) {
        await api.post("/api/purchase-comment/add", {
          purchase_order_id: Number(entityId),
          comment:
            richSidebar && parentCommentId != null
              ? `<span data-reply-to="${parentCommentId}"></span>${commentText}`
              : commentText,
          ...(mentionIds.length ? { mentioned_user_ids: mentionIds } : {}),
          ...(attachment ? { attachment_path: attachment.path } : {}),
        });
      } else if (isVendor) {
        await api.post("/api/vendor-comments", {
          vendorId: entityId,
          userId,
          commentText,
          ...(parentCommentId ? { parentCommentId } : {}),
          ...(attachment ? { attachmentPath: attachment.path, attachmentName: attachment.name } : {}),
        });
      } else if (isContract) {
        await api.post("/api/contract-comments", {
          contractId: entityId,
          userId,
          commentText,
          ...(parentCommentId ? { parentCommentId } : {}),
          ...(attachment ? { attachmentPath: attachment.path, attachmentName: attachment.name } : {}),
        });
      } else {
        await api.post("/api/comments", {
          [`${entityKind}Id`]: entityId,
          userId,
          commentText,
          ...(parentCommentId ? { parentCommentId } : {}),
          ...(attachment ? { attachmentPath: attachment.path, attachmentName: attachment.name } : {}),
        });
      }
      await fetchComments();
    } catch (err: any) {
      console.error("Failed to post comment", err);
      const msg = err?.response?.data?.message || err?.response?.data?.error;
      if (msg) toast.error(String(msg));
    }
  };

  useImperativeHandle(ref, () => ({
    flush: async () => {
      if (text.trim()) {
        await postComment(text);
        setText("");
      }
    }
  }));

  const handlePost = async (attachment?: CommentAttachment | null) => {
    const t = text;
    setText("");
    await postComment(t, undefined, attachment);
  };

  const handleReply = async (attachment?: CommentAttachment | null) => {
    if (replyingTo == null) return;
    const t = replyText;
    setReplyText("");
    const parent = replyingTo;
    setReplyingTo(null);
    await postComment(t, parent, attachment);
  };

  // change5: comment delete (quotation). Backend route pehle se hai: DELETE /api/quotation-comments/:id
  const handleDeleteComment = async (commentId: string | number) => {
    if (replyingTo != null && String(replyingTo) === String(commentId)) {
      setReplyingTo(null);
      setReplyText("");
    }
    if (isDraft) {
      // draft: abhi DB ma nahi hai - local list se hatao aur index/reply markers dobara set karo
      const dm = /^draft-(\d+)$/.exec(String(commentId));
      if (!dm) return;
      const di = Number(dm[1]);
      const list = draftComments ?? EMPTY_DRAFTS;
      const nextList = list
        .filter((_, i) => i !== di)
        .map((t) =>
          t.replace(/<span data-reply-to="draft-(\d+)"><\/span>/, (whole, n) => {
            const k = Number(n);
            if (k === di) return ""; // parent delete hua - reply ab normal comment
            return k > di ? `<span data-reply-to="draft-${k - 1}"></span>` : whole;
          })
        );
      const shiftMap = <T,>(src: Record<number, T> | undefined): Record<number, T> => {
        const out: Record<number, T> = {};
        Object.keys(src ?? {}).forEach((key) => {
          const k = Number(key);
          if (k < di) out[k] = (src as Record<number, T>)[k];
          else if (k > di) out[k - 1] = (src as Record<number, T>)[k];
        });
        return out;
      };
      const times: Record<number, number> = {};
      Object.keys(draftTimesRef.current).forEach((key) => {
        const k = Number(key);
        if (k < di) times[k] = draftTimesRef.current[k];
        else if (k > di) times[k - 1] = draftTimesRef.current[k];
      });
      draftTimesRef.current = times;
      onDraftReactionsChange?.(shiftMap(draftReactions));
      onDraftFilesChange?.(shiftMap(draftFiles));
      onDraftCommentsChange?.(nextList);
      toast.success("Comment deleted");
      return;
    }
    try {
      const deleteUrl = isSalesOrder
        ? `/api/sales-order-comments/${commentId}`
        : isPurchaseOrder
          ? `/api/purchase-comment/${commentId}`
          : isContract
            ? `/api/contract-comments/${commentId}`
            : `/api/quotation-comments/${commentId}`;
      await api.delete(deleteUrl);
      setReactionsMap((prev) => {
        const next = { ...prev };
        delete next[String(commentId)];
        return next;
      });
      await fetchComments();
      toast.success("Comment deleted");
    } catch (err: any) {
      console.error("Failed to delete comment", err);
      const msg = err?.response?.data?.message || err?.response?.data?.error;
      toast.error(msg ? String(msg) : "Could not delete the comment");
    }
  };

  const handleReact = async (commentId: string | number, emoji: string) => {
    if (isDraft) {
      // draft-mode (change1): local toggle (ek comment par ek hi thumb)
      const dm = /^draft-(\d+)$/.exec(String(commentId));
      if (!dm) return;
      const di = Number(dm[1]);
      const nextDraft: Record<number, string> = { ...(draftReactions ?? {}) };
      if (nextDraft[di] === emoji) delete nextDraft[di];
      else nextDraft[di] = emoji;
      onDraftReactionsChange?.(nextDraft);
      return;
    }
    // Optimistic, local-only toggle
    setReactionsMap((prev) => {
      let cur = prev[commentId] ? prev[commentId].map((r) => ({ ...r })) : [];
      const removeMine = (e: string) => {
        const i = cur.findIndex((r) => r.emoji === e);
        if (i >= 0 && cur[i].reactedByMe) {
          const count = cur[i].count - 1;
          if (count <= 0) cur.splice(i, 1);
          else cur[i] = { ...cur[i], count, reactedByMe: false };
        }
      };

      const idx = cur.findIndex((r) => r.emoji === emoji);
      const alreadyMine = idx >= 0 && cur[idx].reactedByMe;

      if (alreadyMine) {
        removeMine(emoji);
      } else {
        const opposite = emoji === "👍" ? "👎" : emoji === "👎" ? "👍" : null;
        if (opposite) removeMine(opposite);
        const i = cur.findIndex((r) => r.emoji === emoji);
        if (i >= 0) cur[i] = { ...cur[i], count: cur[i].count + 1, reactedByMe: true };
        else cur.push({ emoji, count: 1, reactedByMe: true });
      }
      cur = cur.filter((r) => r.count > 0);
      return { ...prev, [commentId]: cur };
    });

    try {
      const res = await api.post("/api/internal-note-reactions/add", {
        note_id: commentId,
        note_type: reactionNoteType,
        emoji: emoji,
      });

      if (res.data?.ok) {
        setReactionsMap((prev) => {
          const fromServer = (res.data.reactions || []).map((r: any) => ({
            emoji: r.emoji,
            count: Number(r.count) || 0,
            reactedByMe: (res.data.myReactions || []).includes(r.emoji),
          }));
          return { ...prev, [commentId]: fromServer };
        });
      } else {
        toast.error("Could not save reaction");
        await fetchComments();
      }
    } catch (err: any) {
      console.error("Failed to add reaction", err);
      const msg = err?.response?.data?.message;
      toast.error(msg ? String(msg) : "Could not save reaction");
      await fetchComments();
    }
  };

  return (
    <div
      className={isSidebar ? "flex flex-col min-h-0 w-full" : undefined}
      style={
        isSidebar
          ? undefined
          : {
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            background: "white",
            minHeight: 0,
          }
      }
    >
      {!isSidebar && (
        <div style={{ padding: "16px 20px", borderBottom: "0.5px solid #F3F4F6" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ fontSize: 14, fontWeight: 600, margin: 0, color: "#111827" }}>Activity</h3>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as "newest" | "oldest")}
              style={{
                fontSize: 12,
                color: "#6B7280",
                border: "1px solid #E5E7EB",
                borderRadius: 6,
                padding: "3px 8px",
                outline: "none",
                cursor: "pointer",
              }}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close activity"
                title="Close activity"
                style={{ display: "inline-flex", background: "none", border: "none", padding: 2, cursor: "pointer", color: "#777777" }}
              >
                <X size={14} />
              </button>
            )}
            </div>
          </div>
        </div>
      )}

      <div
        className={isSidebar ? "mb-3" : undefined}
        style={isSidebar ? undefined : { flex: 1, overflowY: "auto", padding: "16px 20px", minHeight: 0 }}
      >
        {loading ? (
          loadingState ?? <p
            className={isSidebar ? "text-center text-[12px] text-[#9ca3af] py-4 m-0" : undefined}
            style={isSidebar ? undefined : { color: "#9CA3AF", fontSize: 13, textAlign: "center", marginTop: 40 }}
          >
            Loading…
          </p>
        ) : tree.length === 0 ? (
          emptyState ?? <p
            className={isSidebar ? "text-center text-[12px] text-[#9ca3af] py-2 m-0" : undefined}
            style={isSidebar ? undefined : { color: "#9CA3AF", fontSize: 13, textAlign: "center", marginTop: 40 }}
          >
            No comments yet
          </p>
        ) : isSidebar && !richSidebar ? (
          <div className="max-h-48 overflow-y-auto space-y-2.5">
            {tree.map((note) => {
              const authorId = note.authorId;
              const hoverName = note.authorRealName || (note.authorName === "You" ? (userName !== "You" ? userName : "") : note.authorName);
              const hoverEmployee = {
                id: authorId,
                name: hoverName || note.authorName,
                avatarUrl: note.authorAvatarUrl,
                avatarPresetId: note.authorAvatarPresetId,
              };

              return (
                <div key={note.id} className="flex gap-2 items-start">
                  <EmployeeHoverCard
                    employee={hoverEmployee}
                    className="inline-block shrink-0"
                  >
                    <EmployeeAvatar
                      name={hoverName || note.authorName}
                      avatarUrl={note.authorAvatarUrl}
                      avatarPresetId={note.authorAvatarPresetId}
                      size="xs"
                      className="border border-gray-100 cursor-pointer hover:scale-105 transition-transform"
                    />
                  </EmployeeHoverCard>
                  <div className="flex-1 min-w-0 rounded-lg bg-[#f8f7f6] px-2.5 py-2">
                    <div className="text-[10.5px] text-[#6b6b70] mb-0.5">
                      <EmployeeHoverCard
                        employee={hoverEmployee}
                        className="inline-block"
                      >
                        <span className="font-semibold text-gray-800 hover:text-[#A00000] cursor-pointer">
                          {note.authorName}
                        </span>
                      </EmployeeHoverCard>{" "}
                      · {note.createdAtLabel}
                    </div>
                    {note.content &&
                      (() => {
                        const displayContent = prepareCommentForDisplay(note.content);
                        return looksLikeHtml(displayContent) ? (
                          <div
                            className="text-[12px] text-[#374151] leading-snug break-words"
                            dangerouslySetInnerHTML={{ __html: sanitizeCommentHtml(displayContent) }}
                          />
                        ) : (
                          <div className="text-[12px] text-[#374151] leading-snug break-words whitespace-pre-wrap">
                            {displayContent}
                          </div>
                        );
                      })()}
                    {(() => {
                      const up = note.reactions.find((r) => r.emoji === THUMB_UP);
                      const down = note.reactions.find((r) => r.emoji === THUMB_DOWN);
                      return (
                        <div className="mt-1.5 flex items-center gap-3">
                          <button
                            type="button"
                            title="Like"
                            disabled={readOnly}
                            onClick={() => void handleReact(note.id, THUMB_UP)}
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:cursor-default disabled:opacity-50 ${
                              up?.reactedByMe ? "text-[#A00000]" : "text-gray-400 hover:text-gray-600"
                            }`}
                          >
                            <ThumbsUp size={13} fill={up?.reactedByMe ? "currentColor" : "none"} /> {up?.count ?? 0}
                          </button>
                          <button
                            type="button"
                            title="Dislike"
                            disabled={readOnly}
                            onClick={() => void handleReact(note.id, THUMB_DOWN)}
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:cursor-default disabled:opacity-50 ${
                              down?.reactedByMe ? "text-[#A00000]" : "text-gray-400 hover:text-gray-600"
                            }`}
                          >
                            <ThumbsDown size={13} fill={down?.reactedByMe ? "currentColor" : "none"} /> {down?.count ?? 0}
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className={richSidebar ? "max-h-96 overflow-y-auto pr-1" : undefined}>
            <CommentThread
              comments={tree}
              onReact={handleReact}
              onReply={(cid) => {
                setReplyingTo(cid);
                setReplyFocusTick((t) => t + 1);
              }}
              mentionNames={mentions.map((m) => m.name)}
              enableReplies={richSidebar || !isQuotation}
              enableReactions
              onDelete={
                !readOnly &&
                (isContract || (richSidebar && (isDraft || isQuotation || isSalesOrder || isPurchaseOrder)))
                  ? handleDeleteComment
                  : undefined
              }
            />
          </div>
        )}
      </div>

      {/* Single compose box — hidden if readOnly */}
      {!readOnly && (() => {
        const isReplying = (richSidebar || (!isQuotation && !isSidebar)) && replyingTo != null;
        const activeDraft = isReplying ? replyText : text;
        const wordCount = countInternalNoteWords(activeDraft);
        return (
          <div>
            {isReplying ? (
              <CommentInput
                value={replyText}
                onChange={(v) => setReplyText(restrictInternalNoteInput(replyText, v))}
                onPost={handleReply}
                replyingTo
                onCancelReply={() => {
                  setReplyingTo(null);
                  setReplyText("");
                }}
                placeholder="Write a reply..."
                onUploadFile={uploadFile}
                mentions={mentions}
                variant={isSidebar ? "sidebar" : "default"}
                replyToName={richSidebar ? replyTargetName : undefined}
                submitLabel={richSidebar ? "Send Reply" : undefined}
                focusSignal={richSidebar ? replyFocusTick : undefined}
              />
            ) : (
              <CommentInput
                value={text}
                onChange={(v) => setText(restrictInternalNoteInput(text, v))}
                onPost={handlePost}
                placeholder={`Comment as ${userName}...`}
                onUploadFile={uploadFile}
                mentions={mentions}
                submitLabel={richSidebar ? "Send Comment" : undefined}
                variant={isSidebar ? "sidebar" : "default"}
              />
            )}
            <div className="flex items-center justify-end gap-2 px-4 pb-2 text-[11px]">
              <span className="text-gray-400 tabular-nums" aria-live="polite">
                {wordCount}/{INTERNAL_NOTE_MAX_WORDS}
              </span>
            </div>
          </div>
        );
      })()}
    </div>
  );
});
