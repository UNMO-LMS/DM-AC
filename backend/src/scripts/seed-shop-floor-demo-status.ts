/**
 * Seed demo shop-floor statuses + machine display images for terminal login testing.
 *
 * Usage (from backend/):
 *   npx ts-node --transpile-only src/scripts/seed-shop-floor-demo-status.ts
 *
 * Sets a mix of running / waiting (paused+first-off) / pending setup on real machines,
 * and fills imageUrl from public design assets when missing.
 */
import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { Machine } from "../entity/Machine";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { resolveMachineDisplayImage } from "../utils/machineDisplayImage";
import { In, Not } from "typeorm";

async function main() {
  await AppDataSource.initialize();
  const machineRepo = AppDataSource.getRepository(Machine);
  const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

  const resources = await machineRepo.find({
    where: [{ category: "machine" }, { category: "process" }],
    order: { name: "ASC" },
  });

  console.log("\n=== Shop-floor demo: images ===\n");
  for (const m of resources) {
    const resolved = resolveMachineDisplayImage({
      name: m.name,
      category: m.category,
      imageUrl: m.imageUrl,
      galleryImages: m.galleryImages,
    });
    // Prefer durable public design assets locally when uploads are missing
    const publicPath = resolveMachineDisplayImage({
      name: m.name,
      category: m.category,
      imageUrl: null,
      galleryImages: null,
    });
    const nextUrl = publicPath || resolved;
    if (nextUrl && nextUrl !== m.imageUrl) {
      m.imageUrl = nextUrl;
      await machineRepo.save(m);
      console.log(`image ${m.id} ${m.name} → ${nextUrl}`);
    } else {
      console.log(`image ${m.id} ${m.name} (unchanged) ${m.imageUrl || "(none)"}`);
    }
  }

  const machines = resources.filter((m) => m.category === "machine");
  const processes = resources.filter((m) => m.category === "process");

  async function pickAssignment(machineId: number): Promise<JobScheduleAssignment | null> {
    const rows = await assignmentRepo.find({
      where: {
        machine: { id: machineId },
        schedulingStatus: Not(In(["cancelled"])),
      },
      order: { id: "DESC" },
      take: 15,
    });
    // Prefer non-completed so we don't rewrite finished history when avoidable
    return (
      rows.find((a) => a.schedulingStatus !== "completed") ||
      rows[0] ||
      null
    );
  }

  const now = new Date();
  const plans: Array<{
    label: string;
    machine: Machine | undefined;
    status: string;
    firstOff?: "pending" | "not_required";
    hoursAgo?: number;
  }> = [
    { label: "running", machine: machines[0], status: "running", hoursAgo: 2.5 },
    { label: "waiting/first-off", machine: machines[1], status: "paused", firstOff: "pending", hoursAgo: 1.2 },
    { label: "pending setup", machine: machines[2], status: "setup_pending" },
    { label: "running process", machine: processes[0], status: "running", hoursAgo: 0.75 },
    { label: "waiting process", machine: processes[1], status: "paused", firstOff: "pending", hoursAgo: 0.4 },
    { label: "pending process", machine: processes[2], status: "setup_ready" },
  ];

  console.log("\n=== Shop-floor demo: statuses ===\n");
  for (const plan of plans) {
    if (!plan.machine) {
      console.log(`skip ${plan.label}: no machine`);
      continue;
    }
    const a = await pickAssignment(plan.machine.id);
    if (!a) {
      console.log(`skip ${plan.label}: no assignment on ${plan.machine.name}`);
      continue;
    }
    a.schedulingStatus = plan.status as any;
    if (plan.firstOff) a.firstOffStatus = plan.firstOff;
    if (plan.hoursAgo != null) {
      const started = new Date(now.getTime() - plan.hoursAgo * 3600 * 1000);
      a.actualOperationStartTime = started;
      a.actualStartTime = started;
      a.startedAt = started;
    } else {
      a.actualSetupStartTime = a.actualSetupStartTime || now;
    }
    await assignmentRepo.save(a);
    console.log(
      `${plan.label}: machine=${plan.machine.name} (id=${plan.machine.id}) assignment=${a.id} status=${a.schedulingStatus}`
    );
  }

  // Ensure test machinists can open the demo workcenters
  const { UserMachine } = await import("../entity/UserMachine");
  const umRepo = AppDataSource.getRepository(UserMachine);
  const testUserIds = [6, 9]; // Terry / Harris from set-machinist-test-pins
  const demoMachineIds = [
    ...plans.map((p) => p.machine?.id).filter((id): id is number => !!id),
    ...machines.slice(0, 6).map((m) => m.id),
  ];
  for (const uid of testUserIds) {
    for (const mid of [...new Set(demoMachineIds)]) {
      const exists = await umRepo.findOne({ where: { user: { id: uid }, machine: { id: mid } } });
      if (!exists) {
        await umRepo.save(umRepo.create({ user: { id: uid } as any, machine: { id: mid } as any }));
      }
    }
  }

  console.log("\nDone. Refresh /machinist-portal to see mixed statuses.\n");
  console.log("Login with PIN 1111/2222 on a coloured card should open that job.\n");
  await AppDataSource.destroy();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
