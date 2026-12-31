/**
 * Tagged work for records whose screen has full tag support (see recordAdapters).
 * One row per record + tagged target; the queue, passing and alerts all read from it.
 */
import { In, IsNull } from "typeorm";
import { AppDataSource } from "../../config/data-source";
import { EntitySectionTagRule } from "../../entity/EntitySectionTagRule";
import { Notification } from "../../entity/Notification";
import { RecordEditHistory } from "../../entity/RecordEditHistory";
import { WorkflowTagMembership } from "../../entity/WorkflowTagMembership";
import { WorkflowTask } from "../../entity/WorkflowTask";
import { WorkflowTaskEvent, type WorkflowTaskEventAction } from "../../entity/WorkflowTaskEvent";
import { resolveActorName } from "../recordHistoryService";
import { recordAdapter, type LoadedRecord } from "./recordAdapters";
import {
  ENTITY_CATEGORY_LABELS,
  ENTITY_SECTIONS,
  sectionDef,
  targetLabel,
  usesTaskEngine,
  type WorkflowEntityType,
} from "./sectionCatalog";
import {
  findEditProblems,
  groupTargets,
  resolveTarget,
  reviewChanges,
  targetKey,
  targetProgress,
  type EditFinding,
  type RecordState,
  type ReviewChange,
  type TargetMap,
} from "./tagRuleResolver";
import { isEmployeeUnavailable } from "./workflowAvailability";

const OPEN = ["pending", "processing"] as const;
/** Autosave fires often: tell people once per editing session, not once per save. */
const ALERT_QUIET_MS = 30 * 60 * 1000;
/** Lets the save that follows a create (line items) land before anyone is told. */
const NOTICE_DELAY_MS = 20 * 1000;

const isManager = (role?: string | null) => role === "admin" || role === "director";
/** Only the Director may act against a tag's order. Admins in a tag follow it like everyone else. */
const overridesTagOrder = (role?: string | null) => role === "director";
const clip = (s: string, max = 255) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
const tasksRepo = () => AppDataSource.getRepository(WorkflowTask);

/* ------------------------------- loading ------------------------------- */

export async function loadTargets(entityType: string): Promise<TargetMap> {
  const rows = await AppDataSource.getRepository(EntitySectionTagRule).find({
    where: { entityType: entityType as WorkflowEntityType },
    relations: ["requiredTag"],
    order: { id: "ASC" },
  });
  return groupTargets(rows);
}

export async function loadUserTagIds(userId: number): Promise<Set<number>> {
  const rows = await AppDataSource.getRepository(WorkflowTagMembership).find({ where: { employeeId: userId } });
  return new Set(rows.map((r) => r.tagId));
}

/* ------------------------------- who gets the task ------------------------------- */

/** Highest-priority person in the tag who is not blocked or on leave. */
function createAssigneePicker() {
  const byTag = new Map<number, Promise<{ members: Set<number>; first: number | null }>>();
  return (tagId: number) => {
    let hit = byTag.get(tagId);
    if (!hit) {
      hit = (async () => {
        const members = await AppDataSource.getRepository(WorkflowTagMembership).find({
          where: { tagId },
          order: { priorityOrder: "ASC", id: "ASC" },
        });
        let first: number | null = null;
        for (const m of members) {
          if (!(await isEmployeeUnavailable(m.employeeId))) {
            first = m.employeeId;
            break;
          }
        }
        return { members: new Set(members.map((m) => m.employeeId)), first };
      })();
      byTag.set(tagId, hit);
    }
    return hit;
  };
}
type AssigneePicker = ReturnType<typeof createAssigneePicker>;

async function logEvent(
  taskId: number,
  action: WorkflowTaskEventAction,
  extra: Partial<Pick<WorkflowTaskEvent, "actorId" | "fromUserId" | "toUserId" | "note">> = {}
) {
  const repo = AppDataSource.getRepository(WorkflowTaskEvent);
  await repo.save(repo.create({ taskId, action, ...extra }));
}

/* ------------------------------- keeping tasks in step with the record ------------------------------- */

