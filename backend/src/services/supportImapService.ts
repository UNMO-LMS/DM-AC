import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { AppDataSource } from "../config/data-source";
import { SupportConversation } from "../entity/SupportConversation";
import { SupportMessage } from "../entity/SupportMessage";

let pollTimer: NodeJS.Timeout | null = null;
let isPolling = false;

function getImapConfig() {
  const host = process.env.IMAP_HOST || process.env.SMTP_HOST;
  const user = process.env.IMAP_USER || process.env.SMTP_USER;
  const pass = process.env.IMAP_PASS || process.env.SMTP_PASS;
  const port = Number(process.env.IMAP_PORT) || 993;
  if (!host || !user || !pass) return null;
  if (user === "your_email@gmail.com") return null;
  return { host, user, pass, port };
}

function extractConversationId(subject: string) {
  const match = subject.match(/\[Support\s*#(\d+)\]/i);
  if (!match) return null;
  return Number(match[1]);
}

function normalizeText(text: string) {
  return text.replace(/\r\n/g, "\n").trim();
}

export function startSupportImapPoller() {
  const config = getImapConfig();
  if (!config) {
    console.log("ℹ IMAP not configured. Skipping support reply polling.");
    return;
  }
  if (pollTimer) return;

  const pollInterval = Number(process.env.SUPPORT_IMAP_POLL_MS) || 60000;

  pollTimer = setInterval(async () => {
    if (isPolling) return;
    isPolling = true;
    console.log("[SupportChat] IMAP poll started");
    console.log(`[SupportChat] IMAP host=${config.host} user=${config.user} port=${config.port}`);
    const client = new ImapFlow({
      host: config.host,
      port: config.port,
      secure: config.port === 993,
      logger: false,
      auth: {
        user: config.user,
        pass: config.pass,
      },
    });

    // Prevent crash on unhandled error
    client.on("error", (err) => {
      console.error("[SupportChat] IMAP client error:", err);
    });

    try {
      await client.connect();
      const lock = await client.getMailboxLock("INBOX");
      try {
        const uids = await client.search({ seen: false });
        let uidList = Array.isArray(uids) ? uids : [];
        console.log(`[SupportChat] IMAP unseen messages: ${uidList.length}`);
        if (!uidList.length) {
          const allUids = await client.search({ all: true });
          const allList = Array.isArray(allUids) ? allUids : [];
          uidList = allList.slice(-50);
          console.log(`[SupportChat] IMAP fallback to last ${uidList.length} messages`);
        }
        if (!uidList.length) return;

        const conversationRepo = AppDataSource.getRepository(SupportConversation);
        const messageRepo = AppDataSource.getRepository(SupportMessage);

        for await (const msg of client.fetch(uidList, { envelope: true, source: true })) {
          const parsed = await simpleParser(msg.source as Buffer);
          const subject = String(parsed.subject || msg.envelope?.subject || "");
          const originHeader = parsed.headers.get("x-support-origin");
          if (originHeader && String(originHeader).toLowerCase() === "user") {
            await client.messageFlagsAdd(msg.uid, ["\\Seen"]);
            continue;
          }

          const conversationId = extractConversationId(subject);
          if (!conversationId) {
            console.log("[SupportChat] IMAP skipped message without conversation id");
            await client.messageFlagsAdd(msg.uid, ["\\Seen"]);
            continue;
          }

          const messageId = parsed.messageId || null;
          if (messageId) {
            const exists = await messageRepo.findOne({ where: { emailMessageId: messageId } });
            if (exists) {
              await client.messageFlagsAdd(msg.uid, ["\\Seen"]);
              continue;
            }
          }

          const conversation = await conversationRepo.findOne({ where: { id: conversationId } });
          if (!conversation) {
            console.log(`[SupportChat] IMAP skipped unknown conversation ${conversationId}`);
            await client.messageFlagsAdd(msg.uid, ["\\Seen"]);
            continue;
          }

          const rawText = parsed.text || "";
          const text = normalizeText(rawText);
          if (!text) {
            console.log("[SupportChat] IMAP skipped empty body");
            await client.messageFlagsAdd(msg.uid, ["\\Seen"]);
            continue;
          }

          const supportMessage = messageRepo.create({
            conversationId,
            senderType: "support",
            body: text,
            emailMessageId: messageId,
          });
          await messageRepo.save(supportMessage);
          console.log(`[SupportChat] IMAP saved reply for #${conversationId}`);
          await client.messageFlagsAdd(msg.uid, ["\\Seen"]);
        }
      } finally {
        lock.release();
      }
    } catch (err) {
      console.error("Support IMAP poll failed:", err);
    } finally {
      try {
        await client.logout();
      } catch {
        // ignore
      }
      isPolling = false;
    }
  }, pollInterval);

  console.log("✔ Support IMAP poller started");
}
