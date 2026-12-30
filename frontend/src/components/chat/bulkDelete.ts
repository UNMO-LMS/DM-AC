import { machineChatService } from "../../api/machineChatService";
import { hideForMe } from "./hiddenMessages";

/** Hides every message that has an attachment, for this user in this browser. The server copy is not touched. */
export async function deleteRoomMedia(roomId: string, userId: unknown): Promise<number> {
  let before: string | undefined;
  let count = 0;
  for (;;) {
    const { messages, hasMore } = await machineChatService.getMessages(roomId, { before, limit: 100 });
    for (const m of messages) {
      if (m.attachments.length === 0) continue;
      hideForMe(userId, m.id);
      count += 1;
    }
    const oldest = messages.map((m) => m.createdAt).sort()[0];
    if (!hasMore || !oldest || oldest === before) return count;
    before = oldest;
  }
}

/** Removes the user from every room. Returns how many rooms failed. */
export async function deleteAllRooms(roomIds: string[]): Promise<number> {
  const results = await Promise.allSettled(roomIds.map(async (id) => machineChatService.leaveRoom(id)));
  return results.filter((r) => r.status === "rejected").length;
}
