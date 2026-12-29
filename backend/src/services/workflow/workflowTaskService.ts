import { In } from "typeorm";
import { AppDataSource } from "../../config/data-source";
import { Notification } from "../../entity/Notification";
import { canEditSectionWithHierarchy, isSectionWorkSettled } from "./hierarchyEditService";
import { usesTaskEngine, type WorkflowEntityType } from "./sectionCatalog";
import { listTasks } from "./workflowTaskEngine";
import { loadEntity } from "./completionStrategies";
import { entityActionUrl } from "./entityWorkflowLoader";
import { isTaskLate } from "./taskScheduleMeta";

/** Personal actionable tasks only — not team broadcast notifications. */
const ACTIONABLE_TASK_TYPES = ["your_turn"];

export type WorkflowTaskItem = {
  id: number;
  /** "task" = a workflow_tasks row; otherwise the id is a notification id. */
  source?: "task";
  message: string;
  type: string;
  taskStatus: "pending" | "processing" | "completed";
  createdAt: string;
  assignedDate?: string;
  dueDate?: string;
  isLate?: boolean;
  pendingSectionKeys?: string[];
  entityType?: string;
  entityId?: number;
  sectionKey?: string;
  actionUrl?: string;
  tagName?: string;
  tagId?: number;
  canHandoff?: boolean;
  quotationNumber?: string;
  contractNo?: string;
};

export type WorkflowTaskBuckets = {
  today: WorkflowTaskItem[];
  late: WorkflowTaskItem[];
  all: WorkflowTaskItem[];
};

function taskStatusFromMeta(meta: Record<string, unknown>): WorkflowTaskItem["taskStatus"] {
  const s = String(meta.taskStatus || "pending").toLowerCase();
  if (s === "completed") return "completed";
  if (s === "processing") return "processing";
  return "pending";
}

function actionUrlFromMeta(meta: Record<string, unknown>): string | undefined {
  if (typeof meta.actionUrl === "string" && meta.actionUrl) return meta.actionUrl;
  const entityType = String(meta.entityType || "") as WorkflowEntityType;
  const entityId = meta.entityId;
  if (!entityId || !entityType) return undefined;
  return entityActionUrl(entityType, Number(entityId));
}

function taskDedupeKey(meta: Record<string, unknown>): string {
  return `${meta.entityType || ""}:${meta.entityId || ""}:${meta.sectionKey || ""}:${meta.workflowStep || ""}`;
}

function splitTaskBuckets(tasks: WorkflowTaskItem[]): WorkflowTaskBuckets {
  const late = tasks.filter((t) => t.isLate);
  const today = tasks.filter((t) => !t.isLate);
  return { today, late, all: tasks };
}

