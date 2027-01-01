import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useChatOptional } from "../../contexts/ChatContext";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import {
  Send,
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  ChevronRight,
  Users,
  Briefcase,
  ShoppingCart,
  Building2,
  FileText,
  PanelLeft,
  MoreVertical,
  Trash2,
  Headphones,
  ThumbsUp,
  ThumbsDown,
  Paperclip,
} from "lucide-react";
import {
  aiService,
  isValidAiSessionId,
  type AiStatus,
  type AiHistoryMessage,
  type AiChatSessionSummary,
} from "../../api/aiService";
import { supportApiService } from "../../api/supportApiService";
import { toThreadMessage, useSupportSync } from "./useSupportSync";
import { SupportChatList, saveSupportChat, type SupportChat } from "./supportChats";
import { EmojiPicker, FileThumb, SupportTyping, withDayDividers } from "./supportChatUi";
import { AskAiButton, ModeSwitch, SupportSuggestions } from "./supportSwitch";
import { AiWelcome, SelectionMenu, TypedReply } from "./aiShowcase";
import { ChatSkeleton, ListSkeleton, ProgressBar, type Opening } from "./openSkeleton";
import { api } from "../../lib/api";
import systemIcon from "../../assets/system-icon.png";
import dogAvatar from "../../assets/avatars/avatar-2.png";
import iconSearch from "../../assets/ai-chat/search.svg";
import iconEdit from "../../assets/ai-chat/edit-line.svg";
import iconRename from "../../assets/ai-chat/rename.svg";

const SESSION_KEY = "ai_active_session_id_v2";
const OPEN_WIDGET_KEY = "ai_open_widget_v1";
const LAUNCHER_SIZE = 56;
const RECENT_LIMIT = 10;
/** Minimum time the typing indicator stays visible (fast-path replies still feel conversational). */
const TYPING_INDICATOR_MIN_MS = 650;
/** Short shimmer on New Chat, so the click is answered at once without a flicker. */
const NEW_CHAT_SHIMMER_MS = 400;

function waitForMinTypingDuration(startedAt: number): Promise<void> {
  const remaining = TYPING_INDICATOR_MIN_MS - (Date.now() - startedAt);
  if (remaining <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, remaining));
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 px-0.5 py-1" aria-label="Assistant is typing">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-2 h-2 rounded-full bg-gray-400 animate-bounce"
          style={{ animationDelay: `${i * 150}ms`, animationDuration: "0.6s" }}
        />
      ))}
    </div>
  );
}

interface StructuredCardItem {
  name: string;
  category: string;
  progress: number;
  status: "success" | "warning" | "error";
  rawStatus: string;
}

interface StructuredCardData {
  introText?: string;
  title: string;
  subtitle: string;
  targetPath: string;
  items: StructuredCardItem[];
}

interface ChatMessage {
  id?: string | number;
  historyId?: number;
  role: "user" | "assistant" | "support" | "system";
  senderName?: string;
  content: string;
  timestamp: string;
  /** ISO timestamp used for date header (not just clock time). */
  createdAt?: string;
  structuredCard?: StructuredCardData;
  showSupportConnectAction?: boolean;
  /** New AI reply that should be typed out. */
  animate?: boolean;
  quickReplies?: { label: string; value: string }[];
  feedback?: "thumbs_up" | "thumbs_down" | null;
  confidenceScore?: number | null;
  /** Attachment URL (full URL for support messages, relative path for others). */
  fileUrl?: string | null;
  /** Original filename for the attachment. */
  fileName?: string | null;
}

/** Returns true for common image MIME types or image file extensions. */
function isImageAttachment(fileName: string | null | undefined): boolean {
  if (!fileName) return false;
  return /\.(jpg|jpeg|png|gif|webp|svg|bmp|tiff?)$/i.test(fileName);
}