async function syncRecord(params: {
  entityType: WorkflowEntityType;
  entityId: number;
  record: LoadedRecord;
  targets: TargetMap;
  pick: AssigneePicker;
  actorId: number | null;
  review?: Map<string, ReviewChange>;
}): Promise<void> {
  const { entityType, entityId, record, targets, pick, actorId, review } = params;
  const repo = tasksRepo();
  const existing = await repo.find({ where: { entityType, entityId } });
  const byKey = new Map(existing.map((t) => [targetKey(t.sectionKey, t.fieldKey), t]));
  const now = new Date();

  for (const target of targets.values()) {
    const progress = targetProgress(entityType, target, targets, record.state);
    if (!progress) continue;
    const key = targetKey(target.sectionKey, target.fieldKey);
    const task = byKey.get(key);
    byKey.delete(key);
    const change = review?.get(key);
    let toCheck = change?.clear ? [] : [...(task?.reviewFields || [])];
    for (const label of change?.add || []) if (!toCheck.includes(label)) toCheck.push(label);
    const needsCheck = toCheck.length > 0 && !record.closed;

    if (!task) {
      if ((progress.complete && !needsCheck) || record.closed) continue;
      const tagId = target.tagIds[0]!;
      const { first } = await pick(tagId);
      // Two saves can race here; the unique key decides which one creates the row.
      const result = await repo
        .createQueryBuilder()
        .insert()
        .orIgnore()
        .values({
          entityType,
          entityId,
          sectionKey: target.sectionKey,
          fieldKey: target.fieldKey,
          tagId,
          assigneeId: first,
          status: "pending",
          entityLabel: clip(record.label),
          entitySubtitle: record.subtitle ? clip(record.subtitle) : null,
          missingFields: progress.missing,
          reviewFields: needsCheck ? toCheck : null,
          createdBy: actorId,
          assignedAt: now,
        })
        .execute();
      if (result.raw?.affectedRows > 0 && result.raw?.insertId) {
        await logEvent(Number(result.raw.insertId), "assigned", { actorId, toUserId: first });
      }
      continue;
    }

    const before = { status: task.status, assigneeId: task.assigneeId };
    task.entityLabel = clip(record.label);
    task.entitySubtitle = record.subtitle ? clip(record.subtitle) : null;
    task.missingFields = progress.missing;
    task.reviewFields = needsCheck ? toCheck : null;
    // New details to check reopen work someone had marked done.
    if (change?.add.length) task.completedManually = false;

    const done = !needsCheck && (progress.complete || (task.completedManually && task.status === "completed"));
    if (done) {
      if (task.status !== "completed") {
        task.status = "completed";
        task.completedAt = now;
      }
    } else if (record.closed) {
      if (task.status !== "completed") task.status = "cancelled";
    } else {
      if (task.status === "completed" || task.status === "cancelled") {
        task.status = "pending";
        task.completedAt = null;
        task.notifiedAt = null;
      }
      if (!target.tagIds.includes(task.tagId)) task.tagId = target.tagIds[0]!;
      const { members, first } = await pick(task.tagId);
      if (task.assigneeId == null || !members.has(task.assigneeId)) {
        if (task.assigneeId !== first) {
          task.assigneeId = first;
          task.assignedAt = now;
          task.notifiedAt = null;
          task.passedBy = null;
          task.passNote = null;
        }
      }
    }
    await repo.save(task);
    if (before.status !== task.status) {
      const action: WorkflowTaskEventAction =
        task.status === "completed" ? "completed" : task.status === "cancelled" ? "cancelled" : "reopened";
      await logEvent(task.id, action, { actorId });
    } else if (before.assigneeId !== task.assigneeId) {
      await logEvent(task.id, "assigned", { actorId, fromUserId: before.assigneeId, toUserId: task.assigneeId });
    }
  }

  // The tag was taken off this section or field.
  for (const orphan of byKey.values()) {
    if (!OPEN.includes(orphan.status as (typeof OPEN)[number])) continue;
    orphan.status = "cancelled";
    await repo.save(orphan);
    await logEvent(orphan.id, "cancelled", { actorId });
  }
}

