import React, { useState, useEffect, useRef } from "react";
import { Lock, MessageCircle, Plus, Users } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { Button } from "antd";
import { ChatHeader } from "./ChatHeader";
import { ConversationSidebar } from "./ConversationSidebar";
import { ForwardModal } from "./ForwardModal";
import { MessageComposer } from "./MessageComposer";
import { MessageList } from "./MessageList";
import { OfflineGate } from "./OfflineGate";
import { NewChatModal, NewGroupModal } from "./NewGroupModal";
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
  const { activeConversation, activeConversationId, selectConversation, newChatOpen, setNewChatOpen, setNewGroupOpen, loading } = useChat();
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
            <ChatSplit list={<ConversationSidebar />} threadOpen={Boolean(activeConversationId)}>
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
                    <OfflineGate><MessageList query={query ?? ""} /></OfflineGate>
                  </div>
                  <MessageComposer fullPage={!showPanel} />
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
                  <div className="tc-stagger max-w-sm flex flex-col items-center">
                    <div className="w-16 h-16 rounded-2xl bg-[color-mix(in_srgb,var(--tc-primary)_10%,transparent)] border border-[color-mix(in_srgb,var(--tc-primary)_15%,transparent)] flex items-center justify-center mb-5 shadow-xs">
                      <MessageCircle className="w-8 h-8 text-[var(--tc-primary)]" />
                    </div>
                    
                    <h2 className="text-lg font-semibold text-slate-900 mb-1.5 tracking-tight">
                      Ampracore Team Chat
                    </h2>
                    
                    <p className="text-[length:var(--tc-text-title)] text-slate-500 mb-6 leading-relaxed">
                      Select a conversation from the sidebar or start a new chat with your team.
                    </p>

                    <div className="flex items-center gap-2.5">
                      <Button type="primary" shape="round" icon={<Plus className="w-3.5 h-3.5" />} onClick={() => setNewChatOpen(true)}>
                        New Chat
                      </Button>
                      <Button shape="round" icon={<Users className="w-3.5 h-3.5" />} onClick={() => setNewGroupOpen(true)}>
                        New Group
                      </Button>
                    </div>

                    <div className="mt-12 flex items-center gap-1.5 text-[length:var(--tc-text-body)] text-slate-400">
                      <Lock className="w-3 h-3" />
                      <span>Secure Internal Network</span>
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
      <NewGroupModal inline={isFloating} />
      <NewChatModal inline={isFloating} open={newChatOpen} onClose={() => setNewChatOpen(false)} />
    </ChatTheme>
  );
};