async function buildWorkflowTaskList(
  userId: number,
  includeCompleted: boolean,
  userRole?: string
): Promise<WorkflowTaskItem[]> {
  const repo = AppDataSource.getRepository(Notification);
  const rows = await repo.find({
    where: { userId, type: In(ACTIONABLE_TASK_TYPES) },
    order: { createdAt: "DESC" },
    take: 80,
  });

  const seen = new Set<string>();
  const tasks: WorkflowTaskItem[] = [];

  for (const n of rows) {
    const meta = (n.meta || {}) as Record<string, unknown>;
    const status = taskStatusFromMeta(meta);
    if (!includeCompleted && status === "completed") continue;

    if (n.type !== "your_turn") continue;
    if (meta.taskStatus === "info") continue;
    // Quotation work lives in workflow_tasks now.
    if (usesTaskEngine(String(meta.entityType || "")) && meta.sectionKey) continue;

    const dedupe = taskDedupeKey(meta);
    if (seen.has(dedupe)) continue;

    if (
      meta.entityType === "quotation" &&
      meta.entityId &&
      !meta.sectionKey &&
      n.type === "your_turn"
    ) {
      try {
        const q = await loadEntity("quotation", Number(meta.entityId));
        const st = String(q?.status || "").toLowerCase();
        if (st === "pending" || st === "sent" || st === "ready") {
          if (status !== "completed") {
            n.meta = { ...meta, taskStatus: "completed", completedAt: new Date().toISOString() };
            await repo.save(n);
          }
          continue;
        }
      } catch {
        /* ignore */
      }
    }

    if (
      meta.entityType &&
      meta.entityId &&
      meta.sectionKey &&
      (await isSectionWorkSettled(
        String(meta.entityType) as WorkflowEntityType,
        Number(meta.entityId),
        String(meta.sectionKey)
      ))
    ) {
      if (status !== "completed") {
        n.meta = { ...meta, taskStatus: "completed", completedAt: new Date().toISOString() };
        await repo.save(n);
      }
      continue;
    }

    seen.add(dedupe);

    let canHandoff = false;
    if (
      n.type === "your_turn" &&
      status === "pending" &&
      meta.entityType &&
      meta.entityId &&
      meta.sectionKey
    ) {
      try {
        const access = await canEditSectionWithHierarchy({
          userId,
          entityType: String(meta.entityType) as WorkflowEntityType,
          entityId: Number(meta.entityId),
          sectionKey: String(meta.sectionKey),
          userRole,
        });
        canHandoff = Boolean(access.canHandoff);
      } catch {
        canHandoff = false;
      }
    }

    let quotationNumber =
      meta.quotationNumber != null ? String(meta.quotationNumber) : undefined;
    if (!quotationNumber && meta.entityType === "quotation" && meta.entityId) {
      try {
        const q = await loadEntity("quotation", Number(meta.entityId));
        quotationNumber = q?.quotation_number ? String(q.quotation_number) : undefined;
      } catch {
        /* ignore */
      }
    }

    let contractNo = meta.contractNo != null ? String(meta.contractNo) : undefined;
    if (!contractNo && meta.entityType === "contract" && meta.entityId) {
      try {
        const c = await loadEntity("contract", Number(meta.entityId));
        contractNo = c?.contractNo ? String(c.contractNo) : undefined;
      } catch {
        /* ignore */
      }
    }

    let displayMessage = n.message;
    if (quotationNumber) {
      displayMessage = displayMessage
        .replace(new RegExp(`${meta.entityType}\\s*#${meta.entityId}`, "gi"), `Quotation ${quotationNumber}`)
        .replace(new RegExp(`Quotation\\s+${meta.entityId}\\b`, "gi"), `Quotation ${quotationNumber}`);
    }
    if (contractNo) {
      displayMessage = displayMessage
        .replace(new RegExp(`Contract\\s+#${meta.entityId}\\b`, "gi"), `Contract ${contractNo}`)
        .replace(new RegExp(`contract\\s*#${meta.entityId}`, "gi"), `Contract ${contractNo}`);
    }

    const pendingSectionKeys = Array.isArray(meta.pendingSectionKeys)
      ? (meta.pendingSectionKeys as string[])
      : undefined;

    tasks.push({
      id: n.id,
      message: displayMessage,
      type: n.type,
      taskStatus: status,
      createdAt: n.createdAt?.toISOString?.() || new Date().toISOString(),
      assignedDate: meta.assignedDate ? String(meta.assignedDate) : undefined,
      dueDate: meta.dueDate ? String(meta.dueDate) : undefined,
      isLate: isTaskLate(meta),
      pendingSectionKeys,
      entityType: meta.entityType ? String(meta.entityType) : undefined,
      entityId: meta.entityId ? Number(meta.entityId) : undefined,
      sectionKey: meta.sectionKey ? String(meta.sectionKey) : undefined,
      actionUrl: actionUrlFromMeta(meta),
      tagName: meta.tagName ? String(meta.tagName) : undefined,
      tagId: meta.tagId ? Number(meta.tagId) : undefined,
      canHandoff,
      quotationNumber,
      contractNo,
    });

    if (tasks.length >= 20) break;
  }

  for (const t of await listTasks({ userId, scope: "mine" })) {
    tasks.push({
      id: t.id,
      source: "task",
      message: `${t.entityLabel}: ${t.targetLabel}`,
      type: "your_turn",
      taskStatus: t.status === "processing" ? "processing" : "pending",
      createdAt: new Date(t.assignedAt).toISOString(),
      entityType: t.entityType,
      entityId: t.entityId,
      sectionKey: t.sectionKey,
      actionUrl: t.actionUrl,
      tagName: t.tagName,
      tagId: t.tagId,
      canHandoff: false,
    });
  }
  return tasks;
}

export async function listMyWorkflowTasks(
  userId: number,
  includeCompleted = false,
  userRole?: string
) {
  return buildWorkflowTaskList(userId, includeCompleted, userRole);
}

export async function listMyWorkflowTaskBuckets(
  userId: number,
  includeCompleted = false,
  userRole?: string
): Promise<WorkflowTaskBuckets> {
  const all = await buildWorkflowTaskList(userId, includeCompleted, userRole);
  return splitTaskBuckets(all);
}

export async function updateWorkflowTaskStatus(
  userId: number,
  notificationId: number,
  taskStatus: "pending" | "processing" | "completed"
) {
  const repo = AppDataSource.getRepository(Notification);
  const n = await repo.findOne({ where: { id: notificationId, userId } });
  if (!n) throw new Error("Task not found");
  if (!ACTIONABLE_TASK_TYPES.includes(n.type)) throw new Error("Not a workflow task");
  const meta = (n.meta || {}) as Record<string, unknown>;
  n.meta = {
    ...meta,
    taskStatus,
    ...(taskStatus === "completed" ? { completedAt: new Date().toISOString() } : {}),
  };
  await repo.save(n);
  return { ok: true };
}