/** Call after a record is saved. */
export async function syncRecordTasks(
  entityType: string,
  entityId: number,
  actorId: number | null,
  /** From a save: details copied from the customer, and what the user changed themselves. */
  saved?: { copiedKeys?: string[]; editedKeys?: string[] }
): Promise<void> {
  const adapter = usesTaskEngine(entityType) ? recordAdapter(entityType) : null;
  if (!adapter) return;
  const record = await adapter.loadOne(entityId);
  if (!record) return deleteRecordTasks(entityType, entityId);
  const targets = await loadTargets(entityType);
  const review =
    actorId && (saved?.copiedKeys?.length || saved?.editedKeys?.length)
      ? reviewChanges({
          entityType: entityType as WorkflowEntityType,
          targets,
          copiedKeys: saved.copiedKeys || [],
          editedKeys: saved.editedKeys || [],
          userTagIds: await loadUserTagIds(actorId),
        })
      : undefined;
  await syncRecord({
    entityType: entityType as WorkflowEntityType,
    entityId,
    record,
    targets,
    pick: createAssigneePicker(),
    actorId,
    review,
  });
  scheduleTaskNotice(entityType);
}

let fullSync: Promise<void> = Promise.resolve();

/** Call after tag rules or tag members change. Runs in the background, one at a time. */
export function queueFullSync(entityTypes: string[], actorId: number | null): void {
  for (const entityType of entityTypes) {
    if (!usesTaskEngine(entityType)) continue;
    fullSync = fullSync
      .then(() => syncAllOpenRecords(entityType, actorId))
      .catch((err) => console.warn("[Workflow] full task sync failed", err));
  }
}

/** Brings every open record into line with the current rules. */
export async function syncAllOpenRecords(entityType: string, actorId: number | null): Promise<void> {
  const adapter = usesTaskEngine(entityType) ? recordAdapter(entityType) : null;
  if (!adapter) return;
  const targets = await loadTargets(entityType);
  if (!targets.size) {
    // The last tag was taken off this screen: nothing is owed any more.
    const open = await tasksRepo().find({ where: { entityType, status: In([...OPEN]) } });
    for (const task of open) {
      task.status = "cancelled";
      await tasksRepo().save(task);
      await logEvent(task.id, "cancelled", { actorId });
    }
    return;
  }
  const records = await adapter.loadOpen();
  const pick = createAssigneePicker();
  for (const { id, record } of records) {
    await syncRecord({
      entityType: entityType as WorkflowEntityType,
      entityId: id,
      record,
      targets,
      pick,
      actorId,
    });
  }
  scheduleTaskNotice(entityType);
}

export async function deleteRecordTasks(entityType: string, entityId: number): Promise<void> {
  if (!usesTaskEngine(entityType)) return;
  await tasksRepo().delete({ entityType, entityId });
}

const STEP_REFRESH_MS = 5 * 60 * 1000;
let lastStepRefresh = 0;

function hasStepSections(entityType: string): boolean {
  return (ENTITY_SECTIONS[entityType as WorkflowEntityType] || []).some((s) => s.completion === "step");
}

/** Step work (jobs, shipping, receiving) changes outside the record's own screen. Re-check in the background. */
function refreshStepTasksNowAndThen() {
  if (Date.now() - lastStepRefresh < STEP_REFRESH_MS) return;
  lastStepRefresh = Date.now();
  queueFullSync(
    (Object.keys(ENTITY_SECTIONS) as WorkflowEntityType[]).filter(hasStepSections),
    null
  );
}

/* ------------------------------- telling people ------------------------------- */

export function recordUrl(entityType: string, entityId: number, sectionKey?: string): string {
  return recordAdapter(entityType)?.url(entityId, sectionKey) ?? "/my-work";
}

async function sendNotification(userId: number, type: string, icon: string, message: string, meta: Record<string, unknown>) {
  const repo = AppDataSource.getRepository(Notification);
  await repo.save(repo.create({ userId, type, icon, message: clip(message), meta, isRead: 0 }));
}

const noticeTimers = new Map<string, NodeJS.Timeout>();

function scheduleTaskNotice(entityType: string) {
  if (noticeTimers.has(entityType)) return;
  const timer = setTimeout(() => {
    noticeTimers.delete(entityType);
    sendPendingTaskNotices(entityType).catch((err) => console.warn("[Workflow] task notice failed", err));
  }, NOTICE_DELAY_MS);
  timer.unref?.();
  noticeTimers.set(entityType, timer);
}

