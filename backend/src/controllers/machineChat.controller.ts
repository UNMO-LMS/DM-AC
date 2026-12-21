import { Request, Response } from "express";
import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { ChatRoom } from "../entity/ChatRoom";
import { ChatRoomParticipant } from "../entity/ChatRoomParticipant";
import { ChatMessage } from "../entity/ChatMessage";
import { ChatMessageReaction } from "../entity/ChatMessageReaction";
import { Notification } from "../entity/Notification";
import { sortBySearchRelevance } from "../utils/searchRelevance";

function getUserId(req: Request): number | null {
  return (req as any).userId ?? null;
}

/** GET /api/machine-chat/rooms - list conversations for current user */
export async function listRooms(req: Request, res: Response) {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

  const participantRepo = AppDataSource.getRepository(ChatRoomParticipant);
  const roomRepo = AppDataSource.getRepository(ChatRoom);
  const messageRepo = AppDataSource.getRepository(ChatMessage);
  const userRepo = AppDataSource.getRepository(User);

  const participants = await participantRepo.find({
    where: { userId },
    order: { joinedAt: "DESC" },
  });
  const roomIds = [...new Set(participants.map((p) => p.roomId))];
  if (roomIds.length === 0) {
    return res.json({ ok: true, rooms: [] });
  }

  const rooms = await roomRepo.find({ where: roomIds.map((id) => ({ id })) });
  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  const allRecent = await messageRepo
    .createQueryBuilder("m")
    .where("m.room_id IN (:...roomIds)", { roomIds })
    .orderBy("m.createdAt", "DESC")
    .getMany();

  const lastByRoom = new Map<number, ChatMessage>();
  for (const m of allRecent) {
    if (!lastByRoom.has(m.roomId)) lastByRoom.set(m.roomId, m);
  }

  const participantList = await participantRepo.find({
    where: { roomId: In(roomIds) },
  });

  // Include both active participants AND anyone who recently sent a message (in case they left/deleted the chat)
  const userIdsSet = new Set(participantList.map((p) => p.userId));
  for (const m of allRecent) {
    userIdsSet.add(m.senderId);
  }
  const userIds = [...userIdsSet];

  const users = await userRepo.find({
    where: userIds.map((id) => ({ id })),
    select: ["id", "fullName", "profileImage", "role", "avatarPresetId", "lastSeenAt"],
  });
  const userMap = new Map(users.map((u) => [u.id, u]));

  const myParticipation = new Map(participants.map((p) => [p.roomId, p]));

  const unreadCountByRoom = new Map<number, number>();
  for (const roomId of roomIds) {
    const myPart = myParticipation.get(roomId);
    const since = myPart?.lastSeenAt ?? null;
    if (!since) {
      const count = await messageRepo.count({
        where: { roomId },
      });
      // Count only messages from others when possible
      const fromOthers = allRecent.filter((m) => m.roomId === roomId && m.senderId !== userId).length;
      unreadCountByRoom.set(roomId, fromOthers > 0 ? fromOthers : (count > 0 ? 1 : 0));
    } else {
      const count = await messageRepo
        .createQueryBuilder("m")
        .where("m.room_id = :roomId", { roomId })
        .andWhere("m.createdAt > :since", { since })
        .andWhere("m.sender_id != :userId", { userId })
        .getCount();
      unreadCountByRoom.set(roomId, count);
    }
  }

  const result = roomIds.map((roomId) => {
    const room = roomMap.get(roomId)!;
    const lastMsg = lastByRoom.get(roomId);
    const others = participantList.filter((p) => p.roomId === roomId && p.userId !== userId);
    const otherUser = others[0] ? userMap.get(others[0].userId) : null;
    const myPart = myParticipation.get(roomId);
    const lastSeenAt = myPart?.lastSeenAt ? new Date(myPart.lastSeenAt).getTime() : 0;
    const lastCreated = lastMsg ? new Date(lastMsg.createdAt).getTime() : 0;
    const unreadCount = lastCreated > lastSeenAt ? (unreadCountByRoom.get(roomId) ?? 0) : 0;
    const mentionCount = lastMsg?.mentionUserIds?.includes(userId) ? 1 : 0;

    let displayName = room.name;
    if (!displayName) {
      if (others.length === 1) {
        displayName = otherUser?.fullName ?? "User";
      } else if (others.length === 0) {
        // If the other person deleted the chat, they aren't a participant anymore.
        // Try to recover their name from the most recent message they sent.
        const recentMsgFromOther = allRecent.find(m => m.roomId === roomId && m.senderId !== userId);
        if (recentMsgFromOther) {
          displayName = userMap.get(recentMsgFromOther.senderId)?.fullName ?? "User";
        } else {
          displayName = `Room ${room.roomId || room.id}`;
        }
      } else {
        displayName = `Room ${room.roomId || room.id}`;
      }
    }

    return {
      id: room.id,
      name: room.name,
      roomId: room.roomId,
      displayName,
      lastMessage: lastMsg
        ? {
          id: lastMsg.id,
          body: lastMsg.body,
          senderId: lastMsg.senderId,
          senderName: userMap.get(lastMsg.senderId)?.fullName ?? "User",
          createdAt: lastMsg.createdAt,
        }
        : null,
      lastSeenAt: myPart?.lastSeenAt ?? null,
      unreadCount,
      mentionCount,
      otherParticipants: others.map((p) => {
        const u = userMap.get(p.userId);
        return {
          userId: p.userId,
          fullName: u?.fullName ?? "User",
          profileImage: u?.profileImage ?? null,
          avatarPresetId: (u as any)?.avatarPresetId ?? null,
          role: (u as any)?.role ?? null,
          // Presence uses global user activity
          lastSeenAt: u?.lastSeenAt ? new Date(u.lastSeenAt).toISOString() : null,
          // Read receipts use room-level cursor
          roomLastSeenAt: p.lastSeenAt ? new Date(p.lastSeenAt).toISOString() : null,
        };
      }),
    };
  });

  result.sort((a, b) => {
    const aTime = a.lastMessage ? new Date(a.lastMessage.createdAt).getTime() : 0;
    const bTime = b.lastMessage ? new Date(b.lastMessage.createdAt).getTime() : 0;
    return bTime - aTime;
  });

  return res.json({ ok: true, rooms: result });
}

