import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";

export function formatUserFirstName(fullName?: string | null): string {
  const name = (fullName || "").trim();
  if (!name) return "there";
  return name.split(/\s+/)[0];
}

export function welcomeReply(fullName?: string | null): string {
  const first = formatUserFirstName(fullName);
  return [
    `Hello ${first}, how may I help you today?`,
    "",
    "I can answer questions about jobs, sales orders, quotations, purchase orders, customers, and vendors in your MRP system.",
  ].join("\n");
}

export function greetingReply(fullName?: string | null): string {
  const first = formatUserFirstName(fullName);
  return `Hello ${first}! How may I help you? Ask me about jobs, sales orders, quotations, purchase orders, customers, or vendors in your MRP system.`;
}

export function unknownQuestionReply(): string {
  return [
    "I didn't quite understand that.",
    "",
    "Please ask a question related to information in this MRP system — for example jobs, sales orders, quotations, purchase orders, customers, or vendors.",
  ].join("\n");
}

export async function resolveUserDisplayName(userId?: number | null): Promise<string | null> {
  if (!userId || !AppDataSource.isInitialized) return null;
  const user = await AppDataSource.getRepository(User).findOne({
    where: { id: userId },
    select: ["fullName"],
  });
  return user?.fullName?.trim() || null;
}
