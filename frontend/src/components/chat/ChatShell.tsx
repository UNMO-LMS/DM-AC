import React, { useState, useEffect } from "react";
import { Lock, MessageCircle, Plus, Users } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { Button } from "../ui/shadcn-button";
import { ChatHeader } from "./ChatHeader";
import { ConversationSidebar } from "./ConversationSidebar";
import { ForwardModal } from "./ForwardModal";
import { MessageComposer } from "./MessageComposer";
import { MessageList } from "./MessageList";
import { NewChatModal, NewGroupModal } from "./NewGroupModal";
import { ContactPanel } from "./ContactPanel";
import "./teamChat.css";
import ampracoreLogo from "../../assets/ampra-white.png";

interface Props {
  mode: "full" | "floating";
  onCloseFloating?: () => void;
  initialFloatingView?: "list" | "thread";
}

export const ChatShell: React.FC<Props> = ({ mode, onCloseFloating, initialFloatingView = "list" }) => {
  const { activeConversation, activeConversationId, selectConversation, newChatOpen, setNewChatOpen, setNewGroupOpen } = useChat();
  const [floatingView, setFloatingView] = useState<"list" | "thread">(initialFloatingView);

  const isFloating = mode === "floating";
  const [panelOpen, setPanelOpen] = useState(() => window.innerWidth >= 1200);
  const isDirect = activeConversation?.type === "direct";
  const showPanel = !isFloating && isDirect && panelOpen;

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
    ? "flex flex-col h-full bg-white overflow-hidden"
    : "flex flex-col flex-1 min-h-0 h-full w-full bg-white overflow-hidden";

  const showFloatingList = isFloating && floatingView === "list";
  const showFloatingThread = isFloating && floatingView === "thread" && activeConversationId;

  return (
    <>
      <div className={outerClass}>
        <div className="relative flex flex-1 min-h-0">
          {!isFloating && (
            <div className={`w-full md:w-[250px] ${isDirect ? "lg:w-[240px]" : "lg:w-[295px]"} shrink-0 flex-col min-h-0 h-full bg-white border-r border-[#EEEEEE] ${activeConversationId ? 'hidden md:flex' : 'flex'}`}>
              <ConversationSidebar />
            </div>
          )}

          {showFloatingList && (
            <div className="w-full flex flex-col min-h-0">
              <div className="bg-gradient-to-r from-[#A8101B] to-[#8F0E18] text-white px-5 py-4 flex items-center justify-between shrink-0 shadow-md">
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
            <div className={`flex-1 flex-col min-w-0 min-h-0 bg-[#FAFAFA] ${!activeConversationId ? 'hidden md:flex' : 'flex'}`}>
              {activeConversationId ? (
                <>
                  <ChatHeader
                    panelOpen={panelOpen}
                    onTogglePanel={isDirect ? () => setPanelOpen((v) => !v) : undefined}
                  />
                  <MessageList />
                  <MessageComposer fullPage={!showPanel} />
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-[#FAFAFA]">
                  <div className="max-w-sm flex flex-col items-center">
                    <div className="w-16 h-16 rounded-2xl bg-[#A8101B]/10 border border-[#A8101B]/15 flex items-center justify-center mb-5 shadow-xs">
                      <MessageCircle className="w-8 h-8 text-[#A8101B]" />
                    </div>
                    
                    <h2 className="text-lg font-semibold text-slate-900 mb-1.5 tracking-tight">
                      Ampracore Team Chat
                    </h2>
                    
                    <p className="text-[13px] text-slate-500 mb-6 leading-relaxed">
                      Select a conversation from the sidebar or start a new chat with your team.
                    </p>

                    <div className="flex items-center gap-2.5">
                      <Button
                        type="button"
                        onClick={() => setNewChatOpen(true)}
                        className="rounded-full bg-[#A8101B] hover:bg-[#8F0E18] text-white px-5 h-9 text-xs font-semibold shadow-sm gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        New Chat
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setNewGroupOpen(true)}
                        className="rounded-full border-slate-200 bg-white hover:bg-slate-100 text-slate-700 px-5 h-9 text-xs font-semibold gap-1.5"
                      >
                        <Users className="w-3.5 h-3.5" />
                        New Group
                      </Button>
                    </div>

                    <div className="mt-12 flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Lock className="w-3 h-3" />
                      <span>Secure Internal Network</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {showPanel && <ContactPanel onClose={() => setPanelOpen(false)} />}

          {showFloatingThread && (
            <div className="flex-1 flex flex-col min-h-0 w-full h-full">
              <ChatHeader compact onBack={handleBack} onCloseFloating={onCloseFloating} />
              <MessageList />
              <MessageComposer />
            </div>
          )}
        </div>
      </div>

      <ForwardModal />
      <NewGroupModal />
      <NewChatModal open={newChatOpen} onClose={() => setNewChatOpen(false)} />
    </>
  );
};