/** GET /api/machine-chat/rooms/:roomId/messages - get messages for a room (paginated) */
export async function getMessages(req: Request, res: Response) {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

  const roomId = parseInt(req.params.roomId, 10);
  if (isNaN(roomId)) return res.status(400).json({ ok: false, message: "Invalid room id" });

  const participantRepo = AppDataSource.getRepository(ChatRoomParticipant);
  const part = await participantRepo.findOne({ where: { roomId, userId } });
  if (!part) return res.status(403).json({ ok: false, message: "Not a participant" });

  const before = req.query.before as string | undefined;
  const limit = Math.min(parseInt(req.query.limit as string, 10) || 50, 100);

  const qb = AppDataSource.getRepository(ChatMessage)
    .createQueryBuilder("m")
    .where("m.room_id = :roomId", { roomId })
    .orderBy("m.createdAt", "DESC")
    .take(limit + 1);

  if (before) {
    qb.andWhere("m.createdAt < :before", { before });
  }

  const messages = await qb.getMany();
  const hasMore = messages.length > limit;
  const list = hasMore ? messages.slice(0, limit) : messages;
  list.reverse();

  const replyIds = [...new Set(list.filter((m) => (m as any).replyToMessageId).map((m) => (m as any).replyToMessageId as number))];
  const repliedMsgs = replyIds.length ? await AppDataSource.getRepository(ChatMessage).find({ where: { id: In(replyIds) } }) : [];
  const repliedMsgMap = new Map(repliedMsgs.map((m) => [m.id, m]));

  const userIds = [...new Set([...list.map((m) => m.senderId), ...repliedMsgs.map((m) => m.senderId)])];
  const users = await AppDataSource.getRepository(User).find({
    where: userIds.map((id) => ({ id })),
    select: ["id", "fullName", "profileImage", "avatarPresetId", "lastSeenAt"],
  });
  const userMap = new Map(users.map((u) => [u.id, u]));

  const roomParticipants = await participantRepo.find({ where: { roomId } });
  const partUserIds = [...new Set(roomParticipants.map((p) => p.userId))];
  const partUsers = await AppDataSource.getRepository(User).find({
    where: partUserIds.map((id) => ({ id })),
    select: ["id", "fullName", "profileImage", "avatarPresetId", "lastSeenAt"],
  });
  const partUserMap = new Map(partUsers.map((u) => [u.id, u]));

  const messageIds = list.map((m) => m.id);
  const reactionRepo = AppDataSource.getRepository(ChatMessageReaction);
  const allReactions = messageIds.length
    ? await reactionRepo.find({ where: { messageId: In(messageIds) } })
    : [];
  const reactionsByMessage = new Map<number, { emoji: string; count: number }[]>();
  const myReactionsByMessage = new Map<number, string[]>();
  for (const r of allReactions) {
    const key = r.messageId;
    if (!reactionsByMessage.has(key)) reactionsByMessage.set(key, []);
    const arr = reactionsByMessage.get(key)!;
    let entry = arr.find((x) => x.emoji === r.emoji);
    if (!entry) {
      entry = { emoji: r.emoji, count: 0 };
      arr.push(entry);
    }
    entry.count += 1;
    if (r.userId === userId) {
      if (!myReactionsByMessage.has(key)) myReactionsByMessage.set(key, []);
      myReactionsByMessage.get(key)!.push(r.emoji);
    }
  }

  const payload = list.map((m) => {
    const replyMsg = (m as any).replyToMessageId ? repliedMsgMap.get((m as any).replyToMessageId as number) : null;
    const sender = userMap.get(m.senderId);
    return {
      id: m.id,
      roomId: m.roomId,
      senderId: m.senderId,
      senderName: sender?.fullName ?? "User",
      senderAvatarUrl: sender?.profileImage ?? null,
      senderAvatarPresetId: (sender as any)?.avatarPresetId ?? null,
      body: m.body,
      mentionUserIds: m.mentionUserIds ?? [],
      replyToMessageId: (m as any).replyToMessageId ?? null,
      replyToMessageBody: replyMsg?.body ?? null,
      replyToMessageSenderName: replyMsg ? (userMap.get(replyMsg.senderId)?.fullName ?? "User") : null,
      attachmentUrl: (m as any).attachmentUrl ?? null,
      attachmentFileName: (m as any).attachmentFileName ?? null,
      createdAt: m.createdAt,
      reactions: reactionsByMessage.get(m.id) ?? [],
      myReactions: myReactionsByMessage.get(m.id) ?? [],
    };
  });

  const participants = roomParticipants.map((p) => {
    const u = partUserMap.get(p.userId);
    return {
      userId: p.userId,
      fullName: u?.fullName ?? "User",
      profileImage: u?.profileImage ?? null,
      avatarPresetId: (u as any)?.avatarPresetId ?? null,
      // Ticks / read receipts: room participant cursor
      lastSeenAt: p.lastSeenAt ? new Date(p.lastSeenAt).toISOString() : null,
      roomLastSeenAt: p.lastSeenAt ? new Date(p.lastSeenAt).toISOString() : null,
      // Presence: global user activity
      presenceLastSeenAt: u?.lastSeenAt ? new Date(u.lastSeenAt).toISOString() : null,
    };
  });

  return res.json({
    ok: true,
    messages: payload,
    participants,
    hasMore,
  });
}

