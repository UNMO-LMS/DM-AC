import React, { useState, useEffect, useRef } from "react";
import { MessageSquarePlus, MessagesSquare, UserPlus } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { Button } from "antd";
import { ChatHeader } from "./ChatHeader";
import { ConversationSidebar } from "./ConversationSidebar";
import { ForwardModal } from "./ForwardModal";
import { MessageComposer } from "./MessageComposer";
import { MessageList } from "./MessageList";
import { OfflineGate } from "./OfflineGate";
import { useCompose } from "./ComposePanel";
import { ChatTheme } from "./chatTheme";
import { ContactPanel } from "./ContactPanel";
import { GroupPanel } from "./GroupPanel";
import { EmptyStateSkeleton, ThreadSkeleton } from "./ChatSkeleton";
import { ChatSplit } from "./ChatSplit";
import { DASHBOARD_BG_URL } from "../../lib/dashboardBg";
import "./teamChat.css";
import ampracoreLogo from "../../assets/ampra-white.png";

interface Props {
  mode: "full" | "floating";
  onCloseFloating?: () => void;
  initialFloatingView?: "list" | "thread";
}

export const ChatShell: React.FC<Props> = ({ mode, onCloseFloating, initialFloatingView = "list" }) => {
  const { activeConversation, activeConversationId, selectConversation, loading } = useChat();
  const { mode: composeMode, show: showCompose } = useCompose();
  const [floatingView, setFloatingView] = useState<"list" | "thread">(initialFloatingView);

  const isFloating = mode === "floating";
  const [panelOpen, setPanelOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);

  useEffect(() => setQuery(null), [activeConversationId]);

  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);
  // Picking another chat while one is closing cancels the close.
  useEffect(() => {
    setClosing(false);
    return () => window.clearTimeout(closeTimer.current);
  }, [activeConversationId]);
  const closeChat = () => {
    setClosing(true);
    closeTimer.current = window.setTimeout(() => selectConversation(null), 180);
  };
  // chat-panel-fx: the panel stays mounted while its exit animation plays
  const [panelLeaving, setPanelLeaving] = useState(false);
  const panelTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(panelTimer.current), []);
  const togglePanel = () => {
    window.clearTimeout(panelTimer.current);
    if (panelOpen && !panelLeaving) {
      setPanelLeaving(true);
      panelTimer.current = window.setTimeout(() => {
        setPanelOpen(false);
        setPanelLeaving(false);
      }, 360);
    } else {
      setPanelLeaving(false);
      setPanelOpen(true);
    }
  };
  const isDirect = activeConversation?.type === "direct";
  const showPanel = !isFloating && Boolean(activeConversation) && panelOpen;

  useEffect(() => {
    if (isFloating && activeConversationId) {
      setFloatingView("thread");
    }
  }, [isFloating, activeConversationId]);

  const handleBack = () => {
    setFloatingView("list");
    selectConversation(null);
  };

  const outerClass = isFloating
    ? "tc-root tc-floating flex flex-col h-full bg-white overflow-hidden"
    : "tc-root flex flex-col flex-1 min-h-0 h-full w-full bg-white overflow-hidden";

  const showFloatingList = isFloating && floatingView === "list";
  const showFloatingThread = isFloating && floatingView === "thread" && activeConversationId;

  return (
    <ChatTheme>
      <div className={outerClass} style={{ "--tc-wall": `url(${DASHBOARD_BG_URL})` } as React.CSSProperties}>
        <div className="relative flex flex-1 min-h-0">
          {showFloatingList && (
            <div className="w-full flex flex-col min-h-0">
              <div className="bg-gradient-to-r from-[var(--tc-primary)] to-[var(--tc-primary-hover)] text-white px-5 py-4 flex items-center justify-between shrink-0 shadow-md">
                <div className="flex items-center">
                  <img src={ampracoreLogo} alt="Ampracore" className="h-8 w-auto object-contain object-left" />
                </div>
                {onCloseFloating && (
                  <button type="button" onClick={onCloseFloating} aria-label="Close" className="text-white/80 hover:text-white transition-colors text-lg p-1.5 hover:bg-white/10 rounded-lg">
                    ✕
                  </button>
                )}
              </div>
              <ConversationSidebar />
            </div>
          )}

          {!isFloating && (
            <ChatSplit list={<ConversationSidebar />} threadOpen={Boolean(activeConversationId)} listNeeded={composeMode !== null}>
            <div className="tc-wall flex-1 flex flex-col min-w-0 min-h-0">
              {loading ? (
                activeConversationId ? <ThreadSkeleton /> : <EmptyStateSkeleton />
              ) : activeConversationId ? (
                <div className={`flex-1 min-h-0 flex flex-col ${closing ? "tc-close" : ""}`}>
                  <div key={activeConversationId} className="tc-open flex-1 min-h-0 flex flex-col">
                    <ChatHeader
                      panelOpen={panelOpen && !panelLeaving}
                      onTogglePanel={togglePanel}
                      query={query}
                      onQueryChange={setQuery}
                      onClose={closeChat}
                    />
                    <OfflineGate><MessageList query={query ?? ""} onShowInfo={panelOpen ? undefined : togglePanel} /></OfflineGate>
                  </div>
                  <MessageComposer fullPage={!showPanel} />
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
                  <div className="tc-pop w-full max-w-[376px] flex flex-col items-center px-8 py-7 bg-[var(--tc-surface)] border border-[var(--tc-border)] rounded-2xl shadow-sm">
                    <div className="w-[54px] h-[54px] rounded-full bg-[var(--tc-primary-soft)] border border-[var(--tc-selected)] flex items-center justify-center mb-4">
                      <MessagesSquare className="w-6 h-6 text-[var(--tc-primary)]" />
                    </div>

                    <h2 className="m-0 mb-1.5 text-[17px] font-bold tracking-tight text-[var(--tc-heading)]">
                      No conversation selected
                    </h2>

                    <p className="m-0 mb-5 text-[12px] leading-[18px] text-[var(--tc-muted)]">
                      Choose a work order group or direct message from the sidebar, or start a new shop-floor discussion.
                    </p>

                    <div className="flex flex-wrap justify-center gap-2.5">
                      <Button type="primary" className="!h-[30px] !rounded-[6px] !text-[12px] !font-semibold" icon={<MessageSquarePlus className="w-3.5 h-3.5" />} onClick={() => showCompose("chat")}>
                        Start New Chat
                      </Button>
                      <Button className="!h-[30px] !rounded-[6px] !text-[12px] !font-semibold" icon={<UserPlus className="w-3.5 h-3.5" />} onClick={() => showCompose("group")}>
                        New Group
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
            {showPanel && (isDirect ? <ContactPanel leaving={panelLeaving} onClose={togglePanel} /> : <GroupPanel leaving={panelLeaving} onClose={togglePanel} />)}
            </ChatSplit>
          )}

          {showFloatingThread && (
            <div className="tc-wall flex-1 flex flex-col min-h-0 w-full h-full">
              <ChatHeader compact onBack={handleBack} onCloseFloating={onCloseFloating} />
              <OfflineGate><MessageList /></OfflineGate>
              <MessageComposer />
            </div>
          )}
        </div>
      </div>

      <ForwardModal inline={isFloating} />

    </ChatTheme>
  );
};
