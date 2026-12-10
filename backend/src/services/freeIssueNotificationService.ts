import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { Item } from "../entity/Item";

async function getAdminDirectorUserIds(): Promise<number[]> {
  const users = await AppDataSource.getRepository(User).find({
    where: { role: In(["admin", "director"]) },
    select: ["id"],
  });
  return users.map((u) => u.id);
}

async function getMachinistUserIdsForJob(materialJobId: number): Promise<number[]> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const jobIds = new Set<number>([materialJobId]);
  const children = await jobRepo.find({
    where: { parentJobId: materialJobId },
    select: ["id"],
  });
  for (const child of children) jobIds.add(child.id);

  const assignments = await AppDataSource.getRepository(JobScheduleAssignment)
    .createQueryBuilder("a")
    .leftJoin("a.job", "job")
    .where("job.id IN (:...jobIds)", { jobIds: [...jobIds] })
    .andWhere("a.responsibleUserId IS NOT NULL")
    .select(["a.id", "a.responsibleUserId"])
    .getMany();

  const ids = new Set<number>();
  for (const a of assignments) {
    if (a.responsibleUserId) ids.add(a.responsibleUserId);
  }
  return [...ids];
}

async function saveNotifications(
  userIds: number[],
  payload: {
    message: string;
    type: string;
    icon: string;
    meta: Record<string, unknown>;
  }
): Promise<void> {
  if (userIds.length === 0) return;
  const unique = [...new Set(userIds)];
  const repo = AppDataSource.getRepository(Notification);
  await repo.save(
    unique.map((userId) =>
      repo.create({
        userId,
        message: payload.message,
        type: payload.type,
        icon: payload.icon,
        meta: payload.meta,
      })
    )
  );
}

/** Machinist reported customer free-issue material destroyed — notify admins/directors. */
export async function notifyFreeIssueMaterialDestroyed(params: {
  materialJobId: number;
  jobNumber?: string | null;
  itemId: number;
  quantity: number;
  reporterName: string;
  halted: boolean;
  assignmentId?: number | null;
}): Promise<void> {
  const item = await AppDataSource.getRepository(Item).findOne({ where: { id: params.itemId } });
  const itemName = item?.itemName || `Item #${params.itemId}`;
  const jobRef = params.jobNumber || `#${params.materialJobId}`;
  const action = params.halted ? "Operation halted — replacement decision required." : "Operation continued — admin decision required.";

  const adminIds = await getAdminDirectorUserIds();
  await saveNotifications(adminIds, {
    message: `🛑 Free-issue material destroyed on Job ${jobRef}: ${params.quantity} × ${itemName} (${params.reporterName}). ${action}`,
    type: "free_issue_material_destroyed",
    icon: "🛑",
    meta: {
      jobId: params.materialJobId,
      itemId: params.itemId,
      quantity: params.quantity,
      halted: params.halted,
      assignmentId: params.assignmentId ?? null,
      actionUrl: `/app/jobs/edit/${params.materialJobId}?openAllocationHistory=1`,
    },
  });
}

/** Blank PO replacement received on GRN — notify admins only (allocate before unlock). */
export async function notifyFreeIssueReplacementReceived(params: {
  materialJobId: number;
  jobNumber?: string | null;
  poNumber?: string | null;
  grnNumber?: string | null;
  lines: Array<{ itemId: number; quantity: number }>;
}): Promise<void> {
  const jobRef = params.jobNumber || `#${params.materialJobId}`;
  const lineText = params.lines.map((l) => `${l.quantity} × item #${l.itemId}`).join(", ");
  const adminIds = await getAdminDirectorUserIds();

  await saveNotifications(adminIds, {
    message: `📦 Blank PO replacement received for Job ${jobRef} (${params.poNumber || "Blank PO"} / ${params.grnNumber || "GRN"}): ${lineText}. Allocate replacement to unlock the operation.`,
    type: "free_issue_replacement_received",
    icon: "📦",
    meta: {
      jobId: params.materialJobId,
      poNumber: params.poNumber ?? null,
      grnNumber: params.grnNumber ?? null,
      actionUrl: `/app/jobs/edit/${params.materialJobId}?openAllocationHistory=1`,
    },
  });
}

/** Admin allocated replacement to job — notify admins + responsible machinists. */
export async function notifyFreeIssueReplacementAllocated(params: {
  materialJobId: number;
  jobNumber?: string | null;
  actorName: string;
  lines: Array<{ itemId: number; quantity: number }>;
}): Promise<void> {
  const jobRef = params.jobNumber || `#${params.materialJobId}`;
  const lineText = params.lines.map((l) => `${l.quantity} × item #${l.itemId}`).join(", ");
  const adminIds = await getAdminDirectorUserIds();
  const machinistIds = await getMachinistUserIdsForJob(params.materialJobId);
  const recipientIds = [...new Set([...adminIds, ...machinistIds])];

  await saveNotifications(recipientIds, {
    message: `✅ Replacement allocated on Job ${jobRef} by ${params.actorName}: ${lineText}. Operation can resume.`,
    type: "free_issue_replacement_allocated",
    icon: "✅",
    meta: {
      jobId: params.materialJobId,
      actorName: params.actorName,
      actionUrl: `/app/jobs/edit/${params.materialJobId}?tab=routing`,
    },
  });
}
