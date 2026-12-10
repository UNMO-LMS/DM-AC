import React, { useState } from "react";
import { Search, X } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { ConversationListItem } from "./ConversationListItem";

export const ForwardModal: React.FC = () => {
  const { forwardModalMessageId, setForwardModalMessageId, allConversations, forwardMessage } = useChat();
  const [search, setSearch] = useState("");

  if (!forwardModalMessageId) return null;

  const filtered = allConversations.filter((c) =>
    c.displayName.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-[24px] shadow-[0_12px_32px_rgba(0,0,0,0.16)] w-full max-w-md max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-[#EEEEEF]">
          <h3 className="font-semibold text-[#1A1A1A]">Forward message</h3>
          <button type="button" onClick={() => setForwardModalMessageId(null)} className="text-[#6B7280]">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 border-b border-[#EEEEEF]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6B7280]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations…"
              className="w-full pl-9 pr-3 py-2 rounded-full bg-[#F7F7F8] text-sm outline-none"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {filtered.map((c) => (
            <ConversationListItem
              key={c.id}
              conversation={c}
              onClick={() => forwardMessage(forwardModalMessageId, c.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
