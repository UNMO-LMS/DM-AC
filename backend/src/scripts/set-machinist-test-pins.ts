/**
 * Set two known test PINs for local machinist terminal login.
 *
 * Usage (from backend/):
 *   npx ts-node --transpile-only src/scripts/set-machinist-test-pins.ts
 *
 * Prints emails + PINs + machine names. Do not use these PINs in production.
 */
import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { Machine } from "../entity/Machine";
import { UserMachine } from "../entity/UserMachine";
import { hashPassword } from "../utils/hash";
import { IsNull, Not } from "typeorm";

const TEST_PINS = [
  { pin: "1111", emailHint: "machinist.terminal.1@test.local", name: "Terminal Machinist One" },
  { pin: "2222", emailHint: "machinist.terminal.2@test.local", name: "Terminal Machinist Two" },
] as const;

async function main() {
  await AppDataSource.initialize();
  const userRepo = AppDataSource.getRepository(User);
  const machineRepo = AppDataSource.getRepository(Machine);
  const umRepo = AppDataSource.getRepository(UserMachine);

  const machines = await machineRepo.find({
    where: [
      { category: "machine", isActive: true },
      { category: "process", isActive: true },
    ],
    order: { name: "ASC" },
    take: 10,
  });
  if (machines.length === 0) {
    console.error("No machines/processes found. Seed machines first.");
    process.exit(1);
  }

  console.log("\n=== Machinist terminal test PINs ===\n");

  for (let i = 0; i < TEST_PINS.length; i++) {
    const spec = TEST_PINS[i]!;
    let user: User | null = await userRepo.findOne({
      where: { email: spec.emailHint },
      select: ["id", "email", "fullName", "role", "approvalStatus", "pinHash"],
    });

    if (!user) {
      // Prefer an existing approved machinist without a conflicting pin if possible
      const existing = await userRepo.find({
        where: { role: "machinist", approvalStatus: "approved" },
        select: ["id", "email", "fullName", "role", "approvalStatus", "pinHash"],
        take: 20,
      });
      user = existing[i] ?? null;
    }

    if (!user) {
      const created = userRepo.create({
        email: spec.emailHint,
        fullName: spec.name,
        role: "machinist",
        approvalStatus: "approved",
        passwordHash: await hashPassword("ChangeMe123!"),
        pinHash: await hashPassword(spec.pin),
      } as Partial<User>);
      user = await userRepo.save(created);
      console.log(`Created user ${user.email} (id=${user.id})`);
    } else {
      user.pinHash = await hashPassword(spec.pin);
      if (user.approvalStatus !== "approved") user.approvalStatus = "approved";
      await userRepo.save(user);
      console.log(`Updated PIN for ${user.email} (id=${user.id})`);
    }

    const machine = machines[i % machines.length]!;
    const existingUm = await umRepo.findOne({
      where: { user: { id: user.id }, machine: { id: machine.id } },
    });
    if (!existingUm) {
      await umRepo.save(
        umRepo.create({
          user: { id: user.id } as User,
          machine: { id: machine.id } as Machine,
        })
      );
    }

    // Also assign to a second machine when available for broader testing
    const second = machines[(i + 1) % machines.length];
    if (second && second.id !== machine.id) {
      const um2 = await umRepo.findOne({
        where: { user: { id: user.id }, machine: { id: second.id } },
      });
      if (!um2) {
        await umRepo.save(
          umRepo.create({
            user: { id: user.id } as User,
            machine: { id: second.id } as Machine,
          })
        );
      }
    }

    const assigned = await umRepo.find({
      where: { user: { id: user.id } },
      relations: ["machine"],
    });

    console.log(`  PIN: ${spec.pin}`);
    console.log(`  Email: ${user.email}`);
    console.log(`  Name: ${user.fullName}`);
    console.log(
      `  Machines: ${assigned.map((a) => a.machine?.name || a.machine?.id).join(", ") || "(none)"}`
    );
    console.log("");
  }

  // Ensure test PINs are unique (reassign conflicts to 9xxx)
  const { comparePassword } = await import("../utils/hash");
  const keepIds = new Set<number>();
  // Re-read the two users we just configured
  for (const spec of TEST_PINS) {
    const withPin = await userRepo.find({
      where: { pinHash: Not(IsNull()) },
      select: ["id", "email", "pinHash", "role"],
    });
    const hits: User[] = [];
    for (const u of withPin) {
      if (u.pinHash && (await comparePassword(spec.pin, u.pinHash))) hits.push(u);
    }
    if (hits.length <= 1) continue;
    // Keep machinist if present, else first hit
    const keeper =
      hits.find((h) => h.role === "machinist") || hits[0]!;
    keepIds.add(keeper.id);
    for (const u of hits) {
      if (u.id === keeper.id) continue;
      const newPin = String(9000 + u.id).slice(-4);
      u.pinHash = await hashPassword(newPin);
      await userRepo.save(u);
      console.warn(`Reassigned conflicting PIN ${spec.pin} on ${u.email} → ${newPin}`);
    }
  }

  console.log("Done. Use these PINs on /machinist-portal after selecting a workcenter.\n");
  await AppDataSource.destroy();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