/** One notification per person, however many tasks they were just given. */
export async function sendPendingTaskNotices(entityType: string): Promise<number> {
  const repo = tasksRepo();
  const waiting = await repo.find({
    where: { entityType, status: In([...OPEN]), notifiedAt: IsNull() },
    order: { id: "ASC" },
  });
  const byUser = new Map<number, WorkflowTask[]>();
  for (const t of waiting) {
    if (t.assigneeId == null) continue;
    byUser.set(t.assigneeId, [...(byUser.get(t.assigneeId) || []), t]);
  }
  const now = new Date();
  for (const [userId, tasks] of byUser) {
    // Claim first, so an overlapping run cannot send the same news twice.
    const claimed = await repo.update(
      { id: In(tasks.map((t) => t.id)), assigneeId: userId, notifiedAt: IsNull() },
      { notifiedAt: now }
    );
    if (!claimed.affected) continue;
    const records = new Set(tasks.map((t) => t.entityId));
    const first = tasks[0]!;
    const what = tasks.map((t) => targetLabel(t.entityType as WorkflowEntityType, t.sectionKey, t.fieldKey));
    const message =
      records.size === 1
        ? `${first.entityLabel} is waiting for you: ${what.join(", ")}`
        : `${tasks.length} tasks on ${records.size} records are waiting for you in My Work`;
    await sendNotification(userId, "workflow_task", "task", message, {
      entityType,
      entityId: records.size === 1 ? first.entityId : null,
      sectionKey: tasks.length === 1 ? first.sectionKey : null,
      taskStatus: "info",
      actionUrl:
        records.size === 1
          ? recordUrl(entityType, first.entityId, tasks.length === 1 ? first.sectionKey : undefined)
          : "/my-work",
    });
  }
  return byUser.size;
}

/* ------------------------------- checking an edit ------------------------------- */

async function loadOpenTasks(entityType: string, entityId: number) {
  const rows = entityId
    ? await tasksRepo().find({ where: { entityType, entityId, status: In([...OPEN]) }, relations: ["assignee"] })
    : [];
  return new Map(rows.map((t) => [targetKey(t.sectionKey, t.fieldKey), t]));
}

export async function checkEdit(params: {
  entityType: WorkflowEntityType;
  entityId: number;
  changedKeys: string[];
  userId: number | null;
  touchedSections?: string[];
}): Promise<EditFinding[]> {
  const { entityType, entityId, changedKeys, userId, touchedSections } = params;
  if (!userId || (!changedKeys.length && !touchedSections?.length)) return [];
  const targets = await loadTargets(entityType);
  if (!targets.size) return [];
  const [userTagIds, openTasks] = await Promise.all([loadUserTagIds(userId), loadOpenTasks(entityType, entityId)]);
  return findEditProblems({ entityType, targets, changedKeys, userId, userTagIds, openTasks, touchedSections });
}

const editedWhat = (entityType: WorkflowEntityType, f: EditFinding) => {
  const def = sectionDef(entityType, f.sectionKey);
  const fields = f.fieldKeys.map((k) => def?.fieldDefs?.find((d) => d.key === k)?.label || k);
  const section = targetLabel(entityType, f.sectionKey);
  return fields.length ? `${section} (${fields.join(", ")})` : section;
};

/** Message to return with a 403, or null when the save may go ahead. */
export function lockMessage(entityType: WorkflowEntityType, findings: EditFinding[]): string | null {
  const locked = findings.filter((f) => f.kind === "no_tag" && f.target.mode === "strict");
  if (!locked.length) return null;
  const f = locked[0]!;
  return `${editedWhat(entityType, f)} is locked to the ${f.target.tagNames.join(" / ")} tag. Nothing was saved.`;
}

