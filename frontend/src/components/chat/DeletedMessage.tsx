import React from "react";
import { Flex, Typography } from "antd";
import { CircleSlash2 } from "lucide-react";

/** Name and time are shown above the card by MessageBubble. */
export const DeletedMessage: React.FC<{ isOwn: boolean }> = ({ isOwn }) => (
  <Flex
    align="center"
    gap={7}
    className={`min-w-[var(--tc-deleted-width)] px-[11px] py-[9px] border ${
      isOwn
        ? "bg-[var(--tc-outgoing)] border-[var(--tc-outgoing-border)] rounded-[10px_10px_3px_10px]"
        : "bg-[var(--tc-surface)] border-[var(--tc-border)] rounded-[9px_9px_9px_2px]"
    }`}
  >
    <CircleSlash2 size={11} strokeWidth={1.8} className="shrink-0 text-[var(--tc-muted)]" />
    <Typography.Text italic style={{ color: "var(--tc-muted)", fontSize: "var(--tc-deleted-font)", lineHeight: "14px" }}>
      This message was deleted
    </Typography.Text>
  </Flex>
);
