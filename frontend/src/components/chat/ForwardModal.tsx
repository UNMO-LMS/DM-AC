import React, { useState } from "react";
import { Input, Modal } from "antd";
import { Search } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { ConversationListItem } from "./ConversationListItem";

export const ForwardModal: React.FC<{ inline?: boolean }> = ({ inline }) => {
  const { forwardModalMessageId, setForwardModalMessageId, allConversations, forwardMessage } = useChat();
  const [search, setSearch] = useState("");

  const filtered = allConversations.filter((c) =>
    c.displayName.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <Modal
      open={Boolean(forwardModalMessageId)}
      title="Forward message"
      width={inline ? 340 : 440}
      footer={null}
      onCancel={() => setForwardModalMessageId(null)}
      getContainer={inline ? false : undefined}
    >
      <Input
        allowClear
        prefix={<Search className="w-3.5 h-3.5" />}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search conversations..."
      />
      <div className="mt-2 max-h-[45vh] overflow-y-auto">
        {filtered.map((c) => (
          <ConversationListItem
            key={c.id}
            conversation={c}
            onClick={() => forwardModalMessageId && forwardMessage(forwardModalMessageId, c.id)}
          />
        ))}
      </div>
    </Modal>
  );
};