/** Records edits made outside the tag or out of turn, and tells the owners. */
export async function reportEdits(params: {
  entityType: WorkflowEntityType;
  entityId: number;
  recordLabel: string;
  userId: number;
  findings: EditFinding[];
  /** "edited" for saves; "opened … for editing" where the save itself is not visible to us. */
  verb?: string;
}): Promise<string[]> {
  const { entityType, entityId, recordLabel, userId, findings, verb = "edited" } = params;
  if (!findings.length) return [];
  const history = AppDataSource.getRepository(RecordEditHistory);
  const actor = (await resolveActorName(userId)) || "Someone";
  const messages: string[] = [];

  for (const f of findings) {
    const fieldKey = f.fieldKeys.length === 1 ? f.fieldKeys[0]! : null;
    const what = editedWhat(entityType, f);
    const tagLabel = f.target.tagNames.join(" / ");
    const reason = f.kind === "no_tag" ? `not in the ${tagLabel} tag` : `not assigned to them (${tagLabel})`;

    const last = await history.findOne({
      where: {
        recordType: entityType,
        recordId: entityId,
        updatedByUserId: userId,
        wasTagViolation: true,
        sectionKey: f.sectionKey,
        summary: clip(`${verb} ${what}: ${reason}`, 500),
      },
      order: { id: "DESC" },
    });
    if (last && Date.now() - new Date(last.updatedAt).getTime() < ALERT_QUIET_MS) continue;

    await history.save(
      history.create({
        recordType: entityType,
        recordId: entityId,
        action: "updated",
        updatedBy: actor,
        updatedByUserId: userId,
        sectionKey: f.sectionKey,
        fieldKey,
        requiredTagId: f.target.tagIds[0] ?? null,
        wasTagViolation: true,
        summary: clip(`${verb} ${what}: ${reason}`, 500),
      })
    );

    let recipients: number[];
    if (f.kind === "out_of_turn") {
      recipients = f.assigneeId ? [f.assigneeId] : [];
    } else {
      const members = await AppDataSource.getRepository(WorkflowTagMembership).find({
        where: { tagId: In(f.target.tagIds) },
      });
      recipients = [...new Set(members.map((m) => m.employeeId))];
    }
    const message =
      f.kind === "no_tag"
        ? `${actor} ${verb} ${what} on ${recordLabel} without being in the ${tagLabel} tag`
        : `${actor} ${verb} ${what} on ${recordLabel} while it is assigned to you`;
    for (const to of recipients) {
      if (to === userId) continue;
      await sendNotification(to, "tag_violation", "warning", message, {
        entityType,
        entityId,
        sectionKey: f.sectionKey,
        fieldKey,
        kind: f.kind,
        tagName: tagLabel,
        actorUserId: userId,
        actionUrl: recordUrl(entityType, entityId, f.sectionKey),
      });
    }
    messages.push(
      f.kind === "no_tag"
        ? `You edited ${what}, which belongs to the ${tagLabel} tag. Its members have been notified.`
        : `You edited ${what} while it is assigned to someone else. They have been notified.`
    );
  }
  return messages;
}

/* ------------------------------- what the form shows ------------------------------- */

export async function getScreenAccess(userId: number, entityType: WorkflowEntityType, entityId: number | null) {
  // Jobs, despatch notes and GRNs can be made from other screens: bring this record's tasks up to date first.
  if (entityId && hasStepSections(entityType)) {
    await syncRecordTasks(entityType, entityId, null).catch((err) => console.warn("[Workflow] sync on open failed", err));
  }
  const [targets, userTagIds, openTasks] = await Promise.all([
    loadTargets(entityType),
    loadUserTagIds(userId),
    loadOpenTasks(entityType, entityId || 0),
  ]);
  const tagIds = [...new Set([...targets.values()].flatMap((t) => t.tagIds))];
  const memberships = tagIds.length
    ? await AppDataSource.getRepository(WorkflowTagMembership).find({
        where: { tagId: In(tagIds) },
        relations: ["employee"],
        order: { priorityOrder: "ASC", id: "ASC" },
      })
    : [];

  const describe = (sectionKey: string, fieldKey: string) => {
    const target = resolveTarget(targets, sectionKey, fieldKey);
    if (!target) return null;
    const task = openTasks.get(targetKey(target.sectionKey, target.fieldKey));
    const hasPermission = target.tagIds.some((id) => userTagIds.has(id));
    return {
      hasPermission,
      enforcementMode: target.mode,
      requiredTagIds: target.tagIds,
      requiredTagNames: target.tagNames,
      isFieldOverride: Boolean(fieldKey && target.fieldKey),
      inheritedFromPage: target.sectionKey === "_full_page",
      tags: target.tagIds.map((id, i) => ({
        id,
        name: target.tagNames[i]!,
        members: memberships
          .filter((m) => m.tagId === id)
          .map((m) => ({
            employeeId: m.employeeId,
            name: m.employee?.fullName || `User #${m.employeeId}`,
            avatarUrl: m.employee?.profileImage || null,
            avatarPresetId: m.employee?.avatarPresetId || null,
            priorityOrder: m.priorityOrder,
          })),
      })),
      task: task
        ? {
            id: task.id,
            status: task.status,
            tagId: task.tagId,
            assigneeId: task.assigneeId,
            assigneeName: task.assignee?.fullName || null,
            isMine: task.assigneeId === userId,
            toCheck: task.reviewFields || [],
          }
        : null,
    };
  };

  const sections: Record<string, NonNullable<ReturnType<typeof describe>>> = {};
  const fields: Record<string, NonNullable<ReturnType<typeof describe>>> = {};
  for (const def of ENTITY_SECTIONS[entityType] || []) {
    const s = describe(def.key, "");
    if (s) sections[def.key] = s;
    for (const f of def.fieldDefs || []) {
      if (!targets.has(targetKey(def.key, f.key))) continue;
      const d = describe(def.key, f.key);
      if (d) fields[targetKey(def.key, f.key)] = d;
    }
  }
  // Fields filled from the customer that their owning tag has not checked yet.
  const fromCustomer: Record<string, string[]> = {};
  for (const def of ENTITY_SECTIONS[entityType] || []) {
    for (const f of def.fieldDefs || []) {
      const target = resolveTarget(targets, def.key, f.key);
      const task = target && openTasks.get(targetKey(target.sectionKey, target.fieldKey));
      if (target && task?.reviewFields?.includes(f.label)) fromCustomer[targetKey(def.key, f.key)] = target.tagNames;
    }
  }
  const page = targets.get(targetKey("_full_page"));
  return {
    sections,
    fields,
    fromCustomer,
    pageTags: page ? page.tagIds.map((id, i) => ({ id, name: page.tagNames[i]! })) : [],
    allPageTags: tagIds.map((id) => ({
      id,
      name: [...targets.values()].map((t) => t.tagNames[t.tagIds.indexOf(id)]).find(Boolean) || `Tag #${id}`,
    })),
  };
}

