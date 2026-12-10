import React, { useState, useEffect } from "react";
import { MessageCircle } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { ChatHeader } from "./ChatHeader";
import { ConversationSidebar } from "./ConversationSidebar";
import { ForwardModal } from "./ForwardModal";
import { MessageComposer } from "./MessageComposer";
import { MessageList } from "./MessageList";
import { NewChatModal, NewGroupModal } from "./NewGroupModal";
import ampracoreLogo from "../../assets/ampra-white.png";

interface Props {
  mode: "full" | "floating";
  onCloseFloating?: () => void;
  initialFloatingView?: "list" | "thread";
}

export const ChatShell: React.FC<Props> = ({ mode, onCloseFloating, initialFloatingView = "list" }) => {
  const { activeConversationId, selectConversation, newChatOpen, setNewChatOpen, setNewGroupOpen } = useChat();
  const [floatingView, setFloatingView] = useState<"list" | "thread">(initialFloatingView);

  const isFloating = mode === "floating";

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
    : "flex flex-col flex-1 min-h-0 h-full w-full max-w-[1500px] mx-auto bg-white rounded-[24px] shadow-[0_1px_3px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)] overflow-hidden border border-[#EEEEEF]";

  const showFloatingList = isFloating && floatingView === "list";
  const showFloatingThread = isFloating && floatingView === "thread" && activeConversationId;

  return (
    <>
      <div className={outerClass}>
        <div className="flex flex-1 min-h-0">
          {!isFloating && (
            <div className={`w-full md:w-[320px] shrink-0 flex-col min-h-0 h-full bg-white border-r border-[#EEEEEF] ${activeConversationId ? 'hidden md:flex' : 'flex'}`}>
              <ConversationSidebar />
            </div>
          )}

          {showFloatingList && (
            <div className="w-full flex flex-col min-h-0">
              <div className="bg-gradient-to-r from-[#A00000] to-[#800000] text-white px-5 py-4 flex items-center justify-between shrink-0 shadow-md">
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
            <div className={`flex-1 flex-col min-w-0 min-h-0 bg-[#F7F7F8] ${!activeConversationId ? 'hidden md:flex' : 'flex'}`}>
              {activeConversationId ? (
                <>
                  <ChatHeader />
                  <MessageList />
                  <MessageComposer />
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-[#F8F9FA] border-l border-[#EEEEEF]">
                  <div className="max-w-md flex flex-col items-center">
                    <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-[#A00000]/10 to-[#800000]/5 flex items-center justify-center mb-6 shadow-inner animate-pulse">
                      <MessageCircle className="w-10 h-10 text-[#A00000]" />
                    </div>
                    
                    <h2 className="text-xl font-bold text-[#1A1A1A] mb-2 tracking-tight">
                      Ampracore Team Chat
                    </h2>
                    
                    <p className="text-[13px] text-[#667781] max-w-sm mb-6 leading-relaxed">
                      Send and receive messages with your team. Select an existing conversation from the sidebar or start a new connection.
                    </p>

                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setNewChatOpen(true)}
                        className="px-5 py-2 rounded-full bg-[#00a884] text-white font-semibold text-xs hover:bg-[#008069] shadow-md transition-all active:scale-95"
                      >
                        New Chat
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewGroupOpen(true)}
                        className="px-5 py-2 rounded-full bg-[#1c1c1e] text-white font-semibold text-xs hover:bg-[#2c2c2e] shadow-md transition-all active:scale-95"
                      >
                        New Group
                      </button>
                    </div>

                    <div className="mt-16 flex items-center gap-1.5 text-[11px] text-[#8696A0]">
                      <span>🔒</span>
                      <span>Secure Internal Network</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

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
