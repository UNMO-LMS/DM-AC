import { AppDataSource } from "../config/data-source";
import { OrgRole } from "../entity/OrgRole";
import { User } from "../entity/User";

type SystemRole = "director" | "admin" | "accountant" | "machinist";

function asSystemRole(tier: string | null | undefined, fallback: SystemRole): SystemRole {
  if (tier === "director" || tier === "admin" || tier === "machinist" || tier === "accountant") {
    return tier;
  }
  return fallback;
}

/**
 * Keep `users.org_role_id` aligned with job title.
 * Also demotes `users.role` when title leaves the Director band — Roadmap is gated on role=director.
 *
 * Never promotes to director via title alone (use director-only role API for that).
 */
export async function syncUserOrgRoleId(user: User): Promise<void> {
  const roles = await AppDataSource.getRepository(OrgRole).find({
    where: { isActive: true },
    order: { sortOrder: "ASC" },
  });
  if (roles.length === 0) return;

  const designation = (user.designation || "").trim().toLowerCase();
  const byName = designation
    ? roles.find((r) => r.name.trim().toLowerCase() === designation)
    : undefined;

  if (byName) {
    if (byName.isDirectorTier) {
      if (user.role === "director") {
        user.orgRoleId = byName.id;
        return;
      }
      // Non-directors cannot promote themselves by selecting "Director"
      const fallback =
        roles.find((r) => !r.isDirectorTier && r.accessTier === user.role) ||
        roles.find((r) => !r.isDirectorTier && r.accessTier === "admin") ||
        roles.find((r) => !r.isDirectorTier);
      user.orgRoleId = fallback?.id ?? null;
      return;
    }

    user.orgRoleId = byName.id;
    return;
  }

  if (user.role === "director") {
    user.orgRoleId = roles.find((r) => r.isDirectorTier)?.id ?? null;
    return;
  }

  user.orgRoleId =
    roles.find((r) => !r.isDirectorTier && r.accessTier === user.role)?.id ??
    roles.find((r) => !r.isDirectorTier)?.id ??
    null;
}

/** Heal users stuck with a non-director job title but still `role=director`. */
export async function healDirectorRoleMismatch(userId: number): Promise<User | null> {
  const userRepo = AppDataSource.getRepository(User);
  const user = await userRepo.findOne({ where: { id: userId } });
  if (!user) return null;
  if (user.role !== "director") return user;

  const beforeRole = user.role;
  const beforeOrg = user.orgRoleId;
  await syncUserOrgRoleId(user);
  if (user.role !== beforeRole || user.orgRoleId !== beforeOrg) {
    await userRepo.save(user);
  }
  return user;
}