/* ------------------------------- the queue ------------------------------- */

export type TaskScope = "mine" | "team" | "all";

export async function listTasks(params: {
  userId: number;
  role?: string | null;
  scope: TaskScope;
  status?: "open" | "completed";
}) {
  const { userId, role, scope, status = "open" } = params;
  refreshStepTasksNowAndThen();
  const memberships = await AppDataSource.getRepository(WorkflowTagMembership).find({ where: { employeeId: userId } });
  const myPriority = new Map(memberships.map((m) => [m.tagId, m.priorityOrder]));

  const qb = tasksRepo()
    .createQueryBuilder("t")
    .innerJoinAndSelect("t.tag", "tag")
    .leftJoinAndSelect("t.assignee", "assignee")
    .where("t.status IN (:...st)", { st: status === "open" ? [...OPEN] : ["completed"] });
  if (scope === "mine") {
    qb.andWhere("t.assignee_id = :userId", { userId });
  } else if (scope === "team") {
    if (!myPriority.size) return [];
    qb.andWhere("t.tag_id IN (:...tagIds)", { tagIds: [...myPriority.keys()] }).andWhere(
      "(t.assignee_id IS NULL OR t.assignee_id <> :userId)",
      { userId }
    );
  } else if (!isManager(role)) {
    return [];
  }
  if (status === "completed") qb.orderBy("t.completed_at", "DESC").take(200);
  else qb.orderBy("t.assigned_at", "ASC").addOrderBy("t.id", "ASC");
  const rows = await qb.getMany();

  const allMembers = rows.length
    ? await AppDataSource.getRepository(WorkflowTagMembership).find({
        where: { tagId: In([...new Set(rows.map((r) => r.tagId))]) },
      })
    : [];
  const priorityOf = new Map(allMembers.map((m) => [`${m.tagId}:${m.employeeId}`, m.priorityOrder]));
  const passerIds = [...new Set(rows.map((r) => r.passedBy).filter((x): x is number => x != null))];
  const passers = new Map<number, string>();
  for (const id of passerIds) passers.set(id, (await resolveActorName(id)) || "a colleague");

  return rows.map((t) => ({
    id: t.id,
    entityType: t.entityType,
    entityTypeLabel: ENTITY_CATEGORY_LABELS[t.entityType as WorkflowEntityType] || t.entityType,
    entityId: t.entityId,
    entityLabel: t.entityLabel || `#${t.entityId}`,
    entitySubtitle: t.entitySubtitle,
    sectionKey: t.sectionKey,
    fieldKey: t.fieldKey,
    targetLabel: targetLabel(t.entityType as WorkflowEntityType, t.sectionKey, t.fieldKey),
    missing: t.missingFields || [],
    toCheck: t.reviewFields || [],
    tagId: t.tagId,
    tagName: t.tag.name,
    status: t.status,
    assignee: t.assignee
      ? {
          id: t.assignee.id,
          name: t.assignee.fullName,
          avatarUrl: t.assignee.profileImage || null,
          avatarPresetId: t.assignee.avatarPresetId || null,
        }
      : null,
    assignedAt: t.assignedAt,
    completedAt: t.completedAt,
    passedByName: t.passedBy != null ? passers.get(t.passedBy) || null : null,
    passNote: t.passNote,
    canPass:
      status === "open" &&
      mayPass({
        userId,
        role,
        assigneeId: t.assigneeId,
        userPriority: myPriority.get(t.tagId) ?? null,
        assigneePriority: t.assigneeId != null ? priorityOf.get(`${t.tagId}:${t.assigneeId}`) ?? null : null,
      }),
    actionUrl: recordUrl(t.entityType, t.entityId, t.sectionKey),
  }));
}

