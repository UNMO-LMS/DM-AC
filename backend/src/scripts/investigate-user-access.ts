import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { UserSessionLog } from "../entity/UserSessionLog";
import { ClockSession } from "../entity/ClockSession";
import { Notification } from "../entity/Notification";

/**
 * Forensic helper: reconstruct what we still have for a user after a suspicious
 * role change / clock-in period.
 *
 * Usage:
 *   cd backend
 *   npx ts-node --compiler-options '{"module":"commonjs"}' src/scripts/investigate-user-access.ts --email someone@company.com
 *   npx ts-node --compiler-options '{"module":"commonjs"}' src/scripts/investigate-user-access.ts --id 42 --days 14
 */
function arg(name: string): string | null {
  const i = process.argv.indexOf(name);
  if (i < 0) return null;
  return process.argv[i + 1] || null;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

async function main() {
  const email = arg("--email");
  const idRaw = arg("--id");
  const days = Math.max(1, parseInt(arg("--days") || "30", 10) || 30);

  if (!email && !idRaw) {
    console.error(
      "Usage: investigate-user-access.ts --email user@x.com [--days 30]\n" +
        "   or: investigate-user-access.ts --id 123 [--days 30]"
    );
    process.exit(1);
  }

  await AppDataSource.initialize();

  const userRepo = AppDataSource.getRepository(User);
  const user = email
    ? await userRepo.findOne({ where: { email: email.trim().toLowerCase() } })
    : await userRepo.findOne({ where: { id: parseInt(idRaw!, 10) } });

  if (!user) {
    console.error("User not found");
    await AppDataSource.destroy();
    process.exit(1);
  }

  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  console.log("\n=== USER (current state) ===");
  console.log({
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    designation: user.designation,
    orgRoleId: user.orgRoleId,
    alsoMachinistApprovedAt: user.alsoMachinistApprovedAt,
    approvalStatus: user.approvalStatus,
    lastSeenAt: user.lastSeenAt,
    updatedAt: user.updatedAt,
  });

  console.log(`\n=== ROLE-CHANGE NOTIFICATIONS (last ${days}d, about this user) ===`);
  console.log(
    "(Actor who changed the role was NOT stored historically — only previousRole → role.)"
  );
  const notes = await AppDataSource.getRepository(Notification)
    .createQueryBuilder("n")
    .where("n.type = :t", { t: "role_change" })
    .andWhere("n.createdAt >= :since", { since })
    .andWhere(
      "(JSON_EXTRACT(n.meta, '$.userId') = :uid OR n.message LIKE :name)",
      { uid: user.id, name: `%${user.fullName}%` }
    )
    .orderBy("n.createdAt", "DESC")
    .getMany();

  if (!notes.length) {
    console.log("None found. Role may have been changed via job-title/org sync without a notification.");
  } else {
    for (const n of notes) {
      console.log({
        createdAt: n.createdAt,
        message: n.message,
        meta: n.meta,
        notifiedUserId: n.userId,
      });
    }
  }

  console.log(`\n=== LOGIN / DEVICE SESSIONS (user_session_logs, last ${days}d) ===`);
  console.log(
    "(Kiosk PIN clock-in alone does NOT create a row here — only email/password or PIN login.)"
  );
  const sessions = await AppDataSource.getRepository(UserSessionLog).find({
    where: { userId: user.id },
    order: { loginAt: "DESC" },
    take: 100,
  });
  const recentSessions = sessions.filter((s) => new Date(s.loginAt) >= since);
  if (!recentSessions.length) {
    console.log("No login sessions in window.");
  } else {
    for (const s of recentSessions) {
      console.log({
        loginAt: s.loginAt,
        logoutAt: s.logoutAt,
        lastHeartbeatAt: s.lastHeartbeatAt,
        ipAddress: s.ipAddress,
        userAgent: (s.userAgent || "").slice(0, 120),
      });
    }
  }

  console.log(`\n=== CLOCK SESSIONS (last ${days}d) ===`);
  console.log("(No role snapshot at clock-in — times only.)");
  const clocks = await AppDataSource.getRepository(ClockSession)
    .createQueryBuilder("c")
    .where("c.userId = :uid", { uid: user.id })
    .andWhere("c.clockInAt >= :since", { since })
    .orderBy("c.clockInAt", "DESC")
    .getMany();

  if (!clocks.length) {
    console.log("No clock sessions in window.");
  } else {
    for (const c of clocks) {
      console.log({
        id: c.id,
        clockInAt: c.clockInAt,
        clockOutAt: c.clockOutAt,
        clockInLocation: c.clockInLocation,
        clockOutLocation: c.clockOutLocation,
      });
    }
  }

  console.log("\n=== GAPS / HOW ROLE COULD FLIP WITHOUT A TRACE ===");
  console.log(
    [
      "1. PUT /api/users/employees/:id/role (director) — now notifies staff, but older rows lack actorId.",
      "2. Editing job title to 'Director' via employee profile (director editor) can set role=director silently.",
      "3. Org hierarchy heal paths can adjust role from designation.",
      "4. Self-service cannot normally set role=director unless a bug or compromised director session existed.",
      "5. Clock-in uses employee PIN on an unlocked kiosk — does not prove the machinist had director dashboard access.",
    ].join("\n")
  );

  if (hasFlag("--json")) {
    // already printed structured objects
  }

  await AppDataSource.destroy();
}

main().catch(async (err) => {
  console.error(err);
  try {
    await AppDataSource.destroy();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