/** POST /api/machine-chat/messages - send a message (body: roomId, text; optional file in multipart) */
export async function sendMessage(req: Request, res: Response) {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const roomIdBody = body.roomId ?? (req as any).body?.roomId;
  let text = body.text ?? (req as any).body?.text;
  if (typeof text !== "string" && body.data) text = body.data;
  if (typeof text !== "string") text = "";
  const mentionUserIds = body.mentionUserIds;
  const replyToMessageId = body.replyToMessageId ? parseInt(String(body.replyToMessageId), 10) : null;
  const roomId = parseInt(String(roomIdBody), 10);
  const hasFile = !!(req as any).file;
  // Allow empty text only when a file attachment is present
  if (isNaN(roomId) || (!text.trim() && !hasFile)) {
    return res.status(400).json({ ok: false, message: "roomId and text required" });
  }

  const participantRepo = AppDataSource.getRepository(ChatRoomParticipant);
  const part = await participantRepo.findOne({ where: { roomId, userId } });
  if (!part) return res.status(403).json({ ok: false, message: "Not a participant" });

  const mentionIds: number[] = Array.isArray(mentionUserIds)
    ? mentionUserIds.filter((id: any) => Number.isInteger(Number(id)))
    : [];

  let attachmentUrl: string | null = null;
  let attachmentFileName: string | null = null;
  const file = (req as any).file;
  if (file && (file.filename || file.path)) {
    attachmentUrl = "/uploads/chat/" + (file.filename || file.path.replace(/^.*[\\/]/, ""));
    attachmentFileName = file.originalname || "attachment";
  }

  const msgRepo = AppDataSource.getRepository(ChatMessage);
  const msg = msgRepo.create({
    roomId,
    senderId: userId,
    body: text.trim() || "📎",
    mentionUserIds: mentionIds.length ? mentionIds : null,
    replyToMessageId: replyToMessageId && !isNaN(replyToMessageId) ? replyToMessageId : null,
    attachmentUrl: attachmentUrl || null,
    attachmentFileName: attachmentFileName || null,
  });
  await msgRepo.save(msg);

  const sender = await AppDataSource.getRepository(User).findOne({
    where: { id: userId },
    select: ["fullName"],
  });
  const senderName = sender?.fullName ?? "Someone";

  const otherParticipants = await participantRepo.find({
    where: { roomId },
  });
  const notifRepo = AppDataSource.getRepository(Notification);
  for (const p of otherParticipants) {
    if (p.userId === userId) continue;
    const notif = notifRepo.create({
      userId: p.userId,
      message: `New message from ${senderName}`,
      type: "machine_chat",
      icon: "chat",
      isRead: 0,
      meta: { roomId, senderId: userId, senderName, messageId: msg.id },
    });
    await notifRepo.save(notif);
  }

  return res.status(201).json({
    ok: true,
    message: {
      id: msg.id,
      roomId: msg.roomId,
      senderId: msg.senderId,
      senderName: senderName,
      body: msg.body,
      mentionUserIds: msg.mentionUserIds,
      replyToMessageId: msg.replyToMessageId ?? null,
      attachmentUrl: msg.attachmentUrl ?? null,
      attachmentFileName: msg.attachmentFileName ?? null,
      createdAt: msg.createdAt,
    },
  });
}

