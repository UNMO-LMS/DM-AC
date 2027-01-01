import React, { useEffect, useState } from "react";
import { supportApiService } from "../../api/supportApiService";
import type { SupportMessageItem } from "../../api/supportApiService";
import { supportFileUrl } from "../ai/useSupportSync";

export const TicketThread: React.FC<{ ticketId: number }> = ({ ticketId }) => {
  const [messages, setMessages] = useState<SupportMessageItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (document.hidden) return;
      const res = await supportApiService.getMessages(ticketId);
      if (cancelled) return;
      setFailed(!res.ok);
      if (res.ok) setMessages(res.messages);
    };
    void load();
    const timer = window.setInterval(load, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [ticketId]);

  if (!messages) {
    return (
      <p className="mt-2 text-[11px] text-[var(--sp-secondary)]">
        {failed ? "Could not load the conversation. Retrying..." : "Loading conversation..."}
      </p>
    );
  }

  return (
    <div className="mt-2 max-h-72 space-y-2 overflow-y-auto border-t border-[var(--sp-divider)] pt-2">
      {messages.map((m) => (
        <div key={m.id} className="rounded-md border border-[var(--sp-border)] p-2">
          <p className="text-[10px] font-semibold text-[var(--sp-secondary)]">
            {m.senderType === "user" ? "You" : "Support Team"} - {new Date(m.createdAt).toLocaleString()}
          </p>
          <p className="whitespace-pre-wrap break-words text-[11px] text-[var(--sp-text)]">{m.message || m.body}</p>
          {m.fileUrl && (
            <a className="text-[11px] underline" href={supportFileUrl(m.fileUrl) ?? undefined} target="_blank" rel="noreferrer">
              {m.fileName || "Attachment"}
            </a>
          )}
        </div>
      ))}
    </div>
  );
};
