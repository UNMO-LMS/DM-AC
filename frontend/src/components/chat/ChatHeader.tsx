import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { MoreVertical, UserPlus, X, Search } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { formatLastSeen, isUserOnline } from "../../lib/chatUtils";
import { ChatAvatar } from "./ChatAvatar";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { machineChatService } from "../../api/machineChatService";
import type { ChatUser } from "../../types/chat.types";

interface Props {
  compact?: boolean;
  onBack?: () => void;
  onCloseFloating?: () => void;
}

export const ChatHeader: React.FC<Props> = ({ compact, onBack, onCloseFloating }) => {
  const navigate = useNavigate();
  const { activeConversation, participants, updateRoomName, refreshConversations, leaveRoom } = useChat();
  const [menuOpen, setMenuOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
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

  const handleRenameGroup = async () => {
    setMenuOpen(false);
    const oldName = activeConversation?.name || activeConversation?.displayName || "";
    const newName = prompt("Edit group name:", oldName);
    if (newName !== null && newName.trim() && newName.trim() !== oldName) {
      await updateRoomName(activeConversation!.id, newName.trim());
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
  const presenceText = isGroup
    ? `${activeConversation.otherParticipants.length + 1} members`
    : isUserOnline(other?.lastSeenAt)
      ? "Active now"
      : formatLastSeen(other?.lastSeenAt);

  return (
    <>
    <div className="flex items-center justify-between gap-3 px-4 py-3 bg-white border-b border-[#EEEEEF] shrink-0 relative">
      {onBack && (
        <button type="button" onClick={onBack} className="text-sm font-bold text-[#A00000] shrink-0 mr-1 px-2.5 py-1 bg-red-50 hover:bg-red-100 rounded-lg border border-red-100 transition-colors">
          Back
        </button>
      )}
      <div
        className="flex items-center gap-3 min-w-0 cursor-pointer relative"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <ChatAvatar
          name={activeConversation.displayName}
          src={other?.profileImage}
          avatarPresetId={(other as any)?.avatarPresetId}
          size="md"
          showPresence={!isGroup}
          lastSeenAt={other?.lastSeenAt}
          isGroup={isGroup}
          groupMembers={activeConversation.otherParticipants}
        />
        <div className="min-w-0">
          <div className="text-base font-semibold text-[#1A1A1A] truncate">
            {activeConversation.displayName}
          </div>
          <div className="text-xs text-[#6B7280]">{presenceText}</div>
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

      <div className="flex items-center gap-1 shrink-0">
        {isGroup && (
          <button
            type="button"
            onClick={() => { setAddMembersOpen(true); setMenuOpen(false); }}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#6B7280] hover:bg-[#F7F7F8]"
            title="Add members"
          >
            <UserPlus className="w-5 h-5" />
          </button>
        )}
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#6B7280] hover:bg-[#F7F7F8]"
          >
            <MoreVertical className="w-5 h-5" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-full mt-1 w-44 bg-white rounded-xl shadow-[0_4px_16px_rgba(0,0,0,0.12)] border border-[#EEEEEF] py-1 z-50 text-sm">
              {isGroup && (
                <button
                  type="button"
                  onClick={handleRenameGroup}
                  className="w-full px-3 py-2 text-left hover:bg-[#F7F7F8] text-[#1A1A1A] font-medium"
                >
                  Rename Group
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  setMenuOpen(false);
                  if (window.confirm(isGroup ? "Are you sure you want to leave this group?" : "Are you sure you want to delete this chat?")) {
                    await leaveRoom(activeConversation.id);
                  }
                }}
                className="w-full px-3 py-2 text-left hover:bg-[#FCEAEA] text-[#A00000] font-medium"
              >
                {isGroup ? "Leave Group" : "Delete Chat"}
              </button>
            </div>
          )}
        </div>
        {onCloseFloating && (
          <button
            type="button"
            onClick={onCloseFloating}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#6B7280] hover:bg-[#F7F7F8]"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>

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
