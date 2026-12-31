import { AppDataSource } from "../../config/data-source";
import { Notification } from "../../entity/Notification";
import { WorkflowTag } from "../../entity/WorkflowTag";
import { WorkflowTagMembership } from "../../entity/WorkflowTagMembership";
import { getTagMembersOrdered } from "./workflowAvailability";

export type PriorityLabel = "High" | "Medium" | "Low";

export function priorityLabelFor(order: number, total: number): PriorityLabel {
  if (total <= 1) return "High";
  if (order <= 1) return "High";
  if (order >= total) return "Low";
  return "Medium";
}

export async function getEmployeeWorkflowTags(employeeId: number) {
  const memberships = await AppDataSource.getRepository(WorkflowTagMembership).find({
    where: { employeeId },
    relations: ["tag"],
    order: { priorityOrder: "ASC" },
  });

  const results = [];
  for (const m of memberships) {
    const total = await AppDataSource.getRepository(WorkflowTagMembership).count({
      where: { tagId: m.tagId },
    });
    results.push({
      tagId: m.tagId,
      tagName: m.tag?.name || `Tag #${m.tagId}`,
      membershipId: m.id,
      priorityOrder: m.priorityOrder,
      totalMembers: total,
      priorityLabel: priorityLabelFor(m.priorityOrder, total),
    });
  }
  return results;
}

/** Lower priorityOrder = higher rank in tag hierarchy. */
export async function canAssignWithinTag(
  assignerId: number,
  assigneeId: number,
  tagId: number
): Promise<boolean> {
  if (assignerId === assigneeId) return false;
  const members = await getTagMembersOrdered(tagId);
  const assigner = members.find((m) => m.employeeId === assignerId);
  const assignee = members.find((m) => m.employeeId === assigneeId);
  if (!assigner || !assignee) return false;
  return assigner.priorityOrder < assignee.priorityOrder;
}

export async function getLowerPriorityMembersInTag(assignerId: number, tagId: number) {
  const members = await getTagMembersOrdered(tagId);
  const assigner = members.find((m) => m.employeeId === assignerId);
  if (!assigner) return [];
  const total = members.length;
  return members
    .filter((m) => m.priorityOrder > assigner.priorityOrder)
    .map((m) => ({
      employeeId: m.employeeId,
      name: m.employee?.fullName || `User #${m.employeeId}`,
      priorityOrder: m.priorityOrder,
      priorityLabel: priorityLabelFor(m.priorityOrder, total),
    }));
}

export async function assignWorkflowTask(params: {
  assignerId: number;
  assigneeId: number;
  tagId: number;
  title: string;
  description?: string;
  entityType?: string;
  entityId?: number;
  sectionKey?: string;
  isAdmin?: boolean;
}) {
  const allowed =
    params.isAdmin ||
    (await canAssignWithinTag(params.assignerId, params.assigneeId, params.tagId));
  if (!allowed) {
    throw new Error("You can only assign tasks to lower-priority members in this tag");
  }

  const tag = await AppDataSource.getRepository(WorkflowTag).findOne({ where: { id: params.tagId } });
  const tagName = tag?.name || `Tag #${params.tagId}`;

  let actionUrl = "/dashboard";
  if (params.entityType && params.entityId) {
    switch (params.entityType) {
      case "customer":
        actionUrl = `/customers/edit/${params.entityId}`;
        break;
      case "quotation":
        actionUrl = `/quotations/edit/${params.entityId}`;
        break;
      case "sales_order":
        actionUrl = `/sales-orders/edit/${params.entityId}`;
        break;
      case "purchase_order":
        actionUrl = `/purchase-orders/edit/${params.entityId}`;
        break;
      case "vendor":
        actionUrl = `/vendors/edit/${params.entityId}`;
        break;
      case "rfq":
        actionUrl = `/rfqs/edit/${params.entityId}`;
        break;
    }
  }

  const repo = AppDataSource.getRepository(Notification);
  await repo.save(
    repo.create({
      userId: params.assigneeId,
      message: params.title,
      type: "workflow_task",
      icon: "task",
      meta: {
        tagId: params.tagId,
        tagName,
        description: params.description || null,
        assignedBy: params.assignerId,
        entityType: params.entityType || null,
        entityId: params.entityId || null,
        sectionKey: params.sectionKey || null,
        taskStatus: "pending",
        actionUrl,
      },
      isRead: 0,
    })
  );

  return { ok: true };
}
