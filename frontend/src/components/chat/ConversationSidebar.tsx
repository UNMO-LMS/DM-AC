import React, { useMemo, useState } from "react";
import { Search, Plus, MessageCircle, Users, X } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { useChat } from "../../contexts/ChatContext";
import { ConversationListItem } from "./ConversationListItem";
import { sortConversationsRecent } from "../../lib/chatUtils";
import { SegmentedControl } from "../ui/segmented-control";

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
      <div className="p-3.5 border-b border-slate-200/80 space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations…"
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-100/80 border border-transparent text-[13px] text-slate-900 outline-none placeholder:text-slate-400 transition-all focus:bg-white focus:border-slate-300 focus:ring-2 focus:ring-[#A00000]/10"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <Menu.Root>
            <Menu.Trigger
              aria-label="New conversation"
              title="New conversation"
              className="w-9 h-9 shrink-0 rounded-xl border border-slate-200/80 bg-white hover:bg-[#A00000]/5 hover:border-[#A00000]/30 text-[#A00000] flex items-center justify-center transition-colors cursor-pointer outline-none"
            >
              <Plus className="w-4 h-4 stroke-[2.25]" />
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

        <SegmentedControl
          aria-label="Filter conversations"
          value={activeTab}
          onValueChange={setActiveTab}
          tone="dark"
          className="w-full rounded-xl bg-slate-100 border-slate-200/60 [&>button]:flex-1 [&>button]:px-2 [&>button]:h-7 [&>button]:rounded-lg [&>button>span.absolute]:rounded-lg"
          options={[
            { value: "all", label: "All" },
            {
              value: "unread",
              label: "Unread",
              badge: unreadCountTotal > 0 ? unreadCountTotal : undefined,
            },
            { value: "direct", label: "Direct" },
            { value: "group", label: "Group" },
          ]}
        />
      </div>

      <div className="flex-1 overflow-y-auto py-2 px-2.5 custom-scrollbar">
        <div className="px-2 pt-1 pb-2 flex items-center justify-between text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
          <span>{sectionLabel}</span>
          <span>{filtered.length}</span>
        </div>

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
          <div className="space-y-1">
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