/** The holder, anyone above the holder in the tag, or the Director. Unheld work: any member. */
export function mayPass(p: {
  userId: number;
  role?: string | null;
  assigneeId: number | null;
  userPriority: number | null;
  assigneePriority: number | null;
}): boolean {
  if (overridesTagOrder(p.role) || p.assigneeId === p.userId) return true;
  if (p.userPriority == null) return false;
  return p.assigneeId == null || p.assigneePriority == null || p.userPriority < p.assigneePriority;
}

export async function passTasks(params: {
  userId: number;
  role?: string | null;
  taskIds: number[];
  toEmployeeId: number;
  note?: string | null;
}): Promise<{ passed: number; toName: string; skipped: Array<{ id: number; reason: string }> }> {
  const { userId, role, toEmployeeId } = params;
  const ids = [...new Set(params.taskIds)].slice(0, 500);
  const note = params.note ? clip(params.note.trim(), 500) || null : null;
  const tasks = ids.length ? await tasksRepo().find({ where: { id: In(ids) } }) : [];
  if (!tasks.length) throw new Error("No tasks selected");
  if (await isEmployeeUnavailable(toEmployeeId)) throw new Error("That person is blocked or on leave today");

  const memberships = await AppDataSource.getRepository(WorkflowTagMembership).find({
    where: { tagId: In([...new Set(tasks.map((t) => t.tagId))]) },
  });
  const priority = (tagId: number, employeeId: number | null) =>
    memberships.find((m) => m.tagId === tagId && m.employeeId === employeeId)?.priorityOrder ?? null;

  const skipped: Array<{ id: number; reason: string }> = [];
  const moved: WorkflowTask[] = [];
  const now = new Date();
  for (const t of tasks) {
    if (!OPEN.includes(t.status as (typeof OPEN)[number])) {
      skipped.push({ id: t.id, reason: "Already finished" });
      continue;
    }
    if (t.assigneeId === toEmployeeId) {
      skipped.push({ id: t.id, reason: "Already theirs" });
      continue;
    }
    if (priority(t.tagId, toEmployeeId) == null) {
      skipped.push({ id: t.id, reason: "Not in this tag" });
      continue;
    }
    const allowed = mayPass({
      userId,
      role,
      assigneeId: t.assigneeId,
      userPriority: priority(t.tagId, userId),
      assigneePriority: priority(t.tagId, t.assigneeId),
    });
    if (!allowed) {
      skipped.push({ id: t.id, reason: "Assigned to someone else" });
      continue;
    }
    // Conditional on the current holder, so two people passing at once cannot both win.
    const res = await tasksRepo().update(
      { id: t.id, status: In([...OPEN]), assigneeId: t.assigneeId == null ? IsNull() : t.assigneeId },
      { assigneeId: toEmployeeId, status: "pending", passedBy: userId, passNote: note, assignedAt: now, notifiedAt: now }
    );
    if (!res.affected) {
      skipped.push({ id: t.id, reason: "Changed by someone else just now" });
      continue;
    }
    await logEvent(t.id, "passed", { actorId: userId, fromUserId: t.assigneeId, toUserId: toEmployeeId, note });
    moved.push(t);
  }

  const toName = (await resolveActorName(toEmployeeId)) || "your colleague";
  if (moved.length && toEmployeeId !== userId) {
    const from = (await resolveActorName(userId)) || "A colleague";
    const one = moved.length === 1 ? moved[0]! : null;
    const message = one
      ? `${from} passed you ${targetLabel(one.entityType as WorkflowEntityType, one.sectionKey, one.fieldKey)} on ${one.entityLabel}`
      : `${from} passed you ${moved.length} tasks`;
    await sendNotification(toEmployeeId, "handoff", "task", note ? `${message}: “${note}”` : message, {
      entityType: one?.entityType ?? null,
      entityId: one?.entityId ?? null,
      sectionKey: one?.sectionKey ?? null,
      fromEmployeeId: userId,
      fromEmployeeName: from,
      taskStatus: "info",
      actionUrl: one ? recordUrl(one.entityType, one.entityId, one.sectionKey) : "/my-work",
    });
  }
  // Whoever lost the work without passing it themselves should hear about it.
  const losers = new Map<number, number>();
  for (const t of moved) {
    if (t.assigneeId && t.assigneeId !== userId) losers.set(t.assigneeId, (losers.get(t.assigneeId) || 0) + 1);
  }
  for (const [loser, count] of losers) {
    const from = (await resolveActorName(userId)) || "A colleague";
    await sendNotification(
      loser,
      "handoff",
      "alert",
      `${from} moved ${count === 1 ? "a task" : `${count} tasks`} from you to ${toEmployeeId === userId ? "themselves" : toName}`,
      { taskStatus: "info", actionUrl: "/my-work" }
    );
  }
  return { passed: moved.length, toName, skipped };
}

