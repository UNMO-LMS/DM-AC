import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Info, MoreVertical, PanelRight, Phone, Pencil, Trash2, UserPlus, X, Search, ImageOff, MessagesSquare } from "lucide-react";
import { Button, Dropdown, Input, Modal, Tooltip } from "antd";
import { useChat } from "../../contexts/ChatContext";
import { formatLastSeen, isUserOnline } from "../../lib/chatUtils";
import { ChatAvatar } from "./ChatAvatar";
import { ConversationAvatar } from "./ConversationAvatar";
import { PresenceLine } from "./PresenceLine";
import { uniquePeople } from "./uniquePeople";
import { SelectionBar } from "./SelectionBar";
import { deleteAllRooms, deleteRoomMedia } from "./bulkDelete";
import toast from "react-hot-toast";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { machineChatService } from "../../api/machineChatService";
import type { ChatUser } from "../../types/chat.types";

interface Props {
  compact?: boolean;
  onBack?: () => void;
  onCloseFloating?: () => void;
  onClose?: () => void;
  panelOpen?: boolean;
  onTogglePanel?: () => void;
  query?: string | null;
  onQueryChange?: (query: string | null) => void;
}

export const ChatHeader: React.FC<Props> = ({ compact, onBack, onCloseFloating, onClose, panelOpen, onTogglePanel, query = null, onQueryChange }) => {
  const navigate = useNavigate();
  const { activeConversation, participants: rawParticipants, updateRoomName, refreshConversations, leaveRoom, allConversations, currentUserId, selectConversation } = useChat();
  const participants = uniquePeople(rawParticipants);
  const [modal, modalHolder] = Modal.useModal();
  const [hovered, setHovered] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [addMembersOpen, setAddMembersOpen] = useState(false);
  const [memberQuery, setMemberQuery] = useState("");
  const [memberResults, setMemberResults] = useState<ChatUser[]>([]);
  const [selectedToAdd, setSelectedToAdd] = useState<number[]>([]);
  const [addingSaving, setAddingSaving] = useState(false);
  const [allUsers, setAllUsers] = useState<ChatUser[]>([]);

  useEffect(() => {
    if (!addMembersOpen) {
      setMemberQuery("");
      setMemberResults([]);
      setSelectedToAdd([]);
      setAllUsers([]);
      return;
    }
    // Preload all users immediately when modal opens
    machineChatService.searchUsers("").then((users) => {
      setAllUsers(users);
      setMemberResults(users);
    });
  }, [addMembersOpen]);

  useEffect(() => {
    if (!addMembersOpen) return;
    const t = setTimeout(() => {
      machineChatService.searchUsers(memberQuery).then((results) => {
        setMemberResults(results);
      });
    }, 150);
    return () => clearTimeout(t);
  }, [memberQuery, addMembersOpen]);

  const toggleAddMember = (id: number) => {
    setSelectedToAdd((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]);
  };

  const handleAddMembers = async () => {
    if (!activeConversation || selectedToAdd.length === 0) return;
    setAddingSaving(true);
    try {
      await machineChatService.addParticipants(activeConversation.id, selectedToAdd);
      await refreshConversations();
      setAddMembersOpen(false);
    } catch {
      // error handled by service
    } finally {
      setAddingSaving(false);
    }
  };

  const openRenameDialog = () => {
    const oldName = activeConversation?.name || activeConversation?.displayName || "";
    setRenameValue(oldName);
    setRenameOpen(true);
  };

  const handleRenameSubmit = async () => {
    const trimmed = renameValue.trim();
    const oldName = activeConversation?.name || activeConversation?.displayName || "";
    if (!activeConversation || !trimmed || trimmed === oldName) {
      setRenameOpen(false);
      return;
    }
    setRenaming(true);
    try {
      await updateRoomName(activeConversation.id, trimmed);
      setRenameOpen(false);
    } finally {
      setRenaming(false);
    }
  };

  const confirmDelete = (title: string, content: string, okText: string, onOk: () => unknown) => {
    void modal.confirm({
      title,
      content,
      okText,
      className: "tc-confirm",
      okButtonProps: { danger: true, type: "primary" },
      onOk,
      getContainer: onCloseFloating ? false : undefined,
    });
  };

  const removeMedia = async (roomId: string) => {
    try {
      const count = await deleteRoomMedia(roomId, currentUserId);
      toast.success(count ? `Media removed from ${count} message${count === 1 ? "" : "s"}` : "No media in this chat");
    } catch {
      toast.error("Could not delete all media. Please try again.");
    }
  };

  const removeAll = async () => {
    const failed = await deleteAllRooms(allConversations.map((c) => c.id));
    void selectConversation(null);
    await refreshConversations();
    if (failed) toast.error(`${failed} chat${failed === 1 ? "" : "s"} could not be deleted`);
    else toast.success("All chats deleted");
  };

  const glyph = { className: "w-[15px] h-[15px]", strokeWidth: 1.8 };
  const action = (label: string, icon: React.ReactNode, onClick?: () => void, disabled?: boolean) => (
    <Tooltip title={label}>
      <Button type="text" size="small" aria-label={label} icon={icon} onClick={onClick} disabled={disabled} />
    </Tooltip>
  );

  if (!activeConversation) {
    return (
      <div className="flex items-center justify-between gap-3 px-4 py-3 bg-white border-b border-[var(--tc-divider)] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {compact && onBack && (
            <button type="button" onClick={onBack} className="text-[length:var(--tc-text-title)] font-semibold text-[var(--tc-primary)] shrink-0">
              Back
            </button>
          )}
          <span className="text-[length:var(--tc-text-title)] font-semibold text-[var(--tc-heading)]">Loading Conversation...</span>
        </div>
      </div>
    );
  }

  const other = activeConversation.otherParticipants[0];
  const isGroup = activeConversation.type === "group";
  const members = uniquePeople(activeConversation.otherParticipants);
  const presenceText = isGroup
    ? `${members.length + 1} members`
    : isUserOnline(other?.lastSeenAt)
      ? "Online"
      : formatLastSeen(other?.lastSeenAt);
  const subtitle = isGroup
    ? [...members.map((p) => p.fullName.split(" ")[0]), "You"].join(", ")
    : presenceText;

  return (
    <>
    <div className="tc-header relative h-[52px] flex items-center justify-between gap-3 px-3 lg:px-[18px] shrink-0">
      <SelectionBar floating={!!onCloseFloating} />
      {onBack && (
        <button type="button" onClick={onBack} className="text-[length:var(--tc-text-title)] font-bold text-[var(--tc-primary)] shrink-0 mr-1 px-2.5 py-1 bg-red-50 hover:bg-red-100 rounded-lg border border-red-100 transition-colors">
          Back
        </button>
      )}
      <div
        className="flex items-center gap-2.5 min-w-0 cursor-pointer relative"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <ConversationAvatar conversation={activeConversation} size={isGroup ? 34 : 32} />
        <div className="min-w-0 flex flex-col gap-0.5">
          <div className="text-[length:var(--tc-text-title)] leading-[17px] font-bold tracking-[-0.2px] text-[var(--tc-heading)] truncate">
            {activeConversation.displayName}
          </div>
          <div className={`text-[length:var(--tc-text-small)] leading-[13px] truncate ${!isGroup && presenceText === "Online" ? "text-[var(--tc-online)]" : "text-[var(--tc-muted)]"}`} title={presenceText}>
            <PresenceLine conversationId={activeConversation.id} group={isGroup} text={subtitle} />
          </div>
        </div>

        {/* Hover members dropdown list (Only for Group conversations) */}
        {hovered && isGroup && participants && participants.length > 0 && (
          <div className="tc-pop absolute top-[100%] left-0 pt-2 z-[999]">
            <div className="w-64 bg-white border border-[var(--tc-divider)] rounded-2xl shadow-[0_10px_25px_-5px_rgba(0,0,0,0.1),0_8px_10px_-6px_rgba(0,0,0,0.1)] p-3.5 max-h-[290px] overflow-y-auto">
              <p className="text-[length:var(--tc-text-small)] font-bold text-[var(--tc-muted)] tracking-wider mb-2 px-1 select-none">
                MEMBERS ({participants.length})
              </p>
              <div className="divide-y divide-[var(--tc-divider)]">
                {participants.map((p) => (
                  <div
                    key={p.userId}
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/employees/${p.userId}`);
                    }}
                    className="flex items-center gap-2.5 px-2 py-1.5 hover:bg-[var(--tc-hover)] rounded-lg transition-colors cursor-pointer"
                  >
                    <EmployeeAvatar
                      name={p.fullName}
                      avatarUrl={p.profileImage}
                      avatarPresetId={p.avatarPresetId}
                      size="xs"
                      className="shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[length:var(--tc-text-body)] font-semibold text-[var(--tc-heading)] truncate">{p.fullName}</p>
                      <p className="text-[length:var(--tc-text-small)] text-[var(--tc-muted)] capitalize truncate">{p.role || "member"}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-[3px] shrink-0">
        {onQueryChange && query !== null && (
          <Input
            autoFocus
            allowClear
            size="small"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && onQueryChange(null)}
            placeholder="Search in this chat"
            aria-label="Search in this chat"
            className="!w-32 lg:!w-48"
          />
        )}
        {!isGroup && action("Voice calls are not available yet", <Phone {...glyph} />, undefined, true)}
        {onQueryChange && action("Search messages", <Search {...glyph} />, () => onQueryChange(query === null ? "" : null))}
        {isGroup && action("Add members", <UserPlus {...glyph} />, () => setAddMembersOpen(true))}
        {isGroup && action("Conversation information", <Info {...glyph} />, () => setHovered((v) => !v))}
        {onTogglePanel && action(panelOpen ? "Hide contact panel" : "Show contact panel", <PanelRight {...glyph} />, onTogglePanel)}
        <Dropdown
          trigger={["click"]}
          placement="bottomRight"
          classNames={{ root: "tc-menu" }}
          menu={{
            items: [
              ...(isGroup
                ? [{ key: "rename", label: "Rename Group", icon: <Pencil className="w-3.5 h-3.5" />, onClick: openRenameDialog }]
                : []),
              ...(isGroup ? [{ type: "divider" as const }] : []),
              {
                key: "media",
                label: "Delete Media",
                icon: <ImageOff className="w-3.5 h-3.5" />,
                onClick: () =>
                  confirmDelete(
                    "Delete all media in this chat?",
                    "Photos, files and voice messages (with their captions) will be hidden for you on this browser. Others can still see them.",
                    "Delete Media",
                    () => removeMedia(activeConversation.id),
                  ),
              },
              {
                key: "leave",
                danger: true,
                label: isGroup ? "Leave Group" : "Delete Chat",
                icon: <Trash2 className="w-3.5 h-3.5" />,
                onClick: () =>
                  confirmDelete(
                    isGroup ? "Leave this group?" : "Delete this chat?",
                    isGroup ? "You will stop receiving its messages." : "It will be removed from your chat list.",
                    isGroup ? "Leave" : "Delete",
                    () => leaveRoom(activeConversation.id),
                  ),
              },
              { type: "divider" as const },
              {
                key: "delete-all",
                danger: true,
                label: "Delete All Chats",
                icon: <MessagesSquare className="w-3.5 h-3.5" />,
                onClick: () =>
                  confirmDelete(
                    `Delete all ${allConversations.length} chats?`,
                    "Every direct chat will be removed and you will leave every group. This cannot be undone.",
                    "Delete All",
                    removeAll,
                  ),
              },
            ],
          }}
        >
          <Button type="text" size="small" aria-label="Conversation options" icon={<MoreVertical {...glyph} />} />
        </Dropdown>
        {(onCloseFloating || onClose) && action("Close chat", <X {...glyph} />, onCloseFloating ?? onClose)}
      </div>
    </div>
    {modalHolder}

    <Modal
      open={renameOpen}
      title="Rename Group"
      okText="Save"
      confirmLoading={renaming}
      okButtonProps={{ disabled: !renameValue.trim() }}
      onOk={() => void handleRenameSubmit()}
      onCancel={() => setRenameOpen(false)}
      getContainer={onCloseFloating ? false : undefined}
      width={onCloseFloating ? 320 : 360}
    >
      <Input
        autoFocus
        value={renameValue}
        onChange={(e) => setRenameValue(e.target.value)}
        onPressEnter={() => void handleRenameSubmit()}
        placeholder="Group name..."
      />
    </Modal>

    {/* Add Members Modal */}
    {(() => {
      const currentMemberIds = new Set((participants ?? []).map((p) => p.userId));
      const displayList = memberResults.length > 0 || memberQuery ? memberResults : allUsers;
      const currentMembers = displayList.filter((u) => currentMemberIds.has(u.id));
      const nonMembers = displayList.filter((u) => !currentMemberIds.has(u.id));

      return (
        <Modal
          open={addMembersOpen}
          title="Add Members"
          width={onCloseFloating ? 340 : 440}
          okText={`Add ${selectedToAdd.length || ""} Member${selectedToAdd.length !== 1 ? "s" : ""}`}
          confirmLoading={addingSaving}
          okButtonProps={{ disabled: selectedToAdd.length === 0 }}
          onOk={() => void handleAddMembers()}
          onCancel={() => setAddMembersOpen(false)}
          getContainer={onCloseFloating ? false : undefined}
        >
          <Input
            autoFocus
            allowClear
            prefix={<Search className="w-3.5 h-3.5" />}
            value={memberQuery}
            onChange={(e) => setMemberQuery(e.target.value)}
            placeholder="Search people..."
            className="!mb-2"
          />
            <div className="max-h-[45vh] overflow-y-auto">
              {/* Current group members */}
              {currentMembers.length > 0 && (
                <div className="mb-1">
                  <p className="text-[length:var(--tc-text-small)] font-bold text-[var(--tc-muted)] tracking-wider px-3 py-1.5 uppercase">
                    Already in group ({currentMembers.length})
                  </p>
                  {currentMembers.map((u) => (
                    <div
                      key={u.id}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-xl opacity-60 cursor-default"
                    >
                      <ChatAvatar name={u.fullName} src={u.profileImage} avatarPresetId={(u as any).avatarPresetId} size="sm" />
                      <div className="text-left flex-1">
                        <div className="text-[length:var(--tc-text-title)] font-medium">{u.fullName}</div>
                        {u.role && <div className="text-[length:var(--tc-text-body)] text-[var(--tc-muted)] capitalize">{u.role}</div>}
                      </div>
                      <span className="text-[length:var(--tc-text-small)] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">Member</span>
                    </div>
                  ))}
                </div>
              )}
              {/* Non-members to add */}
              {nonMembers.length > 0 && (
                <div>
                  {currentMembers.length > 0 && (
                    <p className="text-[length:var(--tc-text-small)] font-bold text-[var(--tc-muted)] tracking-wider px-3 py-1.5 uppercase">
                      Add to group ({nonMembers.length})
                    </p>
                  )}
                  {nonMembers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => toggleAddMember(u.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl ${
                        selectedToAdd.includes(u.id) ? "bg-[var(--tc-primary-soft)]" : "hover:bg-[var(--tc-chip)]"
                      }`}
                    >
                      <ChatAvatar name={u.fullName} src={u.profileImage} avatarPresetId={(u as any).avatarPresetId} size="sm" />
                      <div className="text-left flex-1">
                        <div className="text-[length:var(--tc-text-title)] font-medium">{u.fullName}</div>
                        {u.role && <div className="text-[length:var(--tc-text-body)] text-[var(--tc-muted)] capitalize">{u.role}</div>}
                      </div>
                      {selectedToAdd.includes(u.id) && (
                        <span className="text-[var(--tc-primary)] text-[length:var(--tc-text-body)] font-bold">&#10003;</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
              {displayList.length === 0 && (
                <p className="text-[length:var(--tc-text-title)] text-[var(--tc-muted)] text-center py-6">No results found</p>
              )}
            </div>
        </Modal>
      );
    })()}
    </>
  );
};
