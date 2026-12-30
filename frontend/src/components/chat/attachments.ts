import type { ChatMessage } from "../../types/chat.types";

export const fileUrl = (url: string) => (url.startsWith("/") ? url : `/${url}`);

export function isAudio(fileName: string, url = fileName): boolean {
  if (/\.(mp3|m4a|wav|ogg|aac|opus)$/i.test(url)) return true;
  return /voice-[\d-]+\.(webm|mp4)$/i.test(fileName) || /voice-[\d-]+\.(webm|mp4)$/i.test(url);
}

/** Text to show when quoting a message, including file-only and voice messages. */
export function quoteText(message?: ChatMessage): string {
  if (!message) return "";
  if (message.content) return message.content;
  const file = message.attachments[0];
  if (!file) return "";
  return isAudio(file.fileName, file.url) ? "Voice message" : file.fileName;
}
