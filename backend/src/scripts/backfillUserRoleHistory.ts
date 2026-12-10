import { AppDataSource } from "../config/data-source";
import { SecurityAuditLog } from "../entity/SecurityAuditLog";
import { User } from "../entity/User";
import { UserRoleHistory } from "../entity/UserRoleHistory";

function roleLabel(role?: string | null, alsoMachinist?: boolean): string {
    const base =
        role === "director"
            ? "Director"
            : role === "admin"
                ? "Admin"
                : role === "machinist"
                    ? "Machinist"
                    : role === "accountant"
                        ? "Accountant"
                        : role || "Staff";

    if (alsoMachinist && (role === "admin" || role === "director")) {
        return `${base} & Machinist`;
    }

    return base;
}

function extractRoleChangeFromAudit(log: SecurityAuditLog): {
    userId: number;
    oldRole: string;
    newRole: string;
    changedByUserId: number | null;
    changedAt: Date;
} | null {
    const meta = (log.meta as Record<string, unknown> | null) || null;
    const targetUserId = typeof log.targetUserId === "number" ? log.targetUserId : null;

    const oldRoleRaw = typeof meta?.previousRole === "string" ? meta.previousRole : null;
    const newRoleRaw = typeof meta?.role === "string" ? meta.role : null;
    const previousAlsoMachinist = !!meta?.previousAlsoMachinist;
    const alsoMachinistApproved = !!meta?.alsoMachinistApproved;

    if (targetUserId && oldRoleRaw && newRoleRaw) {
        return {
            userId: targetUserId,
            oldRole: roleLabel(oldRoleRaw, previousAlsoMachinist),
            newRole: roleLabel(newRoleRaw, alsoMachinistApproved),
            changedByUserId: log.actorUserId ?? null,
            changedAt: log.createdAt,
        };
    }

    const match = /:\s*(.+?)\s*(?:->|→)\s*(.+?)\s*$/.exec(log.message || "");
    if (!match || !targetUserId) return null;

    const [, oldValue, newValue] = match;
    if (!oldValue || !newValue) return null;

    return {
        userId: targetUserId,
        oldRole: oldValue.trim(),
        newRole: newValue.trim(),
        changedByUserId: log.actorUserId ?? null,
        changedAt: log.createdAt,
    };
}

async function backfillUserRoleHistory(): Promise<void> {
    await AppDataSource.initialize();

    const userRepo = AppDataSource.getRepository(User);
    const historyRepo = AppDataSource.getRepository(UserRoleHistory);
    const auditRepo = AppDataSource.getRepository(SecurityAuditLog);

    const existingRows = await historyRepo.find({
        select: ["userId", "oldRole", "newRole", "changedByUserId", "changedAt"],
    });

    const seenKeys = new Set(
        existingRows.map((row) => {
            const changedAt = row.changedAt ? new Date(row.changedAt).toISOString() : "";
            return `${row.userId}|${row.oldRole ?? "null"}|${row.newRole}|${row.changedByUserId ?? "null"}|${changedAt}`;
        })
    );

    const auditRows = await auditRepo.find({
        where: { action: "role_change" },
        order: { createdAt: "ASC" },
    });

    const historyRowsToInsert = [] as UserRoleHistory[];
    for (const log of auditRows) {
        const parsed = extractRoleChangeFromAudit(log);
        if (!parsed || parsed.oldRole === parsed.newRole) continue;

        const key = `${parsed.userId}|${parsed.oldRole}|${parsed.newRole}|${parsed.changedByUserId ?? "null"}|${parsed.changedAt.toISOString()}`;
        if (seenKeys.has(key)) continue;

        historyRowsToInsert.push(
            historyRepo.create({
                userId: parsed.userId,
                oldRole: parsed.oldRole,
                newRole: parsed.newRole,
                changedByUserId: parsed.changedByUserId,
                changedAt: parsed.changedAt,
            })
        );
        seenKeys.add(key);
    }

    const users = await userRepo.find({
        select: ["id", "role", "createdAt", "alsoMachinistApprovedAt"],
        order: { id: "ASC" },
    });

    const existingUserIds = new Set(existingRows.map((row) => row.userId));
    for (const row of historyRowsToInsert) {
        existingUserIds.add(row.userId);
    }

    const baselineRows = users
        .filter((user) => user.role && !existingUserIds.has(user.id))
        .map((user) =>
            historyRepo.create({
                userId: user.id,
                oldRole: null,
                newRole: roleLabel(user.role, !!user.alsoMachinistApprovedAt),
                changedByUserId: null,
                changedAt: user.createdAt ?? new Date(),
            })
        );

    const rowsToInsert = [...historyRowsToInsert, ...baselineRows];
    if (rowsToInsert.length > 0) {
        await historyRepo.save(rowsToInsert);
    }

    console.log(`Backfilled ${rowsToInsert.length} role history records.`);
    await AppDataSource.destroy();
}

void backfillUserRoleHistory().catch((err) => {
    console.error("Backfill user role history failed:", err);
    process.exitCode = 1;
});
