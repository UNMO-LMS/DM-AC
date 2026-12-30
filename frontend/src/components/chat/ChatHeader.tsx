import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Info, MoreVertical, PanelRight, Phone, Pencil, Trash2, UserPlus, X, Search } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { Dialog } from "@base-ui/react/dialog";
import { useChat } from "../../contexts/ChatContext";
import { formatLastSeen, isUserOnline } from "../../lib/chatUtils";
import { ChatAvatar } from "./ChatAvatar";
import { ConversationAvatar } from "./ConversationAvatar";
import { uniquePeople } from "./uniquePeople";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { machineChatService } from "../../api/machineChatService";
import type { ChatUser } from "../../types/chat.types";

interface Props {
  compact?: boolean;
  onBack?: () => void;
  onCloseFloating?: () => void;
  panelOpen?: boolean;
  onTogglePanel?: () => void;
}

export const ChatHeader: React.FC<Props> = ({ compact, onBack, onCloseFloating, panelOpen, onTogglePanel }) => {
  const navigate = useNavigate();
  const { activeConversation, participants: rawParticipants, updateRoomName, refreshConversations, leaveRoom } = useChat();
  const participants = uniquePeople(rawParticipants);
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

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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

  if (!activeConversation) {
    return (
      <div className="flex items-center justify-between gap-3 px-4 py-3 bg-white border-b border-[#EEEEEF] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {compact && onBack && (
            <button type="button" onClick={onBack} className="text-sm font-semibold text-[#A00000] shrink-0">
              Back
            </button>
          )}
          <span className="text-sm font-semibold text-[#1A1A1A]">Loading Conversation...</span>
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
    <div className="h-[52px] flex items-center justify-between gap-3 px-3 lg:px-[18px] bg-white border-b border-[#EAECEF] shrink-0 relative">
      {onBack && (
        <button type="button" onClick={onBack} className="text-sm font-bold text-[#A00000] shrink-0 mr-1 px-2.5 py-1 bg-red-50 hover:bg-red-100 rounded-lg border border-red-100 transition-colors">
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
          <div className="text-[13px] leading-[17px] font-bold tracking-[-0.2px] text-[#20242D] truncate">
            {activeConversation.displayName}
          </div>
          <div className={`text-[9.5px] leading-[13px] truncate ${!isGroup && presenceText === "Online" ? "text-[#32965B]" : "text-[#777E89]"}`} title={presenceText}>
            {subtitle}
          </div>
        </div>

        {/* Hover members dropdown list (Only for Group conversations) */}
        {hovered && isGroup && participants && participants.length > 0 && (
          <div className="absolute top-[100%] left-0 pt-2 z-[999]">
            <div className="w-64 bg-white border border-[#EEEEEF] rounded-2xl shadow-[0_10px_25px_-5px_rgba(0,0,0,0.1),0_8px_10px_-6px_rgba(0,0,0,0.1)] p-3.5 max-h-[290px] overflow-y-auto">
              <p className="text-[10px] font-bold text-[#6B7280] tracking-wider mb-2 px-1 select-none">
                MEMBERS ({participants.length})
              </p>
              <div className="space-y-1">
                {participants.map((p) => (
                  <div
                    key={p.userId}
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/employees/${p.userId}`);
                    }}
                    className="flex items-center gap-2.5 px-2 py-1.5 hover:bg-[#F7F7F8] rounded-xl transition-colors cursor-pointer"
                  >
                    <EmployeeAvatar
                      name={p.fullName}
                      avatarUrl={p.profileImage}
                      avatarPresetId={p.avatarPresetId}
                      size="xs"
                      className="shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-gray-800 truncate">{p.fullName}</p>
                      <p className="text-[10px] text-gray-500 capitalize truncate">{p.role || "member"}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-[3px] shrink-0">
        {!isGroup && (
          <>
            {[
              { Icon: Phone, label: "Calls are not available yet" },
              { Icon: Search, label: "Search in chat is not available yet" },
            ].map(({ Icon, label }) => (
              <button
                key={label}
                type="button"
                disabled
                title={label}
                aria-label={label}
                className="w-7 h-7 flex items-center justify-center text-[#586273] opacity-40 cursor-not-allowed"
              >
                <Icon className="w-[15px] h-[15px]" strokeWidth={1.8} />
              </button>
            ))}
            {onTogglePanel && (
              <button
                type="button"
                onClick={onTogglePanel}
                aria-pressed={panelOpen}
                title="Contact information"
                aria-label="Contact information"
                className={`w-7 h-7 rounded-[7px] flex items-center justify-center text-[#586273] hover:bg-[#F3F4F6] ${panelOpen ? "bg-[#F3F4F6]" : ""}`}
              >
                <PanelRight className="w-[15px] h-[15px]" strokeWidth={1.8} />
              </button>
            )}
          </>
        )}
        {isGroup && (
          <button
            type="button"
            onClick={() => setAddMembersOpen(true)}
            className="w-7 h-7 rounded-[7px] flex items-center justify-center text-[#657080] hover:bg-[#F3F4F6] hover:text-[#202633] transition-colors duration-150"
            title="Add members"
          >
            <UserPlus className="w-[15px] h-[15px]" strokeWidth={1.8} />
          </button>
        )}
        {isGroup && (
          <button
            type="button"
            onClick={() => setHovered((v) => !v)}
            aria-pressed={hovered}
            title="Conversation information"
            className="w-7 h-7 rounded-[7px] flex items-center justify-center text-[#657080] hover:bg-[#F3F4F6] hover:text-[#202633] transition-colors duration-150"
          >
            <Info className="w-[15px] h-[15px]" strokeWidth={1.8} />
          </button>
        )}
        <Menu.Root>
          <Menu.Trigger
            aria-label="Conversation options"
            className="w-7 h-7 rounded-[7px] flex items-center justify-center text-[#657080] hover:bg-[#F3F4F6] hover:text-[#202633] transition-colors duration-150 cursor-pointer outline-none"
          >
            <MoreVertical className="w-[15px] h-[15px]" strokeWidth={1.8} />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner align="end" sideOffset={6} className="z-[80]">
              <Menu.Popup className="w-44 bg-white rounded-xl shadow-lg border border-slate-200/80 py-1 text-xs outline-none">
                {isGroup && (
                  <Menu.Item
                    onClick={openRenameDialog}
                    className="w-full px-3 py-2 text-left data-[highlighted]:bg-slate-100 text-slate-700 font-medium flex items-center gap-2 cursor-pointer outline-none"
                  >
                    <Pencil className="w-3.5 h-3.5 text-slate-500" />
                    Rename Group
                  </Menu.Item>
                )}
                <Menu.Item
                  onClick={async () => {
                    if (window.confirm(isGroup ? "Are you sure you want to leave this group?" : "Are you sure you want to delete this chat?")) {
                      await leaveRoom(activeConversation.id);
                    }
                  }}
                  className="w-full px-3 py-2 text-left data-[highlighted]:bg-red-50 text-[#A00000] font-medium flex items-center gap-2 cursor-pointer outline-none"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {isGroup ? "Leave Group" : "Delete Chat"}
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
        {onCloseFloating && (
          <button
            type="button"
            onClick={onCloseFloating}
            className="w-7 h-7 rounded-[7px] flex items-center justify-center text-[#657080] hover:bg-[#F3F4F6] hover:text-[#202633] transition-colors duration-150"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>

    <Dialog.Root open={renameOpen} onOpenChange={setRenameOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[200] bg-black/40 backdrop-blur-[1px]" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-[201] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-5 shadow-xl border border-slate-200/80 outline-none">
          <Dialog.Title className="text-base font-semibold text-slate-900">
            Rename Group
          </Dialog.Title>
          <Dialog.Description className="text-xs text-slate-500 mt-1">
            Update the display name for this group conversation.
          </Dialog.Description>
          <form onSubmit={handleRenameSubmit} className="mt-4 space-y-4">
            <input
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              placeholder="Group name..."
              autoFocus
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 outline-none focus:bg-white focus:border-[#A00000]/40 focus:ring-2 focus:ring-[#A00000]/10"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!renameValue.trim() || renaming}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#A00000] text-white hover:bg-[#8A0000] disabled:bg-slate-200 disabled:text-slate-400 transition-colors"
              >
                {renaming ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>

    {/* Add Members Modal */}
    {addMembersOpen && (() => {
      const currentMemberIds = new Set((participants ?? []).map((p) => p.userId));
      const displayList = memberResults.length > 0 || memberQuery ? memberResults : allUsers;
      const currentMembers = displayList.filter((u) => currentMemberIds.has(u.id));
      const nonMembers = displayList.filter((u) => !currentMemberIds.has(u.id));

      return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-[24px] shadow-[0_12px_32px_rgba(0,0,0,0.16)] w-full max-w-md max-h-[75vh] flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-[#EEEEEF]">
              <h3 className="font-semibold text-[#1A1A1A]">Add Members</h3>
              <button type="button" onClick={() => setAddMembersOpen(false)} className="text-[#6B7280]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 border-b border-[#EEEEEF]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6B7280]" />
                <input
                  value={memberQuery}
                  onChange={(e) => setMemberQuery(e.target.value)}
                  placeholder="Search people..."
                  autoFocus
                  className="w-full pl-9 pr-3 py-2 rounded-full bg-[#F7F7F8] text-sm outline-none"
                />
              </div>
              {selectedToAdd.length > 0 && (
                <p className="text-xs text-[#6B7280] mt-2">{selectedToAdd.length} selected to add</p>
              )}
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {/* Current group members */}
              {currentMembers.length > 0 && (
                <div className="mb-1">
                  <p className="text-[10px] font-bold text-[#6B7280] tracking-wider px-3 py-1.5 uppercase">
                    Already in group ({currentMembers.length})
                  </p>
                  {currentMembers.map((u) => (
                    <div
                      key={u.id}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-xl opacity-60 cursor-default"
                    >
                      <ChatAvatar name={u.fullName} src={u.profileImage} avatarPresetId={(u as any).avatarPresetId} size="sm" />
                      <div className="text-left flex-1">
                        <div className="text-sm font-medium">{u.fullName}</div>
                        {u.role && <div className="text-xs text-[#6B7280] capitalize">{u.role}</div>}
                      </div>
                      <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">Member</span>
                    </div>
                  ))}
                </div>
              )}
              {/* Non-members to add */}
              {nonMembers.length > 0 && (
                <div>
                  {currentMembers.length > 0 && (
                    <p className="text-[10px] font-bold text-[#6B7280] tracking-wider px-3 py-1.5 uppercase">
                      Add to group ({nonMembers.length})
                    </p>
                  )}
                  {nonMembers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => toggleAddMember(u.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl ${
                        selectedToAdd.includes(u.id) ? "bg-[#FCEAEA]" : "hover:bg-[#F7F7F8]"
                      }`}
                    >
                      <ChatAvatar name={u.fullName} src={u.profileImage} avatarPresetId={(u as any).avatarPresetId} size="sm" />
                      <div className="text-left flex-1">
                        <div className="text-sm font-medium">{u.fullName}</div>
                        {u.role && <div className="text-xs text-[#6B7280] capitalize">{u.role}</div>}
                      </div>
                      {selectedToAdd.includes(u.id) && (
                        <span className="text-[#A00000] text-xs font-bold">&#10003;</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
              {displayList.length === 0 && (
                <p className="text-sm text-[#6B7280] text-center py-6">No results found</p>
              )}
            </div>
            <div className="p-4 border-t border-[#EEEEEF]">
              <button
                type="button"
                disabled={selectedToAdd.length === 0 || addingSaving}
                onClick={handleAddMembers}
                className="w-full py-2.5 rounded-full bg-[#A00000] text-white font-semibold text-sm hover:bg-[#8A0000] disabled:bg-[#E8E8EA] disabled:cursor-not-allowed"
              >
                {addingSaving ? "Adding..." : `Add ${selectedToAdd.length > 0 ? selectedToAdd.length : ""} Member${selectedToAdd.length !== 1 ? "s" : ""}`}
              </button>
            </div>
          </div>
        </div>
      );
    })()}
    </>
  );
};
