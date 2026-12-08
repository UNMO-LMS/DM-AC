import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { Machine } from "../entity/Machine";

export interface MachineLoadRow {
  machineId: number;
  machineName: string;
  machineCode: string;
  status: string;
  activeAssignments: number;
  pendingAssignments: number;
  estimatedMinutesAssigned: number;
}

const ACTIVE_STATUSES = ["setup_ready", "running", "paused"];
const PENDING_STATUSES = ["pending", "scheduled", "setup_pending"];

export async function buildMachineUtilization(): Promise<MachineLoadRow[]> {
  const machineRepo = AppDataSource.getRepository(Machine);
  const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);

  const machines = await machineRepo.find({
    where: { category: "machine" },
    order: { name: "ASC" },
  });

  const assignments = await assignmentRepo
    .createQueryBuilder("a")
    .leftJoinAndSelect("a.machine", "machine")
    .where("a.scheduling_status NOT IN (:...closed)", { closed: ["completed", "cancelled"] })
    .getMany();

  const byMachine = new Map<number, JobScheduleAssignment[]>();
  for (const a of assignments) {
    const mid = a.machine?.id;
    if (!mid) continue;
    const list = byMachine.get(mid) || [];
    list.push(a);
    byMachine.set(mid, list);
  }

  return machines.map((m) => {
    const list = byMachine.get(m.id) || [];
    let active = 0;
    let pending = 0;
    let estimatedMinutes = 0;
    for (const a of list) {
      if (ACTIVE_STATUSES.includes(a.schedulingStatus)) active++;
      if (PENDING_STATUSES.includes(a.schedulingStatus)) pending++;
      estimatedMinutes +=
        (a.setupTimeMinutes ?? 0) +
        (a.estimatedRuntimeMinutes ?? a.actualRuntimeMinutes ?? 0);
    }
    return {
      machineId: m.id,
      machineName: m.name,
      machineCode: m.code,
      status: m.status,
      activeAssignments: active,
      pendingAssignments: pending,
      estimatedMinutesAssigned: estimatedMinutes,
    };
  });
}
