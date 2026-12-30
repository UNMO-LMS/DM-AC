import React, { useEffect, useState } from "react";
import { useChat } from "../../contexts/ChatContext";
import { machineChatService } from "../../api/machineChatService";
import { ChatShell } from "./ChatShell";
import { ChatTheme } from "./chatTheme";
import { ThreadSkeleton } from "./ChatSkeleton";

interface Props {
  jobId: number | string;
  operationId?: number | string | null;
  operationName?: string | null;
  title?: string;
  onClose?: () => void;
}

export const JobChatPanel: React.FC<Props> = ({ jobId, operationId, operationName, onClose }) => {
  const { selectConversation } = useChat();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (operationId == null || operationId === "") {
          console.error("Operation chat requires an operationId");
          return;
        }
        const room = await machineChatService.getOrCreateJobOperationRoom(
          jobId,
          operationId,
          operationName ? `Job #${jobId} - ${operationName}` : undefined
        );
        if (mounted && room?.id) {
          await selectConversation(String(room.id));
        }
      } catch (err) {
        console.error("Failed to load operation room:", err);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
      // Reset selected conversation when closing
      selectConversation(null);
    };
  }, [jobId, operationId, operationName, selectConversation]);

  if (loading) {
    return (
      <ChatTheme>
        <div className="h-full flex flex-col bg-white">
          <ThreadSkeleton />
        </div>
      </ChatTheme>
    );
  }

  return (
    <div className="h-full bg-white flex flex-col relative shadow-2xl">
      <ChatShell mode="floating" initialFloatingView="thread" onCloseFloating={onClose} />
    </div>
  );
};
