import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { comparePassword } from "../utils/hash";
import { Not, IsNull } from "typeorm";

export type UserUniquenessConflict =
  | { ok: true }
  | { ok: false; status: number; message: string };

function normalizeEmail(email: string) {
  return String(email || "").trim().toLowerCase();
}

function normalizeName(name: string) {
  return String(name || "").trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Enforce unique email, display name, password, and PIN across users.
 * Pass excludeUserId when updating an existing account.
 */
export async function assertUserUniqueness(opts: {
  email?: string | null;
  fullName?: string | null;
  password?: string | null;
  pin?: string | null;
  excludeUserId?: number | null;
}): Promise<UserUniquenessConflict> {
  const repo = AppDataSource.getRepository(User);
  const excludeId = opts.excludeUserId != null ? Number(opts.excludeUserId) : null;

  if (opts.email != null && String(opts.email).trim()) {
    const email = normalizeEmail(opts.email);
    const rows = await repo
      .createQueryBuilder("u")
      .select(["u.id", "u.email", "u.approvalStatus"])
      .where("LOWER(TRIM(u.email)) = :email", { email })
      .getMany();
    const hit = rows.find((u) => excludeId == null || u.id !== excludeId);
    if (hit) {
      if (hit.approvalStatus === "blocked") {
        return { ok: false, status: 403, message: "This email is blocked. Contact admin." };
      }
      if (hit.approvalStatus === "pending") {
        return { ok: false, status: 400, message: "An account with this email is already pending approval." };
      }
      return { ok: false, status: 400, message: "An account with this email already exists." };
    }
  }

  if (opts.fullName != null && String(opts.fullName).trim()) {
    const fullName = normalizeName(opts.fullName);
    const rows = await repo
      .createQueryBuilder("u")
      .select(["u.id", "u.fullName"])
      .where("LOWER(TRIM(u.fullName)) = :fullName", { fullName })
      .getMany();
    const hit = rows.find((u) => excludeId == null || u.id !== excludeId);
    if (hit) {
      return { ok: false, status: 400, message: "An account with this name already exists. Please use a different name." };
    }
  }

  if (opts.password != null && String(opts.password).length > 0) {
    const password = String(opts.password);
    const qb = repo.createQueryBuilder("u").select(["u.id", "u.passwordHash"]);
    if (excludeId != null) qb.andWhere("u.id != :excludeId", { excludeId });
    const users = await qb.getMany();
    for (const u of users) {
      if (!u.passwordHash) continue;
      if (await comparePassword(password, u.passwordHash)) {
        return {
          ok: false,
          status: 400,
          message: "These credentials are already in use. Please choose a different password.",
        };
      }
    }
  }

  if (opts.pin != null && String(opts.pin).trim()) {
    const pinStr = String(opts.pin).trim();
    const pinnedUsers = await repo.find({
      where: { pinHash: Not(IsNull()) },
      select: ["id", "pinHash"],
    });
    for (const u of pinnedUsers) {
      if (excludeId != null && u.id === excludeId) continue;
      if (u.pinHash && (await comparePassword(pinStr, u.pinHash))) {
        return { ok: false, status: 400, message: "This PIN is already in use. Please choose a different PIN." };
      }
    }
  }

  return { ok: true };
}