/** POST /api/machine-chat/rooms - create a room (1:1 or group by participantIds or roomId) */
export async function createRoom(req: Request, res: Response) {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

  const { participantIds, roomId: externalRoomId, name } = req.body || {};
  const roomRepo = AppDataSource.getRepository(ChatRoom);
  const participantRepo = AppDataSource.getRepository(ChatRoomParticipant);

  if (externalRoomId && typeof externalRoomId === "string") {
    const existing = await roomRepo.findOne({ where: { roomId: externalRoomId.trim() } });
    if (existing) {
      let part = await participantRepo.findOne({ where: { roomId: existing.id, userId } });
      if (!part) {
        part = participantRepo.create({ roomId: existing.id, userId });
        await participantRepo.save(part);
      }
      return res.json({ ok: true, room: { id: existing.id, name: existing.name, roomId: existing.roomId } });
    }
    const room = roomRepo.create({
      name: name && typeof name === "string" ? name.trim() : null,
      roomId: externalRoomId.trim(),
    });
    await roomRepo.save(room);
    const me = participantRepo.create({ roomId: room.id, userId });
    await participantRepo.save(me);
    return res.status(201).json({ ok: true, room: { id: room.id, name: room.name, roomId: room.roomId } });
  }

  const ids = Array.isArray(participantIds)
    ? [...new Set([userId, ...participantIds.map((id: any) => parseInt(String(id), 10)).filter((id: number) => !isNaN(id))])]
    : [userId];

  if (ids.length < 2) {
    return res.status(400).json({ ok: false, message: "At least one other participant or roomId required" });
  }

  const groupName = name && typeof name === "string" ? name.trim() : null;

  if (!groupName) {
    const existingRooms = await participantRepo
      .createQueryBuilder("p")
      .select("p.roomId", "p_room_id")
      .groupBy("p.roomId")
      .having("COUNT(p.userId) = :count AND SUM(CASE WHEN p.userId IN (:...ids) THEN 1 ELSE 0 END) = :count", { ids, count: ids.length })
      .getRawMany();

    for (const row of existingRooms) {
      const roomId = row.p_room_id;
      const room = await roomRepo.findOne({ where: { id: roomId } });
      if (room && !room.name) {
        return res.json({ ok: true, room: { id: room.id, name: room.name, roomId: room.roomId } });
      }
    }
  } else {
    // Named group: avoid creating a duplicate with same name and same participant set
    const existingByName = await roomRepo.find({ where: { name: groupName }, order: { id: "DESC" } });
    const idsSet = new Set(ids);
    for (const room of existingByName) {
      const participants = await participantRepo.find({ where: { roomId: room.id }, select: ["userId"] });
      const roomIds = new Set(participants.map((p) => p.userId));
      if (roomIds.size === idsSet.size && [...roomIds].every((id) => idsSet.has(id))) {
        return res.json({ ok: true, room: { id: room.id, name: room.name, roomId: room.roomId } });
      }
    }
  }

  const room = roomRepo.create({ name: groupName, roomId: null });
  await roomRepo.save(room);
  for (const uid of ids) {
    const p = participantRepo.create({ roomId: room.id, userId: uid });
    await participantRepo.save(p);
  }
  return res.status(201).json({ ok: true, room: { id: room.id, name: room.name, roomId: room.roomId } });
}

