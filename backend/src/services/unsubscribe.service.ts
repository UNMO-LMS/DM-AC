import crypto from "crypto";
import { loadEnv } from "../config/loadEnv";
import { AppDataSource } from "../config/data-source";
import { EmailUnsubscribe } from "../entity/EmailUnsubscribe";

loadEnv();

function requireJwtSecret(): string {
  const secret = (process.env.JWT_SECRET || "").trim();
  if (!secret) {
    throw new Error(
      "JWT_SECRET is not set. Refusing to start: unsubscribe tokens cannot be signed without it."
    );
  }
  return secret;
}

const SECRET = requireJwtSecret();

let tableEnsured = false;

/**
 * Ensures the email_unsubscribes table exists in MySQL database.
 */
async function ensureUnsubscribeTable(): Promise<void> {
  if (tableEnsured) return;
  try {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }
    await AppDataSource.query(`
      CREATE TABLE IF NOT EXISTS email_unsubscribes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(255) NOT NULL,
        topic VARCHAR(100) NOT NULL DEFAULT 'weekly_attendance_email',
        token VARCHAR(255) NULL,
        unsubscribed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY idx_email_topic (email, topic)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    tableEnsured = true;
  } catch (err) {
    console.warn("[Unsubscribe] Auto-create email_unsubscribes table warning:", err);
  }
}

/**
 * Generates a signed token for an email address & topic.
 */
export function generateUnsubscribeToken(email: string, topic: string = "weekly_attendance_email"): string {
  const normalizedEmail = email.trim().toLowerCase();
  return crypto
    .createHmac("sha256", SECRET)
    .update(`${normalizedEmail}:${topic}`)
    .digest("hex");
}

/**
 * Validates whether a token matches the email & topic.
 */
export function verifyUnsubscribeToken(email: string, token: string, topic: string = "weekly_attendance_email"): boolean {
  if (!email || !token) return false;
  const expectedToken = generateUnsubscribeToken(email, topic);
  const expectedBuf = Buffer.from(expectedToken);
  const actualBuf = Buffer.from(token.trim());
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Generates a full unsubscribe URL for email templates.
 */
export function generateUnsubscribeUrl(email: string, topic: string = "weekly_attendance_email"): string {
  const baseUrl = (
    process.env.PUBLIC_APP_URL ||
    process.env.APP_URL ||
    process.env.SERVER_URL ||
    "https://strategic-innovations.co.uk"
  )
    .trim()
    .replace(/\/$/, "");

  const normalizedEmail = email.trim().toLowerCase();
  const token = generateUnsubscribeToken(normalizedEmail, topic);
  return `${baseUrl}/api/unsubscribe?email=${encodeURIComponent(normalizedEmail)}&topic=${encodeURIComponent(topic)}&token=${token}`;
}

/**
 * Checks if an email is unsubscribed from a given topic.
 */
export async function isEmailUnsubscribed(email: string, topic: string = "weekly_attendance_email"): Promise<boolean> {
  try {
    await ensureUnsubscribeTable();
    const repo = AppDataSource.getRepository(EmailUnsubscribe);
    const count = await repo.count({
      where: {
        email: email.trim().toLowerCase(),
        topic,
      },
    });
    return count > 0;
  } catch (err) {
    console.error("[Unsubscribe] Error checking unsubscribe status:", err);
    return false;
  }
}

/**
 * Unsubscribes an email from a topic.
 */
export async function unsubscribeEmail(email: string, topic: string = "weekly_attendance_email", token?: string): Promise<boolean> {
  const normalizedEmail = email.trim().toLowerCase();
  await ensureUnsubscribeTable();
  const repo = AppDataSource.getRepository(EmailUnsubscribe);
  let record = await repo.findOne({ where: { email: normalizedEmail, topic } });
  if (!record) {
    record = repo.create({
      email: normalizedEmail,
      topic,
      token: token || generateUnsubscribeToken(normalizedEmail, topic),
    });
    await repo.save(record);
  }
  return true;
}

/**
 * Resubscribes an email to a topic.
 */
export async function resubscribeEmail(email: string, topic: string = "weekly_attendance_email"): Promise<boolean> {
  const normalizedEmail = email.trim().toLowerCase();
  await ensureUnsubscribeTable();
  const repo = AppDataSource.getRepository(EmailUnsubscribe);
  await repo.delete({ email: normalizedEmail, topic });
  return true;
}
