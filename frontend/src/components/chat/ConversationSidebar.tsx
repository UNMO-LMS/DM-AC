import React, { useMemo, useState } from "react";
import { Search, Plus, MessageCircle, Users, X } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { useChat } from "../../contexts/ChatContext";
import { ConversationListItem } from "./ConversationListItem";
import { sortConversationsRecent } from "../../lib/chatUtils";

export const ConversationSidebar: React.FC = () => {
  const { conversations, activeConversationId, selectConversation, setNewGroupOpen, setNewChatOpen } =
    useChat();
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<"all" | "unread" | "direct" | "group">("all");

  const unreadCountTotal = useMemo(
    () => conversations.filter((c) => c.unreadCount > 0).length,
    [conversations]
  );

  // Single WhatsApp-style list: whatever got the newest message floats to the top,
  // whether it's a direct chat or a group.
  const filtered = useMemo(() => {
    let list = conversations;

    if (activeTab === "unread") {
      list = list.filter((c) => c.unreadCount > 0);
    } else if (activeTab === "direct") {
      list = list.filter((c) => c.type === "direct");
    } else if (activeTab === "group") {
      list = list.filter((c) => c.type === "group");
    }

    const q = search.toLowerCase().trim();
    if (q) {
      list = list.filter(
        (c) =>
          c.displayName.toLowerCase().includes(q) ||
          (c.lastMessage?.body || "").toLowerCase().includes(q)
      );
    }

    return sortConversationsRecent(list);
  }, [conversations, search, activeTab]);

  const sectionLabel =
    activeTab === "all"
      ? "Recent conversations"
      : activeTab === "unread"
        ? "Unread"
        : activeTab === "direct"
          ? "Direct"
          : "Groups";

  return (
    <div className="w-full h-full flex flex-col min-h-0 bg-white">
      <div className="h-[52px] shrink-0 px-[11px] flex items-center gap-2 border-b border-[#F0F0F0]">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-[13px] h-[13px] text-[#657080] pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                conversations.find((c) => c.id === activeConversationId)?.type === "direct"
                  ? "Search direct or group..."
                  : "Search jobs, people, or @mentions..."
              }
              aria-label="Search conversations"
              className={`w-full h-[29px] pl-[29px] text-ellipsis ${search ? "pr-7" : "pr-2"} rounded-lg bg-[#F5F6F8] border border-[#E9EBEF] text-[11px] text-[#374151] outline-none transition-colors focus:bg-white focus:border-[#D6DCE5]`}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#374151]"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <Menu.Root>
            <Menu.Trigger
              aria-label="New conversation"
              title="New conversation"
              className="w-[29px] h-[29px] shrink-0 rounded-[7px] border border-[#E5E7EB] bg-white hover:bg-[#F5F6F8] text-[#525B68] flex items-center justify-center transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#A8101B]/30"
            >
              <Plus className="w-4 h-4" strokeWidth={1.8} />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner align="end" sideOffset={6} className="z-[80]">
                <Menu.Popup className="w-40 bg-white rounded-xl shadow-lg border border-slate-200/80 py-1 outline-none">
                  <Menu.Item
                    onClick={() => setNewChatOpen(true)}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 data-[highlighted]:bg-slate-100 data-[highlighted]:text-[#A00000] flex items-center gap-2 cursor-pointer outline-none"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[#A00000]" />
                    New chat
                  </Menu.Item>
                  <Menu.Item
                    onClick={() => setNewGroupOpen(true)}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 data-[highlighted]:bg-slate-100 data-[highlighted]:text-[#A00000] flex items-center gap-2 cursor-pointer outline-none"
                  >
                    <Users className="w-3.5 h-3.5 text-[#A00000]" />
                    New group
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
      </div>

      <div className="h-[42px] shrink-0 px-[11px] flex items-center gap-[7px]" role="group" aria-label="Filter conversations">
        {(["all", "unread", "direct", "group"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            aria-pressed={activeTab === tab}
            onClick={() => setActiveTab(tab)}
            className={`h-[21px] rounded-[14px] text-[10px] capitalize flex items-center gap-1 transition-colors duration-150 ${
              activeTab === tab
                ? "bg-[#171D2B] text-white font-semibold px-3"
                : "bg-[#F5F6F8] text-[#525B68] font-medium px-2.5 hover:bg-[#ECEEF1]"
            }`}
          >
            {tab}
            {tab === "unread" && unreadCountTotal > 0 && <span className="text-[9px]">{unreadCountTotal}</span>}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto py-[3px] px-[5px] tc-scroll">
        <span className="sr-only">
          {sectionLabel}: {filtered.length}
        </span>

        {filtered.length === 0 ? (
          <div className="px-3 py-10 text-center text-xs text-slate-400">
            {activeTab === "unread"
              ? "No unread conversations"
              : activeTab === "direct"
                ? "No direct chats"
                : activeTab === "group"
                  ? "No group chats"
                  : "No conversations yet"}
          </div>
        ) : (
          <div>
            {filtered.map((c) => (
              <ConversationListItem
                key={c.id}
                conversation={c}
                active={c.id === activeConversationId}
                onClick={() => selectConversation(c.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
