import React from "react";
import { ChatAvatar } from "./ChatAvatar";

export const TypingIndicator: React.FC<{ name: string }> = ({ name }) => (
  <div className="tc-typing flex items-end gap-2 mt-3" role="status" aria-label={`${name} is typing`}>
    <ChatAvatar name={name} size="sm" className="h-fit [&>:first-child]:!w-[22px] [&>:first-child]:!h-[22px]" />
    <div className="tc-typing-bubble">
      <span />
      <span />
      <span />
    </div>
  </div>
);
