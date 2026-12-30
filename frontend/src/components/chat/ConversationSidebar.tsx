import React, { useMemo, useState } from "react";
import { Search, Plus, MessageCircle, Users } from "lucide-react";
import { Button, Dropdown, Flex, Input, Switch, Tag, Typography } from "antd";
import { demoAvailable, isDemoOn, setDemoOn } from "../../api/demo/chatDemo";
import { useChat } from "../../contexts/ChatContext";
import { ConversationListItem } from "./ConversationListItem";
import { SidebarSkeleton } from "./ChatSkeleton";
import { sortConversationsRecent } from "../../lib/chatUtils";

export const ConversationSidebar: React.FC = () => {
  const { conversations, activeConversationId, selectConversation, setNewGroupOpen, setNewChatOpen, loading } =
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

  if (loading) return <SidebarSkeleton />;

  return (
    <div className="w-full h-full flex flex-col min-h-0 bg-white">
      <div className="h-[52px] shrink-0 px-[11px] flex items-center gap-2 border-b border-[var(--tc-divider)]">
          <Input
            allowClear
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            prefix={<Search className="w-[13px] h-[13px] text-[var(--tc-muted)]" />}
            placeholder={
                conversations.find((c) => c.id === activeConversationId)?.type === "direct"
                  ? "Search direct or group..."
                  : "Search jobs, people, or @mentions..."
              }
            aria-label="Search conversations"
            className="flex-1 min-w-0 !h-[29px] !px-2 !bg-[var(--tc-input)] [&_input]:text-ellipsis"
          />

          <Dropdown
            trigger={["click"]}
            placement="bottomRight"
            classNames={{ root: "tc-menu" }}
            menu={{
              items: [
                { key: "chat", label: "New chat", icon: <MessageCircle className="w-3.5 h-3.5" />, onClick: () => setNewChatOpen(true) },
                { key: "group", label: "New group", icon: <Users className="w-3.5 h-3.5" />, onClick: () => setNewGroupOpen(true) },
              ],
            }}
          >
            <Button aria-label="New conversation" title="New conversation" icon={<Plus className="w-[15px] h-[15px]" strokeWidth={1.8} />} />
          </Dropdown>
      </div>

      <div className="h-[42px] shrink-0 px-[11px] flex items-center gap-[7px]" role="group" aria-label="Filter conversations">
        {(["all", "unread", "direct", "group"] as const).map((tab) => (
          <Tag.CheckableTag
            key={tab}
            checked={activeTab === tab}
            onChange={() => setActiveTab(tab)}
            className={`!m-0 !rounded-[14px] !h-[21px] !flex items-center gap-1 capitalize !text-[length:var(--tc-text-small)] !px-2.5 ${
              activeTab === tab
                ? "!bg-[var(--tc-dark)] !text-[var(--tc-surface)] font-semibold"
                : "!bg-[var(--tc-chip)] !text-[var(--tc-muted)] font-medium"
            }`}
          >
            {tab}
            {tab === "unread" && unreadCountTotal > 0 && <span className="ml-1 text-[length:var(--tc-text-meta)]">{unreadCountTotal}</span>}
          </Tag.CheckableTag>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto py-[3px] px-[5px] tc-scroll">
        <span className="sr-only">
          {sectionLabel}: {filtered.length}
        </span>

        {filtered.length === 0 ? (
          <div className="px-3 py-10 text-center text-[length:var(--tc-text-body)] text-slate-400">
            {activeTab === "unread"
              ? "No unread conversations"
              : activeTab === "direct"
                ? "No direct chats"
                : activeTab === "group"
                  ? "No group chats"
                  : "No conversations yet"}
          </div>
        ) : (
          <div key={activeTab} className="tc-fade">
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

      {demoAvailable && (
        <Flex align="center" justify="space-between" className="shrink-0 px-[11px] py-2 border-t border-[var(--tc-divider)]">
          <Typography.Text type="secondary">Demo data</Typography.Text>
          <Switch size="small" checked={isDemoOn()} onChange={setDemoOn} aria-label="Demo data" />
        </Flex>
      )}
    </div>
  );
};
