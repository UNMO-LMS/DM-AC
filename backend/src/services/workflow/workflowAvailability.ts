import { AppDataSource } from "../../config/data-source";
import { MachinistAbsence } from "../../entity/MachinistAbsence";
import { User } from "../../entity/User";
import { WorkflowTagMembership } from "../../entity/WorkflowTagMembership";

export async function userHasWorkflowTag(userId: number, tagId: number): Promise<boolean> {
  const count = await AppDataSource.getRepository(WorkflowTagMembership).count({
    where: { tagId, employeeId: userId },
  });
  return count > 0;
}

export async function getTagMembersOrdered(tagId: number) {
  return AppDataSource.getRepository(WorkflowTagMembership).find({
    where: { tagId },
    relations: ["employee"],
    order: { priorityOrder: "ASC", id: "ASC" },
  });
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Unavailable = blocked account OR overlapping absence (machinist absences / calendar leave). */
export async function isEmployeeUnavailable(employeeId: number): Promise<boolean> {
  const user = await AppDataSource.getRepository(User).findOne({
    where: { id: employeeId },
    select: ["id", "approvalStatus"],
  });
  if (!user) return true;
  if (user.approvalStatus === "blocked") return true;

  const today = todayIso();

  try {
    const absences = await AppDataSource.getRepository(MachinistAbsence)
      .createQueryBuilder("a")
      .where("a.machinist_id = :employeeId", { employeeId })
      .andWhere("a.approval_status = :st", { st: "approved" })
      .andWhere("a.start_date <= :today", { today })
      .andWhere("a.end_date >= :today", { today })
      .getCount();
    if (absences > 0) return true;
  } catch {
    /* ignore */
  }

  return false;
}

export async function firstAvailableInTag(tagId: number) {
  const members = await getTagMembersOrdered(tagId);
  for (const m of members) {
    if (!(await isEmployeeUnavailable(m.employeeId))) {
      return m;
    }
  }
  return null;
}
