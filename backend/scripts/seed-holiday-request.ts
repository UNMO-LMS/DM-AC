/**
 * Seed a pending holiday leave request for an employee.
 * Uses the same logic as the calendar / Teams leave flow — notifies the line manager.
 *
 * Usage:
 *   npm run db:seed:holiday-request
 *   npm run db:seed:holiday-request -- <email> <startDate> <endDate>
 *   npx ts-node --compiler-options '{"module":"commonjs","moduleResolution":"node"}' scripts/seed-holiday-request.ts alistaira@strategic-innovations.co.uk 2026-08-19 2026-08-20
 *
 * Defaults: alistaira@strategic-innovations.co.uk, 2026-08-19 → 2026-08-20 (holiday)
 */

import { loadEnv } from "../src/config/loadEnv";

loadEnv();

import { AppDataSource } from "../src/config/data-source";
import { User } from "../src/entity/User";
import { createLeaveRequest } from "../src/services/leaveRequestService";

const DEFAULT_EMAIL = "alistaira@strategic-innovations.co.uk";
const DEFAULT_START = "2026-08-19";
const DEFAULT_END = "2026-08-20";

async function main() {
  const email = (process.argv[2] || DEFAULT_EMAIL).trim().toLowerCase();
  const startDate = (process.argv[3] || DEFAULT_START).trim();
  const endDate = (process.argv[4] || DEFAULT_END).trim();

  await AppDataSource.initialize();

  try {
    const userRepo = AppDataSource.getRepository(User);
    const employee = await userRepo.findOne({
      where: { email },
      select: ["id", "fullName", "email", "role", "managerId"],
    });

    if (!employee) {
      console.error(`Employee not found: ${email}`);
      process.exit(1);
    }

    let managerLabel = "(none — will auto-approve if no manager)";
    if (employee.managerId) {
      const manager = await userRepo.findOne({
        where: { id: employee.managerId },
        select: ["id", "fullName", "email"],
      });
      managerLabel = manager
        ? `${manager.fullName} <${manager.email}> (id=${manager.id})`
        : `id=${employee.managerId} (record missing)`;
    }

    console.log(`Employee: ${employee.fullName} <${employee.email}> (id=${employee.id})`);
    console.log(`Line manager: ${managerLabel}`);
    console.log(`Dates: ${startDate} → ${endDate} (holiday)`);

    const result = await createLeaveRequest({
      actorId: employee.id,
      actorRole: employee.role,
      subjectUserId: employee.id,
      startDate,
      endDate,
      absenceType: "holiday",
      notes: "Holday",
    });

    console.log(`\n${result.message}`);
    console.log(`Absence id: ${result.absence.id}`);
    console.log(`Status: ${result.absence.approvalStatus}`);

    if (result.pending && employee.managerId) {
      console.log(`Notification sent to line manager (user id ${employee.managerId}).`);
    } else if (result.absence.approvalStatus === "approved") {
      console.log("Leave was auto-approved (no manager or director-tier routing).");
    }
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((err) => {
  const status = err?.status;
  console.error(status ? `[${status}] ${err.message}` : err);
  process.exit(1);
});
