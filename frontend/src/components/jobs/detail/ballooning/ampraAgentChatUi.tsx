/**
 * Visual parity with {@link ../../ai/AiAssistantWidget} assistant/user bubbles
 * and the same AmpraCore mark (`system-icon.png`).
 */
import { FileText, Loader2 } from "lucide-react";
import systemIcon from "../../../../assets/system-icon.png";

export const AMPRA_AGENT_AVATAR_SRC = systemIcon;

export function AmpraAgentAvatar({ className = "" }: { className?: string }) {
  return (
    <img
      src={systemIcon}
      alt="AmpraCore"
      className={`h-8 w-8 shrink-0 object-contain drop-shadow-xs mb-1 mr-1.5 ${className}`}
    />
  );
}

export const AGENT_BUBBLE_CLASS =
  "bg-white text-gray-800 rounded-[20px] rounded-tl-xs p-3 border border-gray-100/90 shadow-sm dark:bg-[#1f1c1b] dark:text-[#f1ece9] dark:border-[#332e2c]";

export const USER_BUBBLE_CLASS =
  "bg-[#8B0000] text-white rounded-[20px] rounded-tr-xs px-4 py-2.5 shadow-sm";

export function UserFileChip({ fileName }: { fileName: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-2 rounded-full bg-white/15 px-2 py-1 text-xs font-semibold">
      <FileText className="h-3.5 w-3.5 shrink-0 opacity-90" aria-hidden />
      <span className="truncate">{fileName}</span>
    </span>
  );
}

export function AgentBusyIndicator() {
  return <Loader2 className="inline h-3.5 w-3.5 shrink-0 animate-spin text-[#A00000]" aria-hidden />;
}