/** POST /api/machine-chat/job-room - get-or-create the shared chat room for a job (machinist <-> admins) */
export async function getOrCreateJobRoom(req: Request, res: Response) {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

  const jobIdRaw = req.body?.jobId ?? req.params?.jobId;
  const jobId = parseInt(String(jobIdRaw), 10);
  if (isNaN(jobId)) return res.status(400).json({ ok: false, message: "jobId required" });

  const roomRepo = AppDataSource.getRepository(ChatRoom);
  const participantRepo = AppDataSource.getRepository(ChatRoomParticipant);
  const userRepo = AppDataSource.getRepository(User);

  const externalRoomId = `job:${jobId}`;

  // Everyone who should be able to see a job chat: the opener + all admins/directors
  const admins = await userRepo.find({ where: [{ role: "admin" as any }, { role: "director" as any }], select: ["id"] });
  const wantParticipants = new Set<number>([userId, ...admins.map((a) => a.id)]);

  let room = await roomRepo.findOne({ where: { roomId: externalRoomId } });
  if (!room) {
    room = roomRepo.create({ name: `Job #${jobId}`, roomId: externalRoomId });
    await roomRepo.save(room);
  }

  const existing = await participantRepo.find({ where: { roomId: room.id } });
  const existingIds = new Set(existing.map((p) => p.userId));
  for (const uid of wantParticipants) {
    if (!existingIds.has(uid)) {
      await participantRepo.save(participantRepo.create({ roomId: room.id, userId: uid }));
    }
  }

  return res.json({ ok: true, room: { id: room.id, name: room.name, roomId: room.roomId } });
}

/** POST /api/machine-chat/job-operation-room - get-or-create the chat room for one job operation */
export async function getOrCreateJobOperationRoom(req: Request, res: Response) {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

  const jobId = parseInt(String(req.body?.jobId ?? ""), 10);
  const operationId = parseInt(String(req.body?.operationId ?? ""), 10);
  if (isNaN(jobId) || isNaN(operationId)) {
    return res.status(400).json({ ok: false, message: "jobId and operationId required" });
  }

  const roomRepo = AppDataSource.getRepository(ChatRoom);
  const participantRepo = AppDataSource.getRepository(ChatRoomParticipant);
  const userRepo = AppDataSource.getRepository(User);

  const externalRoomId = `job:${jobId}:op:${operationId}`;
  const requestedName = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const roomName = requestedName || `Job #${jobId} - Operation ${operationId}`;

  const admins = await userRepo.find({ where: [{ role: "admin" as any }, { role: "director" as any }], select: ["id"] });
  const wantParticipants = new Set<number>([userId, ...admins.map((a) => a.id)]);

  let room = await roomRepo.findOne({ where: { roomId: externalRoomId } });
  if (!room) {
    room = roomRepo.create({ name: roomName, roomId: externalRoomId });
    await roomRepo.save(room);
  }

  const existing = await participantRepo.find({ where: { roomId: room.id } });
  const existingIds = new Set(existing.map((p) => p.userId));
  for (const uid of wantParticipants) {
    if (!existingIds.has(uid)) {
      await participantRepo.save(participantRepo.create({ roomId: room.id, userId: uid }));
    }
  }

  return res.json({ ok: true, room: { id: room.id, name: room.name, roomId: room.roomId } });
}

