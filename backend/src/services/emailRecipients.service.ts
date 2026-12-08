import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";

function collectApprovedEmails(users: Pick<User, "email" | "approvalStatus">[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const dummyDomains = ["example.com", "test.com", "invalid.com", "localhost", "sample.com", "test.org"];
  for (const u of users) {
    if (u.approvalStatus && u.approvalStatus !== "approved") continue;
    const email = u.email?.trim();
    if (!email) continue;
    const key = email.toLowerCase();
    const domain = key.split("@")[1] || "";
    if (dummyDomains.includes(domain)) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(email);
  }
  return out;
}

/** Active director accounts with email. */
export async function getDirectorRecipientEmails(): Promise<string[]> {
  const users = await AppDataSource.getRepository(User).find({
    where: { role: "director" },
    select: ["email", "approvalStatus"],
  });
  return collectApprovedEmails(users);
}

/** Active director + admin accounts (excludes machinists and accountants). */
export async function getAdminAndDirectorRecipientEmails(): Promise<string[]> {
  const users = await AppDataSource.getRepository(User).find({
    where: { role: In(["director", "admin"]) },
    select: ["email", "approvalStatus"],
  });
  return collectApprovedEmails(users);
}

/** Active accounts with email, excluding machinists (shop-floor portal). */
export async function getNonMachinistRecipientEmails(): Promise<string[]> {
  const users = await AppDataSource.getRepository(User)
    .createQueryBuilder("user")
    .select(["user.email", "user.role", "user.approvalStatus"])
    .where("user.role <> :machinist", { machinist: "machinist" })
    .getMany();
  return collectApprovedEmails(users);
}

/** All active accounts with email. */
export async function getAllRecipientEmails(): Promise<string[]> {
  const users = await AppDataSource.getRepository(User).find({
    select: ["email", "approvalStatus"],
  });
  return collectApprovedEmails(users);
}
