import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { machineChatService } from "../../api/machineChatService";
import { ChatShell } from "./ChatShell";

interface Props {
  jobId: number | string;
  title?: string;
  onClose?: () => void;
}

export const JobChatPanel: React.FC<Props> = ({ jobId, onClose }) => {
  const { selectConversation } = useChat();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const room = await machineChatService.getOrCreateJobRoom(jobId);
        if (mounted && room?.id) {
          await selectConversation(String(room.id));
        }
      } catch (err) {
        console.error("Failed to load job room:", err);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
      // Reset selected conversation when closing
      selectConversation(null);
    };
  }, [jobId, selectConversation]);

  if (loading) {
    return (
      <div className="h-full bg-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-[#A00000] animate-spin" />
      </div>
    );
  }

  return (
    <div className="h-full bg-white flex flex-col relative shadow-2xl">
      <ChatShell mode="floating" initialFloatingView="thread" onCloseFloating={onClose} />
    </div>
  );
};