export async function setTaskStatus(params: {
  userId: number;
  role?: string | null;
  taskId: number;
  status: "pending" | "processing" | "completed";
}): Promise<void> {
  const { userId, role, taskId, status } = params;
  const task = await tasksRepo().findOne({ where: { id: taskId } });
  if (!task) throw new Error("Task not found");
  if (task.assigneeId !== userId && !overridesTagOrder(role)) throw new Error("This task is assigned to someone else");
  if (task.status === "cancelled") throw new Error("This task is no longer needed");
  if (task.status === status) return;
  const reopening = task.status === "completed";
  task.status = status;
  task.completedManually = status === "completed";
  // Marking done is how the tag confirms details copied from the customer.
  if (status === "completed") task.reviewFields = null;
  task.completedAt = status === "completed" ? new Date() : null;
  await tasksRepo().save(task);
  await logEvent(
    task.id,
    status === "completed" ? "completed" : status === "processing" && !reopening ? "started" : "reopened",
    { actorId: userId }
  );
}

/** Asks the holder of a locked section (or its tag) to help. */
export async function requestAccess(params: {
  userId: number;
  entityType: WorkflowEntityType;
  entityId: number | null;
  sectionKey: string;
  fieldKey: string;
}): Promise<{ notified: number }> {
  const { userId, entityType, entityId, sectionKey, fieldKey } = params;
  const target = resolveTarget(await loadTargets(entityType), sectionKey, fieldKey);
  if (!target) return { notified: 0 };
  const task = (await loadOpenTasks(entityType, entityId || 0)).get(targetKey(target.sectionKey, target.fieldKey));
  const members = await AppDataSource.getRepository(WorkflowTagMembership).find({ where: { tagId: In(target.tagIds) } });
  const recipients = task?.assigneeId ? [task.assigneeId] : [...new Set(members.map((m) => m.employeeId))];
  const actor = (await resolveActorName(userId)) || "Someone";
  const where = task?.entityLabel || (entityId ? `${ENTITY_CATEGORY_LABELS[entityType]} #${entityId}` : `a new ${ENTITY_CATEGORY_LABELS[entityType]}`);
  let notified = 0;
  for (const to of recipients) {
    if (to === userId) continue;
    await sendNotification(
      to,
      "workflow_task",
      "alert",
      `${actor} needs a change to ${targetLabel(entityType, sectionKey, fieldKey)} on ${where}`,
      { entityType, entityId, sectionKey, taskStatus: "info", actionUrl: entityId ? recordUrl(entityType, entityId, sectionKey) : "/my-work" }
    );
    notified++;
  }
  return { notified };
}