/** GET /api/machine-chat/users/search?q= - search users to chat with (returns all approved users when q is empty) */
export async function searchUsers(req: Request, res: Response) {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

  const q = (req.query.q as string)?.trim() || "";
  const lowerQ = q.toLowerCase();

  const userRepo = AppDataSource.getRepository(User);
  const qb = userRepo
    .createQueryBuilder("u")
    .where("u.id != :userId", { userId })
    .andWhere("u.approvalStatus = :status", { status: "approved" })
    .select(["u.id", "u.fullName", "u.email", "u.profileImage", "u.role", "u.avatarPresetId"]);

  if (q.length >= 1) {
    const like = `%${q.replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;
    qb.andWhere("(u.fullName LIKE :like OR u.email LIKE :like)", { like });
    qb.addOrderBy(
      `CASE
        WHEN LOWER(u.fullName) = :lowerQ THEN 1
        WHEN LOWER(u.fullName) LIKE :startsWith THEN 2
        WHEN LOWER(u.fullName) LIKE :wordStarts THEN 3
        WHEN LOWER(COALESCE(u.email, '')) LIKE :startsWith THEN 4
        ELSE 5
      END`,
      "ASC"
    );
    qb.setParameters({
      lowerQ,
      startsWith: `${lowerQ}%`,
      wordStarts: `% ${lowerQ}%`,
    });
  }

  qb.addOrderBy("u.fullName", "ASC");

  const users = await qb.take(50).getMany();

  const rankedUsers = q.length >= 1
    ? sortBySearchRelevance(users, q, (u) => [
        { text: u.fullName, weight: 1.0 },
        { text: u.email, weight: 0.7 },
      ])
    : users;

  return res.json({
    ok: true,
    users: rankedUsers.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      profileImage: u.profileImage ?? null,
      avatarPresetId: (u as any).avatarPresetId ?? null,
      role: u.role ?? null,
    })),
  });
}

/** PATCH /api/machine-chat/rooms/:roomId/seen - mark room as seen */
export async function markRoomSeen(req: Request, res: Response) {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

  const roomId = parseInt(req.params.roomId, 10);
  if (isNaN(roomId)) return res.status(400).json({ ok: false, message: "Invalid room id" });

  const participantRepo = AppDataSource.getRepository(ChatRoomParticipant);
  const part = await participantRepo.findOne({ where: { roomId, userId } });
  if (!part) return res.status(403).json({ ok: false, message: "Not a participant" });

  part.lastSeenAt = new Date();
  await participantRepo.save(part);
  return res.json({ ok: true });
}

/** POST /api/machine-chat/rooms/:roomId/participants - add participants to a group and post system message */
export async function addParticipants(req: Request, res: Response) {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

  const roomId = parseInt(req.params.roomId, 10);
  if (isNaN(roomId)) return res.status(400).json({ ok: false, message: "Invalid room id" });

  const participantRepo = AppDataSource.getRepository(ChatRoomParticipant);
  const part = await participantRepo.findOne({ where: { roomId, userId } });
  if (!part) return res.status(403).json({ ok: false, message: "Not a participant" });

  const { participantIds } = req.body || {};
  const ids = Array.isArray(participantIds)
    ? [...new Set(participantIds.map((id: any) => parseInt(String(id), 10)).filter((id: number) => !isNaN(id) && id !== userId))]
    : [];
  if (ids.length === 0) return res.status(400).json({ ok: false, message: "participantIds required" });

  const existing = await participantRepo.find({ where: { roomId } });
  const existingIds = new Set(existing.map((p) => p.userId));
  const toAdd = ids.filter((id) => !existingIds.has(id));
  if (toAdd.length === 0) return res.json({ ok: true, added: [], message: "No new participants to add" });

  const userRepo = AppDataSource.getRepository(User);
  const names = await userRepo.find({ where: toAdd.map((id) => ({ id })), select: ["id", "fullName"] });
  const nameMap = new Map(names.map((u) => [u.id, u.fullName]));

  for (const uid of toAdd) {
    const p = participantRepo.create({ roomId, userId: uid });
    await participantRepo.save(p);
  }

  const adder = await userRepo.findOne({ where: { id: userId }, select: ["fullName"] });
  const addedNames = toAdd.map((id) => nameMap.get(id) ?? "Someone").join(", ");
  const body = `${adder?.fullName ?? "Someone"} added ${addedNames} to the group.`;

  const msgRepo = AppDataSource.getRepository(ChatMessage);
  const msg = msgRepo.create({ roomId, senderId: userId, body });
  await msgRepo.save(msg);

  return res.status(201).json({
    ok: true,
    added: toAdd,
    message: { id: msg.id, body: msg.body, createdAt: msg.createdAt },
  });
}

/** POST /api/machine-chat/messages/forward - forward a message to another room */
export async function forwardMessage(req: Request, res: Response) {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

  const { fromMessageId, toRoomId } = req.body || {};
  const msgId = parseInt(String(fromMessageId), 10);
  const roomId = parseInt(String(toRoomId), 10);
  if (isNaN(msgId) || isNaN(roomId)) return res.status(400).json({ ok: false, message: "fromMessageId and toRoomId required" });

  const participantRepo = AppDataSource.getRepository(ChatRoomParticipant);
  const part = await participantRepo.findOne({ where: { roomId, userId } });
  if (!part) return res.status(403).json({ ok: false, message: "Not a participant of target room" });

  const msgRepo = AppDataSource.getRepository(ChatMessage);
  const sourceMsg = await msgRepo.findOne({ where: { id: msgId } });
  if (!sourceMsg) return res.status(404).json({ ok: false, message: "Message not found" });

  const body = `Forwarded: ${sourceMsg.body}`;
  const msg = msgRepo.create({
    roomId,
    senderId: userId,
    body,
    attachmentUrl: sourceMsg.attachmentUrl ?? null,
    attachmentFileName: sourceMsg.attachmentFileName ? `Forwarded: ${sourceMsg.attachmentFileName}` : null,
  });
  await msgRepo.save(msg);

  const sender = await AppDataSource.getRepository(User).findOne({ where: { id: userId }, select: ["fullName"] });
  const otherParticipants = await participantRepo.find({ where: { roomId } });
  const notifRepo = AppDataSource.getRepository(Notification);
  for (const p of otherParticipants) {
    if (p.userId === userId) continue;
    const notif = notifRepo.create({
      userId: p.userId,
      message: `New message from ${sender?.fullName ?? "Someone"}`,
      type: "machine_chat",
      icon: "chat",
      isRead: 0,
      meta: { roomId, senderId: userId, senderName: sender?.fullName ?? "Someone", messageId: msg.id },
    });
    await notifRepo.save(notif);
  }

  return res.status(201).json({
    ok: true,
    message: {
      id: msg.id,
      roomId: msg.roomId,
      senderId: msg.senderId,
      senderName: sender?.fullName ?? "Someone",
      body: msg.body,
      attachmentUrl: msg.attachmentUrl ?? null,
      attachmentFileName: msg.attachmentFileName ?? null,
      createdAt: msg.createdAt,
    },
  });
}

const ALLOWED_EMOJIS = ["heart", "laugh", "party", "wow", "sad", "smile", "❤️", "😂", "🥳", "😯", "😮", "😢", "😊", "😎", "👍", "👎", "🔥", "💯", "🎉", "🙏", "🚀"];

/** POST /api/machine-chat/messages/:messageId/reactions - add or update reaction */
export async function addReaction(req: Request, res: Response) {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

  const messageId = parseInt(req.params.messageId, 10);
  if (isNaN(messageId)) return res.status(400).json({ ok: false, message: "Invalid message id" });

  const { emoji } = req.body || {};
  // Accept emoji as-is (don't force lowercase for emoji chars)
  const emojiStr = typeof emoji === "string" ? emoji.trim() : "";
  if (!emojiStr || !ALLOWED_EMOJIS.includes(emojiStr)) {
    return res.status(400).json({ ok: false, message: "Invalid emoji: " + emojiStr });
  }

  const msgRepo = AppDataSource.getRepository(ChatMessage);
  const msg = await msgRepo.findOne({ where: { id: messageId } });
  if (!msg) return res.status(404).json({ ok: false, message: "Message not found" });

  const participantRepo = AppDataSource.getRepository(ChatRoomParticipant);
  const part = await participantRepo.findOne({ where: { roomId: msg.roomId, userId } });
  if (!part) return res.status(403).json({ ok: false, message: "Not a participant" });

  const reactionRepo = AppDataSource.getRepository(ChatMessageReaction);
  
  // Find any existing reaction by this user on this message
  const existing = await reactionRepo.findOne({
    where: { messageId, userId }
  });

  if (existing) {
    if (existing.emoji === emojiStr) {
      // Toggle off: same emoji clicked again. Delete ALL existing for this user to clean up any past duplicates
      await reactionRepo.delete({ messageId, userId });
      return res.json({ ok: true, emoji: null, removed: true });
    } else {
      // Switch emoji: different emoji clicked.
      // Clean up any potential duplicates first
      await reactionRepo.delete({ messageId, userId });
      const newReaction = reactionRepo.create({ messageId, userId, emoji: emojiStr });
      await reactionRepo.save(newReaction);
      return res.json({ ok: true, emoji: emojiStr, updated: true });
    }
  }

  // No existing reaction: create new one
  const newReaction = reactionRepo.create({
    messageId,
    userId,
    emoji: emojiStr
  });
  await reactionRepo.save(newReaction);

  return res.json({ ok: true, emoji: emojiStr });
}

export async function deleteRoom(req: Request, res: Response) {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

  const roomId = parseInt(req.params.roomId, 10);
  if (isNaN(roomId)) return res.status(400).json({ ok: false, message: "Invalid room ID" });

  const participantRepo = AppDataSource.getRepository(ChatRoomParticipant);

  const participant = await participantRepo.findOne({ where: { roomId, userId } });
  if (!participant) return res.status(403).json({ ok: false, message: "Forbidden" });

  // Delete only the requesting user's participation
  await participantRepo.delete({ roomId, userId });

  // If no one is left in the room, clean up the room and messages
  const remaining = await participantRepo.count({ where: { roomId } });
  if (remaining === 0) {
    const roomRepo = AppDataSource.getRepository(ChatRoom);
    const messageRepo = AppDataSource.getRepository(ChatMessage);
    const reactionRepo = AppDataSource.getRepository(ChatMessageReaction);

    const messages = await messageRepo.find({ where: { roomId } });
    const messageIds = messages.map(m => m.id);

    if (messageIds.length > 0) {
      await reactionRepo.delete({ messageId: In(messageIds) });
      await messageRepo.delete({ roomId });
    }
    await roomRepo.delete(roomId);
  }

  return res.json({ ok: true, message: "Room deleted successfully" });
}

export async function deleteMessage(req: Request, res: Response) {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

  const messageId = parseInt(req.params.messageId, 10);
  if (isNaN(messageId)) return res.status(400).json({ ok: false, message: "Invalid message ID" });

  const messageRepo = AppDataSource.getRepository(ChatMessage);
  const reactionRepo = AppDataSource.getRepository(ChatMessageReaction);

  const msg = await messageRepo.findOne({ where: { id: messageId } });
  if (!msg) return res.status(404).json({ ok: false, message: "Message not found" });

  if (msg.senderId !== userId) {
    return res.status(403).json({ ok: false, message: "Forbidden: You can only delete your own messages" });
  }

  await reactionRepo.delete({ messageId });
  await messageRepo.delete(messageId);

  return res.json({ ok: true, message: "Message deleted successfully" });
}

export async function updateRoom(req: Request, res: Response) {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

  const roomId = Number(req.params.roomId);
  const { name } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ ok: false, message: "Name is required" });
  }

  const roomRepo = AppDataSource.getRepository(ChatRoom);
  const room = await roomRepo.findOne({ where: { id: roomId } });
  if (!room) return res.status(404).json({ ok: false, message: "Room not found" });

  const participantRepo = AppDataSource.getRepository(ChatRoomParticipant);
  const participant = await participantRepo.findOne({ where: { roomId, userId } });
  if (!participant) return res.status(403).json({ ok: false, message: "Forbidden" });

  room.name = name.trim();
  await roomRepo.save(room);

  return res.json({ ok: true, room });
}