async function uploadChatAttachment(file: File): Promise<string | null> {
  const form = new FormData();
  form.append("file", file);
  try {
    const res = await api.post("/api/uploads", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    const filePath = res.data?.filePath as string | undefined;
    if (!filePath) return null;
    if (filePath.startsWith("http")) return filePath;
    return filePath.startsWith("/") ? filePath : `/${filePath}`;
  } catch {
    return null;
  }
}

/** Returns true for PDF files. */
export function isPdfAttachment(fileName: string | null | undefined): boolean {
  if (!fileName) return false;
  return /\.pdf$/i.test(fileName);
}

function formatCurrentTime(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatRelativeTime(iso: string | Date | undefined): string {
  if (!iso) return "";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "";
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfMsg = new Date(d);
  startOfMsg.setHours(0, 0, 0, 0);
  const dayDiff = Math.round(
    (startOfToday.getTime() - startOfMsg.getTime()) / (24 * 60 * 60 * 1000)
  );
  if (dayDiff === 0) {
    const mins = Math.floor((Date.now() - d.getTime()) / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    return `${Math.floor(mins / 60)}h ago`;
  }
  if (dayDiff === 1) return "Yesterday";
  if (dayDiff < 7) return `${dayDiff}d ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function startOfDay(d: Date): number {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
}

/** Date pill based on conversation messages — not always "Today". */
function formatConversationDateHeader(messages: ChatMessage[]): string {
  const withDate = [...messages].reverse().find((m) => m.createdAt);
  const d = withDate?.createdAt ? new Date(withDate.createdAt) : new Date();
  if (Number.isNaN(d.getTime())) return "";

  const dayNum = d.getDate();
  const monthName = d.toLocaleDateString("en-GB", { month: "long" });
  const year = d.getFullYear();
  const label = `${dayNum} ${monthName} ${year}`;

  const today = startOfDay(new Date());
  const msgDay = startOfDay(d);
  const dayDiff = Math.round((today - msgDay) / (24 * 60 * 60 * 1000));

  if (dayDiff === 0) return `Today, ${label}`;
  if (dayDiff === 1) return `Yesterday, ${label}`;
  return label;
}

function renderContent(text: string | null | undefined): string {
  const escaped = String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return escaped
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" class="text-[#8B0000] underline font-semibold" target="_blank" rel="noreferrer">$1</a>')
    .replace(/\n/g, "<br/>");
}

function clampTop(top: number): number {
  const max = window.innerHeight - LAUNCHER_SIZE - 12;
  return Math.max(12, Math.min(top, max));
}

// Convert ERP list responses into the Figma Card Component — not conversational CRUD/forms.
function parseStructuredListResponse(text: string): StructuredCardData | null {
  if (!text) return null;
  const rawLines = text.split("\n").map((l) => l.trim()).filter(Boolean);

  // Customer/vendor CRUD wizards, confirmations, and field prompts — plain chat only
  if (
    /help you create a new customer/i.test(text) ||
    /customer information is complete/i.test(text) ||
    /would you like me to create this customer/i.test(text) ||
    /reply \*\*yes\*\* to (?:create|save|confirm)/i.test(text) ||
    /\bso far:\s*$/im.test(text) ||
    /what is the \*\*(?:customer name|phone number|email|shipping|billing)/i.test(text) ||
    /discard this draft/i.test(text) ||
    /I can update \*\*/i.test(text) ||
    /I'll update:\s*$/im.test(text) ||
    /what would you like to change/i.test(text) ||
    /what should the new .+ be\?/i.test(text)
  ) {
    return null;
  }

  // Clarifying / discuss prompts must never become a fake list card
  if (
    /sure\s*[—–-]|happy to help|what would you like to know/i.test(text) &&
    !/\b(here are your customers|here are your vendors|customers matching|vendors matching)\b/i.test(text) &&
    !/\bALL\s+(CUSTOMERS|VENDORS|ITEMS)\b/i.test(text) &&
    !/\b(CUSTOMERS|VENDORS|JOBS)\s+MATCHING\b/i.test(text)
  ) {
    return null;
  }

  const isListBulletLine = (line: string) =>
    /^[-•]\s+/.test(line) ||
    /^\*\s+/.test(line) ||
    /^\d+\.\s+/.test(line) ||
    /^(Job|SO|PO|Order|Item|Customer|Vendor|Employee|RFQ)\s*#/i.test(line);

  // Find lines with real list bullets or record identifiers (not markdown **bold**)
  const bulletLines = rawLines.filter(
    (l) =>
      !/^\(say\s+"show more"/i.test(l) &&
      !/^\(end of list/i.test(l) &&
      !/^\*\*[^*]+\*\*/.test(l) &&
      isListBulletLine(l)
  );

  if (bulletLines.length === 0) return null;

  // Prefer real ERP rows (codes / pipes) over suggestion bullets
  const dataBullets = bulletLines.filter((l) =>
    /\b(CUST[-#]|QB-|\|)\b/i.test(l) || /—|–/.test(l)
  );
  const linesForCards = dataBullets.length > 0 ? dataBullets : bulletLines;
  if (dataBullets.length === 0 && /sure\s*[—–-]|happy to help|what would you like/i.test(text)) {
    return null;
  }

  const firstBulletIdx = rawLines.findIndex((l) => !/^\*\*[^*]+\*\*/.test(l) && isListBulletLine(l));
  const introText = firstBulletIdx > 0 ? rawLines.slice(0, firstBulletIdx).join(" ") : "";
  const fullText = (introText || text).toLowerCase();

  // Parse authoritative total from natural headers or legacy ALL CUSTOMERS (50) format
  const totalMatch =
    text.match(/\bshowing\s+\d+\s*[–-]\s*\d+\s+of\s+(\d+)/i) ||
    text.match(/\b(?:ALL\s+)?(?:CUSTOMERS|VENDORS|JOBS|PURCHASE\s+ORDERS|SALES\s+ORDERS|ITEMS|MATCHING[^(]*)\s*\((\d+)\)/i);
  const totalFromHeader = totalMatch ? parseInt(totalMatch[1], 10) : null;

  // Prefer "showing X–Y of Z" when present (pagination pages)
  const rangeMatch = text.match(/\bshowing\s+(\d+)\s*[–-]\s*(\d+)\s+of\s+(\d+)/i);

  let title = "Record List";
  let targetPath = "/jobs";

  if (fullText.includes("job")) {
    title = "Job List";
    targetPath = "/jobs";
  } else if (fullText.includes("customer")) {
    title = "Customer List";
    targetPath = "/customers";
  } else if (fullText.includes("vendor") || fullText.includes("supplier")) {
    title = "Vendor List";
    targetPath = "/vendors";
  } else if (fullText.includes("sales order") || fullText.includes("so #") || fullText.includes("order")) {
    title = "Sales Order List";
    targetPath = "/sales-orders";
  } else if (fullText.includes("purchase order") || fullText.includes("po #")) {
    title = "Purchase Order List";
    targetPath = "/purchase-orders";
  } else if (fullText.includes("employee") || fullText.includes("attendance")) {
    title = "Employee Directory";
    targetPath = "/employees/attendance";
  }

  const items = linesForCards.map((line) => {
    const cleanLine = line.replace(/^[-*•\d+.\s]+/, "").trim();
    const parts = cleanLine.split(/—|–|-|\||·/).map((p) => p.trim()).filter(Boolean);

    let name = parts[0] || cleanLine;
    let category = parts.length > 2 ? parts.slice(1, -1).join(" • ") : parts[1] || "chemical industry";
    let rawStatus = parts[parts.length - 1] || "";

    if (parts.length === 1) {
      category = "chemical industry";
      rawStatus = "Active";
    }

    const lowerStatus = rawStatus.toLowerCase();
    let progress = 66;
    let status: "success" | "warning" | "error" = "warning";

    if (
      lowerStatus.includes("completed") ||
      lowerStatus.includes("passed") ||
      lowerStatus.includes("active") ||
      lowerStatus.includes("paid") ||
      lowerStatus.includes("approved") ||
      lowerStatus.includes("done")
    ) {
      progress = 86;
      status = "success";
    } else if (
      lowerStatus.includes("cancel") ||
      lowerStatus.includes("failed") ||
      lowerStatus.includes("overdue") ||
      lowerStatus.includes("unpaid") ||
      lowerStatus.includes("rejected") ||
      lowerStatus.includes("error")
    ) {
      progress = 16;
      status = "error";
    } else {
      progress = 66;
      status = "warning";
    }

    return {
      name: name.length > 40 ? name.slice(0, 40) + "…" : name,
      category: category.length > 40 ? category.slice(0, 40) + "…" : category,
      progress,
      status,
      rawStatus: rawStatus || "In Progress",
    };
  });

  const shown = items.length;
  const total =
    totalFromHeader != null && Number.isFinite(totalFromHeader)
      ? totalFromHeader
      : shown;
  const recordWord = total === 1 ? "record" : "records";
  const startOffset = rangeMatch ? parseInt(rangeMatch[1], 10) : 1;
  const endOffset = rangeMatch ? startOffset + shown - 1 : shown;
  const subtitle = rangeMatch
    ? `Showing ${startOffset}–${Math.min(endOffset, total)} of ${total} ${recordWord}`
    : `Showing ${shown} of ${total} ${recordWord}`;

  return {
    introText,
    title,
    subtitle,
    targetPath,
    items,
  };
}

export const AiAssistantWidget: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const chat = useChatOptional();

  const chatExpanded = chat?.chatExpanded;
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  /** Upload in progress (support or AI attachment) — must not show AI typing indicator. */
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [recentSessions, setRecentSessions] = useState<AiChatSessionSummary[]>([]);
  const [sessionsTotal, setSessionsTotal] = useState(0);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [menuSessionId, setMenuSessionId] = useState<string | null>(null);
  const [sidebarMenuOpen, setSidebarMenuOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    const stored = localStorage.getItem(SESSION_KEY);
    return stored && isValidAiSessionId(stored) ? stored : "";
  });
  const [sessionReady, setSessionReady] = useState(false);
  /** Which placeholder is on screen. The ref ignores results from an older click. */
  const [opening, setOpening] = useState<Opening>("");
  const openSeqRef = useRef(0);
  const beginOpening = (kind: Opening) => {
    setOpening(kind);
    return ++openSeqRef.current;
  };

  // Live Support Mode integration
  const [supportMode, setSupportMode] = useState(false);
  const [supportConversationId, setSupportConversationId] = useState<number | null>(null);
  const [supportTicketClosed, setSupportTicketClosed] = useState(false);

  /** Support question waiting to be sent to the AI once the panel has switched over. */
  const [pendingAiQuestion, setPendingAiQuestion] = useState("");

  // Attachment state for Live Support chat
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const chatFileInputRef = useRef<HTMLInputElement>(null);

  const [adminTyping, setAdminTyping] = useState(false);
  const [dragging, setDragging] = useState(false);

  // Console test: dispatchEvent(new CustomEvent("support-typing", { detail: true }))
  useEffect(() => {
    const onTyping = (e: Event) => setAdminTyping(!!(e as CustomEvent).detail);
    window.addEventListener("support-typing", onTyping);
    return () => window.removeEventListener("support-typing", onTyping);
  }, []);

  useSupportSync({
    setTyping: setAdminTyping,
    active: open && supportMode && !supportTicketClosed,
    conversationId: supportConversationId,
    email: user?.email,
    setConversationId: setSupportConversationId,
    setMessages,
    setClosed: setSupportTicketClosed,
  });

  const connectToSupport = (initialPrompt?: string) => {
    setAttachedFile(null);
    if (chatFileInputRef.current) chatFileInputRef.current.value = "";
    beginOpening("");
    setSupportMode(true);
    const infoMsg: ChatMessage = {
      role: "system",
      content: "Connected to Live Support. Queries sent here will reach our support team and their response will appear directly in this chat.",
      timestamp: formatCurrentTime(),
      createdAt: new Date().toISOString(),
    };
    setMessages([infoMsg]);
    if (initialPrompt) {
      setInput(initialPrompt);
    }
  };

  const switchToAi = () => {
    setAttachedFile(null);
    if (chatFileInputRef.current) chatFileInputRef.current.value = "";
    setSupportMode(false);
    setSupportConversationId(null);
    setSupportTicketClosed(false);
    setMessages([]);
    void startNewChat();
  };

  const chatBubbleHidden =
    location.pathname === "/chat" ||
    location.pathname === "/machinist-portal" ||
    location.pathname === "/clock-in";

  const getDefaultTop = useCallback(() => {
    return typeof window !== "undefined" ? window.innerHeight - (chatBubbleHidden ? 80 : 160) : 400;
  }, [chatBubbleHidden]);

  const [top, setTop] = useState<number>(getDefaultTop);

  useEffect(() => {
    setTop(clampTop(getDefaultTop()));
  }, [chatBubbleHidden, getDefaultTop]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dragState = useRef<{ startY: number; startTop: number; moved: boolean } | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(Math.max(el.scrollHeight, 38), 120);
    el.style.height = `${nextHeight}px`;
  }, [input]);

  useEffect(() => {
    aiService.status().then(setStatus);
  }, []);

  // Open widget when returning from /ai-chat/history
  useEffect(() => {
    if (localStorage.getItem(OPEN_WIDGET_KEY) === "1") {
      localStorage.removeItem(OPEN_WIDGET_KEY);
      setOpen(true);
    }
  }, [location.pathname]);

  useEffect(() => {
    const onResize = () => {
      setTop((t) => clampTop(t > window.innerHeight ? getDefaultTop() : t));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [getDefaultTop]);

  const refreshRecentSessions = useCallback(async () => {
    setSessionsLoading(true);
    const result = await aiService.listSessions({ limit: RECENT_LIMIT });
    setRecentSessions(result.sessions);
    setSessionsTotal(result.total);
    setSessionsLoading(false);
  }, []);

  // Open fresh New Chat session whenever AI panel opens (past chats remain available in history)
  useEffect(() => {
    if (!open || !status?.enabled) {
      setSessionReady(false);
      return;
    }

    void refreshRecentSessions();
    openSeqRef.current++;
    setOpening("");
    setActiveSessionId("");
    localStorage.removeItem(SESSION_KEY);
    setMessages([]);
    setSessionReady(true);
  }, [open, status?.enabled, refreshRecentSessions]);

  // Load active session messages from server
  useEffect(() => {
    if (!open || !status?.enabled || !isValidAiSessionId(activeSessionId)) return;
    let cancelled = false;
    aiService.history(activeSessionId).then((hist: AiHistoryMessage[]) => {
      if (cancelled) return;
      const loaded: ChatMessage[] = hist
        .filter((h) => h && (h.role === "user" || h.role === "assistant"))
        .map((h) => {
          const content = String(h.content ?? "");
          const card = h.role === "assistant" ? parseStructuredListResponse(content) : undefined;
          return {
            id: (h as any).id,
            historyId: (h as any).id,
            role: h.role,
            content,
            timestamp: h.createdAt
              ? new Date(h.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
              : formatCurrentTime(),
            createdAt: h.createdAt,
            structuredCard: card || undefined,
            feedback: (h as any).feedback || null,
            confidenceScore: (h as any).confidenceScore != null ? Number((h as any).confidenceScore) : null,
          };
        });
      setMessages(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [open, activeSessionId, status?.enabled]);

  useEffect(() => {
    // AI welcome keeps the top in view; chats stick to the latest message
    if (scrollRef.current) {
      scrollRef.current.scrollTop = messages.length || supportMode ? scrollRef.current.scrollHeight : 0;
    }
  }, [messages, sending, adminTyping, supportMode]);

  /** Filled further down, once sendMessage exists. */
  const askAiRef = useRef<(question: string) => void>(() => {});

  useEffect(() => {
    if (!pendingAiQuestion || supportMode || !sessionReady) return;
    setPendingAiQuestion("");
    askAiRef.current(pendingAiQuestion);
  }, [pendingAiQuestion, supportMode, sessionReady]);

  const firstName = (status?.userName || "").trim().split(/\s+/)[0] || "there";

  const isNativeFullScreen = typeof document !== "undefined" && !!document.fullscreenElement;

  if (isNativeFullScreen || location.pathname.startsWith("/machinist-portal") || user?.role === "machinist" || !status?.enabled || chatExpanded) {
    return null;
  }

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    dragState.current = { startY: e.clientY, startTop: top, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragState.current;
    if (!d) return;
    const delta = e.clientY - d.startY;
    if (Math.abs(delta) > 4) d.moved = true;
    setTop(clampTop(d.startTop + delta));
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = dragState.current;
    dragState.current = null;
    (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    if (d && !d.moved) {
      setOpen(true);
    }
  };

  const endSupportChat = async () => {
    if (supportConversationId) {
      const first = messages.find((m) => m.role === "user")?.content || "";
      saveSupportChat(user?.email, supportConversationId, first, true);
    }
    setSupportTicketClosed(true);
    setSupportConversationId(null);
    setAttachedFile(null);
    setInput("");
    setMessages([]);
    await supportApiService.resetConversation(user?.email);
  };

  const openSupportChat = async (chat: SupportChat) => {
    setMessages([]);
    setSupportConversationId(chat.id);
    setSupportTicketClosed(!!chat.ended);
    const seq = beginOpening("support");
    const res = await supportApiService.getMessages(chat.id, user?.email).catch(() => null);
    if (seq !== openSeqRef.current) return;
    setOpening("");
    if (res?.ok) {
      setMessages(res.messages.filter((m) => m.senderType !== "system").map(toThreadMessage));
    }
  };

  const startSupportChat = async () => {
    const seq = beginOpening("support");
    const ok = await supportApiService.resetConversation(user?.email).catch(() => false);
    if (seq !== openSeqRef.current) return;
    setOpening("");
    const note: ChatMessage = {
      role: "system",
      content: ok
        ? "New support chat started. Send your message and our team will reply here."
        : "Could not start a new support chat. Please check that the support system is running.",
      timestamp: formatCurrentTime(),
      createdAt: new Date().toISOString(),
    };
    if (!ok) {
      setMessages((prev) => [...prev, note]);
      return;
    }
    setSupportConversationId(null);
    setSupportTicketClosed(false);
    setAttachedFile(null);
    setInput("");
    setMessages([note]);
  };

  const startNewChat = async () => {
    const seq = beginOpening("welcome");
    window.setTimeout(() => {
      if (seq === openSeqRef.current) setOpening("");
    }, NEW_CHAT_SHIMMER_MS);
    setActiveSessionId("");
    setSupportMode(false);
    setSupportConversationId(null);
    setSupportTicketClosed(false);
    localStorage.removeItem(SESSION_KEY);
    setMessages([]);
    setInput("");
    setSessionReady(true);
    void refreshRecentSessions();
  };

  const loadServerSession = async (sessionId: string) => {
    if (!isValidAiSessionId(sessionId)) return;
    const seq = beginOpening("chat");
    setActiveSessionId(sessionId);
    localStorage.setItem(SESSION_KEY, sessionId);
    const result = await aiService.getSession(sessionId).catch(() => null);
    if (seq !== openSeqRef.current) return;
    setOpening("");
    if (result) {
      const loaded: ChatMessage[] = result.messages.map((h) => {
        const content = String(h.content ?? "");
        const card = h.role === "assistant" ? parseStructuredListResponse(content) : undefined;
        return {
          role: h.role,
          content,
          timestamp: h.createdAt
            ? new Date(h.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
            : formatCurrentTime(),
          createdAt: h.createdAt,
          structuredCard: card || undefined,
        };
      });
      setMessages(loaded);
    }
  };

  const openViewAll = () => {
    setOpen(false);
    navigate("/ai-chat/history");
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
    setSidebarMenuOpen(false);
  };

  const enterSelectMode = () => {
    setSelectMode(true);
    setSelectedIds(new Set());
    setSidebarMenuOpen(false);
    setMenuSessionId(null);
  };

  const toggleSelected = (sessionId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(sessionId)) next.delete(sessionId);
      else next.add(sessionId);
      return next;
    });
  };

  const clearAllHistory = async () => {
    setSidebarMenuOpen(false);
    if (!window.confirm("Clear all AI chat history? This cannot be undone.")) return;
    await aiService.clearAllSessions();
    setRecentSessions([]);
    setSessionsTotal(0);
    setMessages([]);
    setMenuSessionId(null);
    exitSelectMode();
    await startNewChat();
  };

  const deleteSelectedSessions = async () => {
    const ids = Array.from(selectedIds);
    if (!ids.length) return;
    const label = ids.length === 1 ? "this chat" : `${ids.length} chats`;
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return;
    const deletedActive = ids.includes(activeSessionId);
    await Promise.all(ids.map((id) => aiService.deleteSession(id)));
    exitSelectMode();
    await refreshRecentSessions();
    if (deletedActive) {
      await startNewChat();
    }
  };

  const renameActiveSession = async (sessionId: string) => {
    const next = renameValue.trim();
    if (!next) {
      setRenamingId(null);
      return;
    }
    const updated = await aiService.renameSession(sessionId, next);
    if (updated) {
      setRecentSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, title: updated.title } : s))
      );
    }
    setRenamingId(null);
    setMenuSessionId(null);
  };

  const deleteOneSession = async (sessionId: string) => {
    if (!window.confirm("Delete this chat? This cannot be undone.")) return;
    await aiService.deleteSession(sessionId);
    setMenuSessionId(null);
    await refreshRecentSessions();
    if (sessionId === activeSessionId) {
      await startNewChat();
    }
  };

  const filteredSessions = recentSessions.filter((s) => {
    if (!historySearch.trim()) return true;
    return (s.title || "").toLowerCase().includes(historySearch.trim().toLowerCase());
  });

  const sendMessage = async (rawText: string, forceAi = false) => {
    const text = rawText.trim();
    if ((!text && !attachedFile) || sending || uploadingAttachment) return;
    setOpening("");
    const currentTime = formatCurrentTime();
    const nowIso = new Date().toISOString();
    setInput("");

    const isHandoff = !forceAi && !supportMode && (
      /\b(human|support person|support team|support agent|live agent|customer service|help desk|representative|talk to someone|talk to a person|real person)\b/i.test(text) ||
      /\b(connect\s+(me\s+)?(to|with)\s+support)\b/i.test(text) ||
      /\b(speak\s+with\s+support)\b/i.test(text) ||
      /\b(transfer\s+to\s+support)\b/i.test(text)
    );

    if (supportMode || isHandoff) {
      if (isHandoff && !supportMode) {
        setSupportMode(true);
      }

      // Capture and clear the attached file before async work
      const fileToSend = attachedFile;
      setAttachedFile(null);
      if (chatFileInputRef.current) {
        chatFileInputRef.current.value = "";
      }

      // Build user message content — include filename hint when a file is attached
      const displayContent = fileToSend
        ? text
          ? `${text}\n📎 ${fileToSend.name}`
          : `📎 ${fileToSend.name}`
        : text;

      const userMsg: ChatMessage = {
        role: "user",
        content: displayContent,
        timestamp: currentTime,
        createdAt: nowIso,
        fileUrl: fileToSend ? URL.createObjectURL(fileToSend) : null,
        fileName: fileToSend ? fileToSend.name : null,
      };
      const updatedMessages = [...messages, userMsg];
      setMessages(updatedMessages);
      setUploadingAttachment(true);

      const userInfo = {
        name: user?.fullName || "MRP User",
        email: user?.email || "",
        role: user?.role || "",
        department: (user as any)?.department || "",
      };

      const res = await supportApiService.sendMessage(
        text || (fileToSend ? `[Attachment: ${fileToSend.name}]` : ""),
        fileToSend,
        userInfo,
        supportConversationId,
        undefined,
        {
          origin: "ai_chat",
          responseChannel: "chat",
        }
      );

      setUploadingAttachment(false);

      if (res.ok) {
        const chatId = res.data?.conversation_id || supportConversationId;
        if (chatId) saveSupportChat(user?.email, chatId, text || fileToSend?.name || "");
        if (res.data?.conversation_id) {
          setSupportConversationId(res.data.conversation_id);
        }
        const sysMsg: ChatMessage = {
          role: "system",
          content: "Your message has been sent to our Support Team. A representative has received your request and will reply in this chat thread shortly.",
          timestamp: formatCurrentTime(),
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, sysMsg]);
      } else {
        const errMsg: ChatMessage = {
          role: "system",
          content: res.message || "Failed to deliver query to support team. Please try again or submit via the Help & Support page.",
          timestamp: formatCurrentTime(),
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, errMsg]);
      }
      return;
    }

    let sessionId = activeSessionId;
    if (!isValidAiSessionId(sessionId)) {
      const created = await aiService.createSession();
      if (!created?.id) return;
      sessionId = created.id;
      setActiveSessionId(sessionId);
      localStorage.setItem(SESSION_KEY, sessionId);
      setSessionReady(true);
    }

    const fileToSend = attachedFile;
    setAttachedFile(null);
    if (chatFileInputRef.current) chatFileInputRef.current.value = "";

    let uploadedPath: string | null = null;
    if (fileToSend) {
      setUploadingAttachment(true);
      uploadedPath = await uploadChatAttachment(fileToSend);
      setUploadingAttachment(false);
      if (!uploadedPath) {
        setMessages([
          ...messages,
          {
            role: "system",
            content: "Could not upload attachment. Try a smaller file or connect to Live Support for large files.",
            timestamp: formatCurrentTime(),
            createdAt: new Date().toISOString(),
          },
        ]);
        return;
      }
    }

    const displayContent = fileToSend
      ? text
        ? `${text}\n📎 ${fileToSend.name}`
        : `📎 ${fileToSend.name}`
      : text;

    const attachmentLine =
      uploadedPath && fileToSend
        ? `\n\n[User attached file "${fileToSend.name}" at ${uploadedPath}]`
        : "";
    const textForAi =
      (text || (fileToSend ? `Please review my attached file: ${fileToSend.name}` : "")) + attachmentLine;

    const userMsg: ChatMessage = {
      role: "user",
      content: displayContent || textForAi.trim(),
      timestamp: currentTime,
      createdAt: nowIso,
      fileUrl: uploadedPath ?? (fileToSend ? URL.createObjectURL(fileToSend) : null),
      fileName: fileToSend?.name ?? null,
    };
    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setSending(true);
    const requestStartedAt = Date.now();

    const res = await aiService.chat(textForAi.trim(), sessionId);
    await waitForMinTypingDuration(requestStartedAt);
    setSending(false);

    const resolvedSessionId =
      res.sessionId && isValidAiSessionId(res.sessionId) ? res.sessionId : sessionId;
    if (resolvedSessionId !== activeSessionId) {
      setActiveSessionId(resolvedSessionId);
      localStorage.setItem(SESSION_KEY, resolvedSessionId);
    }

    if (res.ok && res.reply) {
      const replyText = String(res.reply ?? "");
      const card = parseStructuredListResponse(replyText);
      const isUnsure = /didn't quite understand|unsupported|unable to find|not sure|contact support|reach out/i.test(replyText);
      const assistantMsg: ChatMessage = {
        role: "assistant",
        historyId: res.historyId,
        feedback: res.feedback || null,
        confidenceScore: res.confidenceScore != null ? Number(res.confidenceScore) : null,
        content: replyText,
        animate: true,
        timestamp: formatCurrentTime(),
        createdAt: new Date().toISOString(),
        structuredCard: card || undefined,
        showSupportConnectAction: isUnsure,
        quickReplies: res.quickReplies?.length ? res.quickReplies : undefined,
      };
      setMessages([...updatedMessages, assistantMsg]);
      void refreshRecentSessions();
    } else {
      setMessages([
        ...updatedMessages,
        {
          role: "assistant",
          content: res.message || "Sorry, I couldn't process that right now.",
          timestamp: formatCurrentTime(),
          createdAt: new Date().toISOString(),
          showSupportConnectAction: true,
        },
      ]);
    }
  };

  askAiRef.current = (question) => void sendMessage(question, true);

  const send = () => {
    if (opening === "chat" || opening === "support") return;
    void sendMessage(input);
  };

  const handleToggleFeedback = async (
    msgIndex: number,
    feedbackType: "thumbs_up" | "thumbs_down"
  ) => {
    const targetMsg = messages[msgIndex];
    if (!targetMsg || targetMsg.role !== "assistant") return;
    const newFeedback = targetMsg.feedback === feedbackType ? null : feedbackType;

    // Optimistic UI state update
    setMessages((prev) =>
      prev.map((m, i) => (i === msgIndex ? { ...m, feedback: newFeedback } : m))
    );

    if (targetMsg.historyId) {
      try {
        await aiService.submitFeedback(targetMsg.historyId, newFeedback);
      } catch {
        // Silent fail
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  if (!status?.enabled || chatExpanded) return null;

  const panelTop = clampTop(Math.min(top, window.innerHeight - 620));
  const panelWidth = sidebarOpen ? 680 : 410;
  const composerBusy = sending || uploadingAttachment;
  const lastSupportQuestion = supportMode
    ? ([...messages].reverse().find((m) => m.role === "user")?.content || "")
        .split("\n")
        .filter((line) => !line.startsWith("\u{1F4CE}"))
        .join("\n")
        .trim()
    : "";
  const askAi = (question: string) => {
    setSupportTicketClosed(false);
    setPendingAiQuestion(question);
    switchToAi();
  };
  const canDrop = supportMode && !supportTicketClosed && !composerBusy;
  const pickFile = (f?: File | null) => {
    if (!f) return;
    if (f.size > 50 * 1024 * 1024) {
      alert("Attachment must be under 50 MB.");
      return;
    }
    setAttachedFile(f);
  };

  return (
    <>
      {/* Floating Launcher Icon */}
      {!open && (
        <div
          className="fixed right-6 z-[80] select-none touch-none flex items-center justify-center"
          style={{ top: location.pathname.startsWith("/app/chat") ? Math.min(top, window.innerHeight - 210) : top }}
        >
          {/* Subtle background glow */}
          <div className={`absolute -inset-1 rounded-full blur-sm pointer-events-none ${
            supportMode ? "bg-emerald-500/20" : "bg-[#A00000]/15"
          }`} />

          {/* Launcher Button with Gentle Float & Breathe Effect */}
          <button
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            className={`group relative flex items-center justify-center cursor-grab active:cursor-grabbing w-[58px] h-[58px] rounded-full bg-white border-2 shadow-[0_6px_20px_rgba(160,0,0,0.25)] hover:shadow-[0_8px_25px_rgba(160,0,0,0.4)] active:scale-95 transition-all duration-300 overflow-hidden p-1 animate-[gentleFloatBreathe_3.5s_ease-in-out_infinite] ${
              supportMode
                ? "border-emerald-600 shadow-[0_6px_20px_rgba(5,150,105,0.25)] hover:shadow-[0_8px_25px_rgba(5,150,105,0.35)]"
                : "border-[#A00000]"
            }`}
            title={supportMode ? "Live Support chat — drag to move" : "Ask AmpraCore AI — drag to move"}
            aria-label={supportMode ? "Live Support chat" : "AmpraCore AI Assistant"}
          >
            {/* Soft Shimmer Overlay */}
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent pointer-events-none animate-[subtleShimmer_4s_ease-in-out_infinite] z-20" />

            {/* Target / System Icon container */}
            <div
              className={`w-full h-full rounded-full flex items-center justify-center p-0.5 overflow-hidden relative z-10 ${
                supportMode ? "bg-emerald-50 text-emerald-700" : "bg-white"
              }`}
            >
              {supportMode ? (
                <Headphones className="w-7 h-7" aria-hidden />
              ) : (
                <img src={systemIcon} alt="AmpraCore AI" className="w-full h-full object-cover transform scale-125" />
              )}
            </div>
          </button>
        </div>
      )}

      {/* Main chat panel with optional history sidebar */}
      {open && (
        <div
          className={`fixed right-5 z-[95] max-w-[calc(100vw-1.5rem)] h-[610px] max-h-[calc(100vh-2rem)] rounded-[24px] shadow-2xl flex overflow-hidden sc-panel animate-in fade-in slide-in-from-bottom-4 ${
            supportMode
              ? "bg-emerald-50/95 border border-emerald-200/80"
              : "bg-[#F8F3EC] border border-gray-200"
          }`}
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes("Files")) return;
            e.preventDefault();
            if (canDrop) setDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
          }}
          onDrop={(e) => {
            if (!e.dataTransfer.types.includes("Files")) return;
            e.preventDefault();
            setDragging(false);
            if (canDrop) pickFile(e.dataTransfer.files[0]);
          }}
          onPaste={(e) => {
            const f = e.clipboardData.files[0];
            if (f && canDrop) {
              e.preventDefault();
              pickFile(f);
            }
          }}
          style={{
            top: panelTop,
            width: panelWidth,
            backgroundImage: supportMode
              ? `radial-gradient(#BBF7D0 1px, transparent 1px)`
              : `radial-gradient(#E8DFD3 1px, transparent 1px)`,
            backgroundSize: `20px 20px`,
          }}
        >
          {/* History sidebar — matches Figma AI Chat middle column */}
          {dragging && canDrop && <div className="sc-drop">Drop the file to attach it</div>}
            <aside className={`sc-side ${sidebarOpen ? "" : "sc-side-closed"} shrink-0 bg-[#FAFAFA] border-r border-[#E5E5E5] flex flex-col`}>
              <div className="px-3.5 pt-4 pb-2 space-y-2.5">
                <div className="relative">
                  <img
                    src={iconSearch}
                    alt=""
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 opacity-50 pointer-events-none"
                  />
                  <input
                    type="search"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Search Conversation..."
                    className="w-full h-9 pl-9 pr-3 rounded-full border border-[#D9D9D9] bg-white text-xs text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#8B0000]/15 focus:border-[#8B0000]/40"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => void (supportMode ? startSupportChat() : startNewChat())}
                  className={`group w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-sm font-medium text-gray-900 transition-all active:scale-[0.98] ${supportMode ? "hover:bg-emerald-100 hover:text-emerald-900" : "hover:bg-red-50 hover:text-[#8B0000]"}`}
                >
                  <span className="w-5 h-5 shrink-0 overflow-hidden flex items-center justify-center">
                    <img src={iconEdit} alt="" className="w-5 h-5 transition-transform group-hover:-rotate-12 group-hover:scale-110" />
                  </span>
                  New Chat
                </button>
              </div>

              <div className="px-3.5 pt-1 pb-1 flex items-center justify-between gap-2 relative">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                  {selectMode ? "Select chats" : "Recent"}
                </span>
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuSessionId(null);
                      setSidebarMenuOpen((v) => !v);
                    }}
                    className="w-7 h-7 rounded-md flex items-center justify-center text-gray-500 hover:bg-black/5 hover:text-gray-800 transition-colors"
                    title="More options"
                    aria-label="More options"
                    aria-expanded={sidebarMenuOpen}
                  >
                    <MoreVertical className="w-4 h-4" strokeWidth={2} />
                  </button>
                  {sidebarMenuOpen && (
                    <>
                      <button
                        type="button"
                        className="fixed inset-0 z-[119] cursor-default"
                        aria-label="Close menu"
                        onClick={() => setSidebarMenuOpen(false)}
                      />
                      <div className="absolute right-0 top-8 z-[120] w-44 bg-white rounded-xl shadow-xl border border-gray-100 py-1.5 animate-in fade-in zoom-in-95">
                        {!selectMode ? (
                          <>
                            <button
                              type="button"
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-gray-900 hover:bg-gray-50 text-left"
                              onClick={enterSelectMode}
                            >
                              Select chats
                            </button>
                            <button
                              type="button"
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#8B0000] hover:bg-red-50 text-left"
                              onClick={() => void clearAllHistory()}
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                              Clear all
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-gray-900 hover:bg-gray-50 text-left"
                            onClick={exitSelectMode}
                          >
                            Cancel selection
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {sessionsLoading && !supportMode && <ProgressBar />}

              {selectMode && (
                <div className="px-3.5 pb-2 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedIds.size === 0}
                    onClick={() => void deleteSelectedSessions()}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#8B0000] text-white text-xs font-semibold hover:bg-[#730000] disabled:opacity-40 disabled:hover:bg-[#8B0000] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                    Delete selected{selectedIds.size > 0 ? ` (${selectedIds.size})` : ""}
                  </button>
                  <button
                    type="button"
                    onClick={exitSelectMode}
                    className="px-3 py-2 rounded-lg text-xs font-medium text-gray-600 hover:bg-black/5 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {supportMode && !supportTicketClosed && (
              <div className="bg-emerald-500/10 border-b border-emerald-500/20 px-4 py-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-xs font-medium text-emerald-500">Live Support Active</span>
                </div>
                <button
                  onClick={() => void endSupportChat()}
                  className="text-xs text-gray-500 px-2 py-1 rounded-md hover:bg-red-50 hover:text-red-700 transition-colors"
                >
                  End Chat
                </button>
              </div>
            )}

              {supportMode && (
                <SupportChatList
                  email={user?.email}
                  activeId={supportConversationId}
                  refreshKey={`${supportConversationId}-${supportTicketClosed}-${messages.length}`}
                  search={historySearch}
                  onOpen={(c) => void openSupportChat(c)}
                />
              )}
              <div className={`flex-1 overflow-y-auto px-2 pb-2 space-y-1 custom-red-scrollbar ${supportMode ? "hidden" : ""}`}>
                {sessionsLoading && recentSessions.length === 0 ? (
                  <ListSkeleton />
                ) : filteredSessions.length === 0 ? (
                  <div className="px-2 py-4 text-xs text-gray-400 text-center">
                    No previous chats
                  </div>
                ) : (
                  filteredSessions.map((s) => {
                    const isActive = s.id === activeSessionId;
                    const menuOpenForRow = menuSessionId === s.id;
                    const isChecked = selectedIds.has(s.id);
                    return (
                      <div
                        key={s.id}
                        className={`relative group rounded-xl transition-all ${isActive && !selectMode
                          ? "bg-white shadow-md border-l-4 border-[#8B0000] ring-1 ring-[#8B0000]/25 translate-x-0.5"
                          : isChecked
                            ? "bg-[#8B0000]/10 ring-1 ring-[#8B0000]/30"
                            : "hover:bg-white/80"
                          }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (selectMode) {
                              toggleSelected(s.id);
                              return;
                            }
                            void loadServerSession(s.id);
                          }}
                          className="w-full flex items-center gap-2 px-2 py-1.5 text-left"
                        >
                          {selectMode && (
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${isChecked
                                ? "bg-[#8B0000] border-[#8B0000] text-white"
                                : "border-gray-300 bg-white"
                                }`}
                              aria-hidden
                            >
                              {isChecked && (
                                <svg viewBox="0 0 12 12" className="w-2.5 h-2.5" fill="none">
                                  <path
                                    d="M2.5 6.2L4.8 8.5L9.5 3.5"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </svg>
                              )}
                            </span>
                          )}
                          <span className={`w-7 h-7 rounded-full bg-white border overflow-hidden shrink-0 flex items-center justify-center ${isActive ? "border-[#8B0000]/40 ring-2 ring-[#8B0000]/20" : "border-gray-100"}`}>
                            <img
                              src={systemIcon}
                              alt=""
                              className="w-full h-full object-cover scale-110"
                            />
                          </span>
                          <div className="min-w-0 flex-1">
                            {renamingId === s.id && !selectMode ? (
                              <input
                                autoFocus
                                value={renameValue}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => setRenameValue(e.target.value)}
                                onBlur={() => void renameActiveSession(s.id)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    void renameActiveSession(s.id);
                                  }
                                  if (e.key === "Escape") {
                                    setRenamingId(null);
                                  }
                                }}
                                className="w-full text-xs font-medium text-gray-900 border border-gray-300 rounded px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-[#8B0000]"
                              />
                            ) : (
                              <>
                                <div className={`text-xs truncate leading-snug ${isActive ? "font-bold text-[#8B0000]" : "font-medium text-gray-900"}`}>
                                  {s.title || "New chat"}
                                </div>
                                <div className="text-[10px] text-gray-400 mt-0.5 tabular-nums">
                                  {formatRelativeTime(s.updatedAt)}
                                </div>
                              </>
                            )}
                          </div>
                          {!selectMode && (
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSidebarMenuOpen(false);
                                setMenuSessionId(menuOpenForRow ? null : s.id);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.stopPropagation();
                                  setSidebarMenuOpen(false);
                                  setMenuSessionId(menuOpenForRow ? null : s.id);
                                }
                              }}
                              className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 text-gray-500 ${isActive || menuOpenForRow
                                ? "opacity-100"
                                : "opacity-0 group-hover:opacity-100"
                                } hover:bg-black/5`}
                              title="Options"
                              aria-label="Chat options"
                            >
                              <MoreVertical className="w-4 h-4" strokeWidth={2} />
                            </span>
                          )}
                        </button>

                        {menuOpenForRow && !selectMode && (
                          <div className="absolute right-2 top-9 z-[120] w-40 bg-white rounded-xl shadow-xl border border-gray-100 py-1.5 animate-in fade-in zoom-in-95">
                            <button
                              type="button"
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-gray-900 hover:bg-gray-50"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRenamingId(s.id);
                                setRenameValue(s.title || "");
                                setMenuSessionId(null);
                              }}
                            >
                              <img src={iconRename} alt="" className="w-4 h-4" />
                              Rename
                            </button>
                            <button
                              type="button"
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#8B0000] hover:bg-red-50"
                              onClick={(e) => {
                                e.stopPropagation();
                                void deleteOneSession(s.id);
                              }}
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <div className="p-3 border-t border-[#E5E5E5] space-y-2">
                <button
                  type="button"
                  onClick={openViewAll}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white border border-[#E5E5E5] hover:bg-white hover:border-gray-300 text-sm font-semibold text-gray-900 transition-colors"
                >
                  View all chats
                  {sessionsTotal > 0 && (
                    <span className="text-xs font-medium text-gray-500">({sessionsTotal})</span>
                  )}
                  <ChevronRight className="w-4 h-4 text-gray-500" />
                </button>
              </div>
            </aside>

          {/* Chat column */}
          <div className="flex-1 min-w-0 flex flex-col">
            {/* Top header */}
            <div
              className={`text-white px-3.5 py-3 flex items-center justify-between gap-2 shadow-md relative z-10 shrink-0 ${
                supportMode
                  ? "bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-700"
                  : "bg-[#8B0000]"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setSidebarOpen((v) => !v)}
                  className="p-1.5 rounded-full hover:bg-white/20 transition-colors text-white shrink-0"
                  title={sidebarOpen ? "Hide history" : "Show history"}
                >
                  <PanelLeft className="w-5 h-5" />
                </button>
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center p-0 border border-white/20 shadow-sm overflow-hidden shrink-0 ${
                    supportMode ? "bg-emerald-100 text-emerald-800" : "bg-white"
                  }`}
                >
                  {supportMode ? (
                    <Headphones className="w-4 h-4" aria-hidden />
                  ) : (
                    <img src={systemIcon} alt="AmpraCore AI" className="w-full h-full object-cover transform scale-125" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm sm:text-base font-semibold tracking-wide text-white font-sans truncate leading-tight">
                    {supportMode ? "Live Support" : "AmpraCore AI"}
                  </h3>
                  <span className="text-[10px] text-white/80 block leading-tight truncate">
                    {supportMode ? "Support Team" : "AI Assistant"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 relative shrink-0">
                <ModeSwitch
                  support={supportMode}
                  disabled={composerBusy}
                  onChange={(toSupport) => {
                    if (toSupport) {
                      connectToSupport();
                    } else {
                      setSupportTicketClosed(false);
                      switchToAi();
                    }
                  }}
                />

                {!sidebarOpen && (
                  <button
                    type="button"
                    onClick={() => void (supportMode ? startSupportChat() : startNewChat())}
                    className="p-1.5 rounded-full hover:bg-white/20 transition-colors text-white shrink-0"
                    title="New chat"
                  >
                    <img src={iconEdit} alt="" className="w-4 h-4 brightness-0 invert" />
                  </button>
                )}
                <button
                  onClick={() => setOpen(false)}
                  className="p-1.5 rounded-full hover:bg-white/20 transition-colors text-white shrink-0"
                  title="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages Scroll Container */}
            <div className="relative flex-1 min-h-0 flex flex-col">
            {opening && <ChatSkeleton kind={opening} />}
            <div
              ref={scrollRef}
              className={`flex-1 overflow-y-auto pl-2 pr-3 py-3 space-y-4 ${
                supportMode ? "custom-emerald-scrollbar" : "custom-red-scrollbar"
              }`}
            >
              {/* Support Mode Live Banner */}
              {supportMode && (
                <div className="bg-emerald-50 border border-emerald-200/80 rounded-xl p-2.5 text-xs text-emerald-900 flex items-center justify-between gap-2 shadow-2xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Headphones className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="truncate">
                      <strong>Human Support Channel</strong> — Responses from our support team appear directly in this chat.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSupportTicketClosed(false);
                      switchToAi();
                    }}
                    className="text-[11px] font-bold text-emerald-800 underline hover:text-emerald-950 shrink-0"
                  >
                    Switch to AI
                  </button>
                </div>
              )}

              {/* Date Pill Header */}
              {messages.length === 0 && supportMode && (
                <div className="sc-divider"><span>{formatConversationDateHeader(messages)}</span></div>
              )}

              {/* Empty State Welcome */}
              {messages.length === 0 && !supportMode && !opening && (
                <AiWelcome
                  name={firstName}
                  disabled={!sessionReady || composerBusy}
                  onAsk={(question) => void sendMessage(question, true)}
                />
              )}

              {messages.length === 0 && supportMode && (
                <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm text-sm text-gray-700 space-y-2">
                  <p className="font-semibold text-gray-900">Hello {firstName}!</p>
                  <p>How can I assist you with your orders, jobs, inventory, or customers today?</p>
                </div>
              )}

              {/* Message History List */}
              {withDayDividers(messages, supportMode, (m, idx) => {
                if (m.role === "system") {
                  return (
                    <div key={m.id || idx} className="flex justify-center my-2">
                      <div className="px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium shadow-2xs flex items-center gap-1.5 max-w-[90%] text-center">
                        <Headphones className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <span>{m.content}</span>
                      </div>
                    </div>
                  );
                }

                if (m.role === "support") {
                  return (
                    <div key={m.id || idx} className="flex justify-start items-end gap-1.5">
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shrink-0 mb-1 shadow-sm border border-emerald-200">
                        <Headphones className="w-4 h-4" />
                      </div>
                      <div className="max-w-[85%] bg-white text-gray-800 rounded-[20px] rounded-tl-xs p-4 border border-emerald-100 shadow-sm space-y-1.5">
                        <div className="flex items-center gap-2 pb-1 border-b border-emerald-50">
                          <span className="text-xs font-bold text-emerald-900">
                            {m.senderName || "Support Specialist"}
                          </span>
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800">
                            Support Agent
                          </span>
                        </div>
                        {m.content && <div dangerouslySetInnerHTML={{ __html: renderContent(m.content) }} />}
                        {/* Attachment from support agent */}
                        {m.fileUrl && (
                          <a
                            href={m.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 mt-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-100 hover:bg-emerald-100 transition-colors group"
                          >
                            {isImageAttachment(m.fileName) ? (
                              <img
                                src={m.fileUrl}
                                alt={m.fileName || "attachment"}
                                className="w-12 h-12 object-cover rounded-lg border border-emerald-200 shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-emerald-100 flex items-center justify-center shrink-0">
                                <FileText className="w-5 h-5 text-emerald-700" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-emerald-900 truncate">{m.fileName || "Attachment"}</p>
                              <p className="text-[10px] text-emerald-600 font-medium group-hover:underline">Open in new tab →</p>
                            </div>
                          </a>
                        )}
                        {m.timestamp && (
                          <span className="block text-[10px] text-right mt-1 font-normal text-gray-400">
                            {m.timestamp}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={m.id || idx}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"} items-end`}
                  >
                    {/* Assistant Avatar Icon (Positioned at end/bottom of message bubble) */}
                    {m.role === "assistant" && (
                      <img src={systemIcon} alt="AI" className="w-8 h-8 object-contain shrink-0 mb-1 mr-1.5 drop-shadow-xs" />
                    )}

                    {/* Bubble Container */}
                    <div
                      className={`max-w-[85%] text-sm leading-relaxed ${m.role === "user"
                        ? supportMode
                          ? "bg-emerald-700 text-white rounded-[20px] rounded-tr-xs px-4 py-3 shadow-sm"
                          : "bg-[#8B0000] text-white rounded-[20px] rounded-tr-xs px-4 py-3 shadow-sm"
                        : "bg-white text-gray-800 rounded-[20px] rounded-tl-xs p-4 border border-gray-100/90 shadow-sm space-y-3"
                        }`}
                    >
                      {/* If assistant text includes list data, render Figma Structured Card Component */}
                      {m.structuredCard ? (
                        <div className="space-y-3">
                          {m.structuredCard.introText && (
                            <div
                              className="text-xs text-gray-700 font-medium pb-1"
                              dangerouslySetInnerHTML={{ __html: renderContent(m.structuredCard.introText) }}
                            />
                          )}

                          {/* Figma Structured Card Container */}
                          <div className="bg-white rounded-[22px] p-3.5 border border-gray-100 shadow-md space-y-3">
                            {/* Card Header */}
                            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-red-50 text-[#8B0000] flex items-center justify-center shrink-0">
                                  {m.structuredCard.title.includes("Job") ? (
                                    <Briefcase className="w-5 h-5" />
                                  ) : m.structuredCard.title.includes("Order") ? (
                                    <ShoppingCart className="w-5 h-5" />
                                  ) : m.structuredCard.title.includes("Customer") ? (
                                    <Users className="w-5 h-5" />
                                  ) : m.structuredCard.title.includes("Vendor") ? (
                                    <Building2 className="w-5 h-5" />
                                  ) : (
                                    <FileText className="w-5 h-5" />
                                  )}
                                </div>
                                <div>
                                  <h4 className="font-bold text-gray-900 text-xs leading-tight">
                                    {m.structuredCard.title}
                                  </h4>
                                  <p className="text-[11px] text-gray-400">
                                    {m.structuredCard.subtitle}
                                  </p>
                                </div>
                              </div>
                              <button
                                onClick={() => navigate(m.structuredCard!.targetPath)}
                                className="text-[#8B0000] text-xs font-bold hover:underline"
                              >
                                View All
                              </button>
                            </div>

                            {/* List Items */}
                            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1 custom-red-scrollbar">
                              {m.structuredCard.items.map((item, i) => (
                                <div
                                  key={i}
                                  onClick={() => navigate(m.structuredCard!.targetPath)}
                                  className="rounded-2xl border border-gray-100 bg-white p-2.5 flex items-center justify-between shadow-2xs hover:border-gray-300 hover:shadow-xs transition-all cursor-pointer"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-2">
                                    <img
                                      src={dogAvatar}
                                      alt={item.name}
                                      className="w-8 h-8 rounded-full object-cover shrink-0 border border-amber-100"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <h5 className="font-bold text-gray-900 text-xs truncate leading-snug">
                                        {item.name}
                                      </h5>
                                      <p className="text-[11px] text-gray-400 truncate">
                                        {item.category}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <div className="text-right">
                                      <span className="font-bold text-xs text-gray-800">
                                        {item.progress}%
                                      </span>
                                      <div className="w-12 h-1.5 bg-gray-100 rounded-full overflow-hidden mt-1">
                                        <div
                                          className={`h-full rounded-full ${item.status === "success"
                                            ? "bg-emerald-500"
                                            : item.status === "warning"
                                              ? "bg-amber-500"
                                              : "bg-red-500"
                                            }`}
                                          style={{ width: `${item.progress}%` }}
                                        />
                                      </div>
                                    </div>

                                    {item.status === "success" && (
                                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                                    )}
                                    {item.status === "warning" && (
                                      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                                    )}
                                    {item.status === "error" && (
                                      <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                                    )}

                                    <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      ) : m.animate ? (
                        <TypedReply text={m.content} render={renderContent} scrollRef={scrollRef} />
                      ) : (
                        <div dangerouslySetInnerHTML={{ __html: renderContent(m.content) }} />
                      )}

                      {/* Attachment Card (for User or Assistant messages with attached files) */}
                      {m.fileUrl && (
                        <a
                          href={m.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`flex items-center gap-2.5 mt-2.5 p-2.5 rounded-xl border transition-colors group ${
                            m.role === "user"
                              ? "bg-white/10 border-white/20 hover:bg-white/20 text-white"
                              : "bg-indigo-50 border-indigo-100 hover:bg-indigo-100 text-indigo-900"
                          }`}
                        >
                          {isImageAttachment(m.fileName) ? (
                            <img
                              src={m.fileUrl}
                              alt={m.fileName || "attachment"}
                              className="w-12 h-12 object-cover rounded-lg border border-black/10 shrink-0"
                            />
                          ) : (
                            <div
                              className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                                m.role === "user" ? "bg-white/20 text-white" : "bg-indigo-100 text-indigo-600"
                              }`}
                            >
                              <FileText className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold truncate">{m.fileName || "Attachment"}</p>
                            <p
                              className={`text-[10px] font-semibold group-hover:underline ${
                                m.role === "user" ? "text-white/80" : "text-indigo-600"
                              }`}
                            >
                              Open in new tab →
                            </p>
                          </div>
                        </a>
                      )}

                      {m.quickReplies && m.quickReplies.length > 0 && idx === messages.length - 1 && !sending && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {m.quickReplies.map((qr) => (
                            <button
                              key={qr.value}
                              type="button"
                              onClick={() => void sendMessage(qr.value)}
                              className="inline-flex items-center justify-center min-w-[72px] px-4 py-2 rounded-full border border-[#8B0000]/30 bg-white hover:bg-[#8B0000]/5 text-[#8B0000] text-sm font-semibold transition-colors"
                            >
                              {qr.label}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Connect to human support suggestion action chip */}
                      {m.showSupportConnectAction && (
                        <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between gap-2">
                          <span className="text-xs text-gray-500 font-medium">Need direct human assistance?</span>
                          <button
                            type="button"
                            onClick={() => connectToSupport()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#8B0000] hover:bg-[#700000] text-white text-xs font-bold shadow-xs transition-all"
                          >
                            <Headphones className="w-3.5 h-3.5" />
                            Talk to Support Team
                          </button>
                        </div>
                      )}

                      {/* Footer: Feedback Actions & Timestamp */}
                      <div className="flex items-center justify-between gap-2 mt-2 pt-1 border-t border-gray-100/70">
                        {m.role === "assistant" && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleToggleFeedback(idx, "thumbs_up");
                              }}
                              className={`p-1 rounded-md transition-all duration-150 flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
                                m.feedback === "thumbs_up"
                                  ? "text-emerald-700 bg-emerald-50 ring-1 ring-emerald-300 font-bold"
                                  : "text-gray-400 hover:text-emerald-600 hover:bg-emerald-50/50"
                              }`}
                              title={
                                m.feedback === "thumbs_up"
                                  ? "Marked as helpful (Click to remove)"
                                  : "Good response (Helpful)"
                              }
                              aria-label="Thumbs up"
                            >
                              <ThumbsUp className="w-3.5 h-3.5" />
                              {m.feedback === "thumbs_up" && <span>Helpful</span>}
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleToggleFeedback(idx, "thumbs_down");
                              }}
                              className={`p-1 rounded-md transition-all duration-150 flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
                                m.feedback === "thumbs_down"
                                  ? "text-rose-700 bg-rose-50 ring-1 ring-rose-300 font-bold"
                                  : "text-gray-400 hover:text-rose-600 hover:bg-rose-50/50"
                              }`}
                              title={
                                m.feedback === "thumbs_down"
                                  ? "Marked as incorrect (Click to remove)"
                                  : "Bad response (Incorrect/Failed)"
                              }
                              aria-label="Thumbs down"
                            >
                              <ThumbsDown className="w-3.5 h-3.5" />
                              {m.feedback === "thumbs_down" && <span>Failed</span>}
                            </button>
                          </div>
                        )}

                        {m.timestamp && (
                          <span
                            className={`text-[10px] font-normal ml-auto ${
                              m.role === "user" ? "text-white/80" : "text-gray-400"
                            }`}
                          >
                            {m.timestamp}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {lastSupportQuestion && !composerBusy && !supportTicketClosed && (
                <AskAiButton onClick={() => askAi(lastSupportQuestion)} />
              )}

              {supportMode && adminTyping && !supportTicketClosed && <SupportTyping />}

              {!supportMode && (
                <SelectionMenu
                  containerRef={scrollRef}
                  disabled={!sessionReady || composerBusy}
                  onAsk={(question) => void sendMessage(question, true)}
                  onQuote={(quote) => {
                    setInput(quote);
                    textareaRef.current?.focus();
                  }}
                />
              )}

              {/* AI typing indicator — never shown while uploading to Live Support */}
              {sending && !supportMode && (
                <div className="flex justify-start items-end gap-1.5">
                  <img src={systemIcon} alt="AI" className="w-8 h-8 object-contain shrink-0 mb-1 drop-shadow-xs" />
                  <div className="bg-white text-gray-500 border border-gray-100 rounded-[20px] rounded-tl-xs px-4 py-3 text-sm shadow-sm">
                    <TypingIndicator />
                  </div>
                </div>
              )}

              {uploadingAttachment && supportMode && (
                <div className="flex justify-end items-center gap-2 pr-1 text-xs text-emerald-700 font-medium">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  Sending to support…
                </div>
              )}
            </div>
            </div>

            {/* Bottom Figma Composer with Auto-Expanding Textarea */}
            <div className="p-3.5 bg-transparent shrink-0">
              {supportTicketClosed ? (
                <div className="text-center py-3 bg-white rounded-[24px] border border-gray-200/90 shadow-md">
                  <p className="text-sm text-gray-500 mb-2 font-medium">This chat has ended.</p>
                  <button type="button" onClick={switchToAi} className="mr-2 px-4 py-2 rounded-full text-sm font-medium text-gray-600 hover:bg-gray-100">
                    Back to AI
                  </button>
                  <button
                    onClick={() => void startSupportChat()}
                    className="px-5 py-2 bg-[#8B0000] hover:bg-[#730000] text-white rounded-full text-sm font-bold transition-all shadow-md"
                  >
                    Start New Chat
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {supportMode && !input.trim() && !composerBusy && (
                    <SupportSuggestions
                      onPick={(text) => {
                        setInput(text);
                        textareaRef.current?.focus();
                      }}
                    />
                  )}

                  {/* Hidden file input for support attachments */}
                  <input
                    ref={chatFileInputRef}
                    type="file"
                    className="hidden"
                    accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.rtf,.zip,.rar,.7z,.tar,.gz,.xml,.json,.html,.htm,.md,.odt,.ods,.odp,.msg,.eml"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      if (f) {
                        if (f.size > 50 * 1024 * 1024) {
                          alert("Attachment must be under 50 MB.");
                          if (chatFileInputRef.current) chatFileInputRef.current.value = "";
                          return;
                        }
                        setAttachedFile(f);
                      }
                    }}
                  />

                  {attachedFile && (
                    <div
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs max-w-full ${
                        supportMode
                          ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                          : "bg-red-50 border-[#8B0000]/20 text-[#8B0000]"
                      }`}
                    >
                      <FileThumb file={attachedFile} />
                      <span className="truncate flex-1" title={attachedFile.name}>
                        {attachedFile.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachedFile(null);
                          if (chatFileInputRef.current) chatFileInputRef.current.value = "";
                        }}
                        className={`transition-colors shrink-0 ${
                          supportMode ? "text-emerald-700/40 hover:text-emerald-800" : "text-[#8B0000]/40 hover:text-[#8B0000]"
                        }`}
                        title="Remove attachment"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div
                    className={`flex items-end gap-2 bg-white rounded-[24px] px-4 py-1.5 border border-gray-200/90 shadow-md hover:border-gray-300 transition-all focus-within:ring-2 ${
                      supportMode ? "focus-within:ring-emerald-500/25" : "focus-within:ring-[#8B0000]/20"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => chatFileInputRef.current?.click()}
                      disabled={composerBusy || (!supportMode && !sessionReady)}
                      className={`w-8 h-8 rounded-full flex items-center justify-center mb-1 shrink-0 transition-all disabled:opacity-40 ${
                        supportMode
                          ? "text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50"
                          : "text-gray-400 hover:text-[#8B0000] hover:bg-red-50"
                      }`}
                      title="Attach a file (up to 50 MB)"
                      aria-label="Attach file"
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>
                    {supportMode && (
                      <EmojiPicker inputRef={textareaRef} value={input} onChange={setInput} disabled={composerBusy} />
                    )}
                    <textarea
                      ref={textareaRef}
                      rows={1}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder={supportMode ? "Type to live support..." : "Type your message here..."}
                      className="flex-1 bg-transparent text-sm text-gray-800 placeholder-gray-400 focus:outline-none py-2 font-normal resize-none overflow-y-auto max-h-[120px] leading-relaxed"
                      disabled={composerBusy || (!supportMode && !sessionReady)}
                    />
                    <button
                      onClick={send}
                      disabled={(!input.trim() && !attachedFile) || composerBusy || (!supportMode && !sessionReady)}
                      className={`w-10 h-10 rounded-full hover:opacity-95 active:scale-95 text-white flex items-center justify-center transition-all shadow-md shrink-0 disabled:opacity-40 disabled:scale-100 mb-1 ${
                        supportMode ? "bg-emerald-600 hover:bg-emerald-700" : "bg-[#8B0000] hover:bg-[#730000]"
                      }`}
                      title="Send message"
                      aria-label="Send message"
                    >
                      {uploadingAttachment && supportMode ? (
                        <Loader2 className="w-[18px] h-[18px] animate-spin" strokeWidth={2} />
                      ) : (
                        <Send className="w-[18px] h-[18px]" strokeWidth={2} />
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
