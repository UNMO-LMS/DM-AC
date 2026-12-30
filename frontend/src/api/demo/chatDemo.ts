/** In-memory stand-in for the chat API. Development builds only, nothing is sent to the server. */
import type { ChatMessage, ChatParticipant, Conversation } from "../../types/chat.types";
import { DEMO_PEOPLE, DEMO_REPLIES, DEMO_ROOMS, type DemoLine } from "./chatDemoData";
import { setTyping } from "../../lib/chatTyping";

const STORE_KEY = "tc.demo";
const BASE_ID = 900_000_000;
const FILES = { pdf: "/demo-chat/sample.pdf", voice: "/demo-chat/voice-note.wav" };
const REPLY_DELAY_MS = 1500;

export const demoAvailable = import.meta.env.DEV;

export function isDemoOn(): boolean {
  if (!demoAvailable) return false;
  try {
    return localStorage.getItem(STORE_KEY) !== "off";
  } catch {
    return true;
  }
}

/** Reloads so that no real and demo state get mixed. */
export function setDemoOn(on: boolean) {
  localStorage.setItem(STORE_KEY, on ? "on" : "off");
  window.location.reload();
}

export const isDemoId = (id: number | string) => demoAvailable && Number(id) >= BASE_ID;

interface Message {
  id: number;
  from: number;
  at: number;
  text: string;
  file?: { url: string; fileName: string };
  replyTo?: number;
  reactions: Record<string, number>;
  mine: string[];
  deleted?: boolean;
}

interface Room {
  id: number;
  name?: string;
  members: number[];
  unread: number;
  messages: Message[];
  seenAt: Record<number, number>;
}

let nextId = BASE_ID;
let replyIndex = 0;

const voiceName = (at: number) => `voice-${at}.wav`;

function toMessage(line: DemoLine, now: number, earlier: Message[]): Message {
  const at = now - line.ago * 60_000;
  return {
    id: ++nextId,
    from: line.from,
    at,
    text: line.text ?? "",
    file: line.file && { url: FILES[line.file], fileName: line.fileName ?? voiceName(at) },
    replyTo: line.replyTo === undefined ? undefined : earlier[line.replyTo]?.id,
    reactions: line.reaction ? { [line.reaction]: 1 } : {},
    mine: [],
    deleted: line.deleted,
  };
}

function seed(): Room[] {
  const now = Date.now();
  return DEMO_ROOMS.map((room) => {
    const messages: Message[] = [];
    for (const line of room.lines) messages.push(toMessage(line, now, messages));
    return {
      id: ++nextId,
      name: room.name,
      members: room.members,
      unread: room.unread,
      messages,
      seenAt: Object.fromEntries(room.members.map((m) => [m, now])),
    };
  });
}

let rooms: Room[] | null = null;
const all = () => (rooms ??= seed());
const find = (roomId: number | string) => all().find((r) => r.id === Number(roomId));
const locate = (messageId: number | string) => {
  for (const room of all()) {
    const message = room.messages.find((m) => m.id === Number(messageId));
    if (message) return { room, message };
  }
  return null;
};

const person = (id: number) => DEMO_PEOPLE.find((p) => p.userId === id);

function participant(id: number, room: Room): ChatParticipant {
  const p = person(id)!;
  const seen = new Date(room.seenAt[id] ?? 0).toISOString();
  return {
    userId: id,
    fullName: p.fullName,
    role: p.role,
    lastSeenAt: p.online ? new Date().toISOString() : new Date(Date.now() - 3 * 3_600_000).toISOString(),
    roomLastSeenAt: seen,
  };
}

function view(m: Message, room: Room, meId: number): ChatMessage {
  const senderId = m.from === 0 ? meId : m.from;
  const name = (from: number) => (from === 0 ? "You" : person(from)!.fullName);
  const quoted = room.messages.find((x) => x.id === m.replyTo);
  return {
    id: String(m.id),
    conversationId: String(room.id),
    senderId: String(senderId),
    senderName: name(m.from),
    content: m.deleted ? "" : m.text,
    mentions: [],
    attachments: m.file && !m.deleted ? [m.file] : [],
    replyToMessageId: quoted && String(quoted.id),
    replyToMessageBody: quoted?.text || null,
    replyToMessageSenderName: quoted && name(quoted.from),
    reactions: Object.entries(m.reactions).map(([emoji, count]) => ({ emoji, userIds: [], count })),
    myReactions: m.mine,
    status: "sent",
    createdAt: new Date(m.at).toISOString(),
    isDeleted: m.deleted,
  };
}

