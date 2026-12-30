import React from "react";
import { useChat } from "../../contexts/ChatContext";
import { useTyper } from "../../lib/chatTyping";

/** Header subtitle: shining "typing..." while someone types, a repeating letter flip for "Online". */
export const PresenceLine: React.FC<{ conversationId: string; group: boolean; text: string }> = ({ conversationId, group, text }) => {
  const typer = useTyper(conversationId);
  const { messages } = useChat();

  if (typer && !messages.some((m) => m.id === typer.untilMessageId))
    return <span className="tc-shine">{group ? `${typer.name} is typing...` : "typing..."}</span>;

  if (text !== "Online") return <>{text}</>;

  return (
    <span aria-label={text}>
      {text.split("").map((char, i) => (
        <span key={i} aria-hidden="true" className="tc-flip" style={{ animationDelay: `${i * 80}ms` }}>
          {char}
        </span>
      ))}
    </span>
  );
};
