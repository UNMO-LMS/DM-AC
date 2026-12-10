import { AppDataSource } from "../config/data-source";
import { UserRoleHistory } from "../entity/UserRoleHistory";

export async function recordUserRoleChange(params: {
    userId: number;
    oldRole: string | null;
    newRole: string | null;
    changedByUserId?: number | null;
}): Promise<void> {
    const { userId, oldRole, newRole, changedByUserId } = params;
    if (!userId || !newRole) return;
    if (oldRole === newRole) return;

    try {
        const repo = AppDataSource.getRepository(UserRoleHistory);
        await repo.save(
            repo.create({
                userId,
                oldRole: oldRole || null,
                newRole,
                changedByUserId: changedByUserId ?? null,
            })
        );
    } catch (err) {
        console.error("[UserRoleHistory] Failed to record role change:", err);
    }
}