const preview = (m: Message) =>
  m.deleted ? "This message was deleted" : m.text || (m.file?.url === FILES.voice ? "Voice message" : (m.file?.fileName ?? ""));

function add(room: Room, from: number, text: string, extra: Partial<Message> = {}): Message {
  const message: Message = { id: ++nextId, from, at: Date.now(), text, reactions: {}, mine: [], ...extra };
  room.messages.push(message);
  return message;
}

function scheduleReply(room: Room) {
  const from = room.members[replyIndex % room.members.length];
  const text = DEMO_REPLIES[replyIndex++ % DEMO_REPLIES.length];
  const name = person(from)!.fullName;
  setTyping(String(room.id), { name });
  setTimeout(() => {
    const reply = add(room, from, text);
    setTyping(String(room.id), { name, untilMessageId: String(reply.id) });
    room.seenAt[from] = Date.now();
    room.unread += 1;
  }, REPLY_DELAY_MS);
}

const waits: Record<string, Promise<void>> = {};
/** Delays the first load of each list so the loading state can be seen in demo mode. */
export const demoLatency = (key: string) => (waits[key] ??= new Promise((done) => setTimeout(done, 1200)));

export const chatDemo = {
  getRooms(meId: number): Conversation[] {
    return all().map((room) => {
      const last = room.messages[room.messages.length - 1];
      const others = room.members.map((id) => participant(id, room));
      return {
        id: String(room.id),
        type: room.name ? "group" : "direct",
        name: room.name,
        displayName: room.name ?? others[0].fullName,
        participantIds: room.members.map(String),
        otherParticipants: others,
        lastMessage: last
          ? {
              id: last.id,
              body: preview(last),
              senderId: last.from === 0 ? meId : last.from,
              senderName: last.from === 0 ? "You" : person(last.from)!.fullName,
              createdAt: new Date(last.at).toISOString(),
            }
          : null,
        unreadCount: room.unread,
        mentionCount: 0,
        updatedAt: new Date(last?.at ?? Date.now()).toISOString(),
      };
    });
  },

  getMessages(roomId: number | string, meId: number) {
    const room = find(roomId);
    return {
      messages: room ? room.messages.map((m) => view(m, room, meId)) : [],
      participants: room ? room.members.map((id) => participant(id, room)) : [],
      hasMore: false,
    };
  },

  send(p: { roomId: number | string; text: string; replyToMessageId?: number | string; file?: File }, meId: number) {
    const room = find(p.roomId);
    if (!room) return null;
    // Uploads are not stored in demo mode, so a bundled sample file stands in under the chosen name.
    const audio = p.file?.type.startsWith("audio/") || /^voice-/.test(p.file?.name ?? "");
    const file = p.file && {
      url: audio ? FILES.voice : FILES.pdf,
      fileName: audio ? voiceName(Date.now()) : p.file.name,
    };
    const message = add(room, 0, p.text, { file, replyTo: p.replyToMessageId ? Number(p.replyToMessageId) : undefined });
    scheduleReply(room);
    return view(message, room, meId);
  },

  markSeen(roomId: number | string) {
    const room = find(roomId);
    if (room) room.unread = 0;
  },

  react(messageId: number | string, emoji: string) {
    const found = locate(messageId);
    if (!found) return;
    const { reactions, mine } = found.message;
    const drop = (e: string) => {
      mine.splice(mine.indexOf(e), 1);
      if ((reactions[e] -= 1) <= 0) delete reactions[e];
    };
    const had = mine.includes(emoji);
    [...mine].forEach(drop);
    if (!had) {
      mine.push(emoji);
      reactions[emoji] = (reactions[emoji] ?? 0) + 1;
    }
  },

  remove(messageId: number | string) {
    const found = locate(messageId);
    if (found) found.room.messages = found.room.messages.filter((m) => m !== found.message);
  },

  forward(messageId: number | string, toRoomId: number | string) {
    const source = locate(messageId)?.message;
    const room = find(toRoomId);
    if (source && room) add(room, 0, source.text ? `Forwarded: ${source.text}` : "", { file: source.file });
  },

  leave(roomId: number | string) {
    rooms = all().filter((r) => r.id !== Number(roomId));
  },

  rename(roomId: number | string, name: string) {
    const room = find(roomId);
    if (room) room.name = name;
  },
};
