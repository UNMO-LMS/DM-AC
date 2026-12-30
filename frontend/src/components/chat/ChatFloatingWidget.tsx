import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { ChatShell } from "./ChatShell";

const HIDDEN_ROUTES = ["/login", "/signup", "/forgot-password", "/reset-password"];
const LAUNCHER_SIZE = 60;

function clampTop(top: number): number {
  const max = window.innerHeight - LAUNCHER_SIZE - 12;
  return Math.max(12, Math.min(top, max));
}

export const ChatFloatingWidget: React.FC = () => {
  const location = useLocation();
  const { totalUnreadCount, activeConversationId, setChatExpanded } = useChat();
  const [expanded, setExpanded] = useState(false);
  const [pulse, setPulse] = useState(false);
  const [closing, setClosing] = useState(false);
  const closePanel = useCallback(() => setClosing(true), []);
  useEffect(() => {
    if (!closing) return;
    const t = window.setTimeout(() => {
      setExpanded(false);
      setClosing(false);
    }, 180);
    return () => window.clearTimeout(t);
  }, [closing]);
  const prevUnread = React.useRef(totalUnreadCount);
  const panelRef = useRef<HTMLDivElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const dragState = useRef<{ startY: number; startTop: number; moved: boolean } | null>(null);

  const getDefaultTop = useCallback(() => {
    return typeof window !== "undefined" ? window.innerHeight - 80 : 400;
  }, []);

  const [top, setTop] = useState<number>(getDefaultTop);

  useEffect(() => {
    setTop(clampTop(getDefaultTop()));
  }, [getDefaultTop]);

  useEffect(() => {
    setChatExpanded(expanded);
  }, [expanded, setChatExpanded]);

  useEffect(() => {
    const open = () => setExpanded(true);
    window.addEventListener("mrp:open-chat", open);
    return () => window.removeEventListener("mrp:open-chat", open);
  }, []);

  useEffect(() => {
    const onResize = () => setTop((t) => clampTop(t));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Close when clicking outside the panel (same pattern as Notifications).
  useEffect(() => {
    if (!expanded) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target)) return;
      if (fabRef.current?.contains(target)) return;
      closePanel();
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [expanded, closePanel]);

  useEffect(() => {
    if (totalUnreadCount > prevUnread.current) {
      setPulse(true);
      const t = setTimeout(() => setPulse(false), 300);
      prevUnread.current = totalUnreadCount;
      return () => clearTimeout(t);
    }
    prevUnread.current = totalUnreadCount;
  }, [totalUnreadCount]);

  const hidden =
    HIDDEN_ROUTES.some((r) => location.pathname.startsWith(r)) ||
    location.pathname === "/chat" ||
    location.pathname === "/machinist-portal" ||
    location.pathname.startsWith("/machinist-portal/operations/");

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
      setExpanded(true);
    }
  };

  const isFullScreen = typeof document !== "undefined" && !!document.fullscreenElement;

  if (hidden || isFullScreen) return null;

  if (!expanded) {
    return (
      <button
        ref={fabRef}
        type="button"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        className={`fixed right-6 w-[60px] h-[60px] rounded-full bg-[#A00000]
          shadow-[0_8px_24px_rgba(160,0,0,0.3)] flex items-center justify-center
          hover:bg-[#8A0000] transition-colors duration-200 active:scale-95 z-50 touch-none cursor-grab active:cursor-grabbing
          ${pulse ? "animate-bounce" : ""}`}
        style={{ top }}
        aria-label="Open chat (drag to move)"
        title="Drag to move"
      >
        <MessageCircle className="w-[26px] h-[26px] text-white pointer-events-none" />
        {totalUnreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[22px] h-[22px] px-1.5 flex items-center justify-center rounded-full bg-[#00a884] text-white text-[length:var(--tc-text-body)] font-bold border-2 border-white shadow-md animate-pulse pointer-events-none">
            {totalUnreadCount > 99 ? "99+" : totalUnreadCount}
          </span>
        )}
      </button>
    );
  }

  return (
    <div
      ref={panelRef}
      className={`${closing ? "tc-widget-out" : "tc-widget-in"} fixed right-4 sm:right-6 z-[60] w-[calc(100vw-2rem)] sm:w-[380px] h-[min(600px,calc(100vh-5rem))] max-h-[calc(100vh-3rem)]
        bg-white rounded-[20px] shadow-[0_12px_40px_rgba(0,0,0,0.16)] border border-[#E9EDEF] flex flex-col overflow-hidden`}
      style={{ top: Math.max(16, Math.min(top, window.innerHeight - 620)), bottom: "auto" }}
    >
      <ChatShell
        mode="floating"
        onCloseFloating={closePanel}
        initialFloatingView={activeConversationId ? "thread" : "list"}
      />
    </div>
  );
};
