import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { WorkflowTag } from "../entity/WorkflowTag";
import { WorkflowTagMembership } from "../entity/WorkflowTagMembership";
import { DocumentWorkflowTag, type DocumentTagEntityType } from "../entity/DocumentWorkflowTag";
import { EntitySectionTagRule } from "../entity/EntitySectionTagRule";
import { StatusTransitionRule } from "../entity/StatusTransitionRule";
import { User } from "../entity/User";
import {
  ENTITY_CATEGORY_LABELS,
  ENTITY_SECTIONS,
  ENTITY_TAG_SUPPORT,
  FULL_PAGE_SECTION_KEY,
  sectionDef,
  sectionsForEntity,
  targetLabel,
  usesTaskEngine,
  type WorkflowEntityType,
} from "../services/workflow/sectionCatalog";
import { groupTargets } from "../services/workflow/tagRuleResolver";
import {
  checkEdit,
  getScreenAccess,
  listTasks,
  passTasks,
  queueFullSync,
  reportEdits,
  requestAccess,
  setTaskStatus,
  type TaskScope,
} from "../services/workflow/workflowTaskEngine";
import { RecordEditHistory } from "../entity/RecordEditHistory";
import { Quotation } from "../entity/Quotation";
import { handoffWithinTag } from "../services/workflow/taskHandoffService";
import {
  buildSectionPermissions,
  getEntityTagsWithMembers,
  getRulesForEntity,
} from "../services/workflow/sectionTagRules";
import {
  assignWorkflowTask,
  getEmployeeWorkflowTags,
  getLowerPriorityMembersInTag,
} from "../services/workflow/employeeTagService";
import { getSectionUnlockState } from "../services/workflow/sectionUnlockService";
import { canEditSectionWithHierarchy } from "../services/workflow/hierarchyEditService";
import {
  getSectionSequence,
  saveSectionSequence,
} from "../services/workflow/sectionSequenceService";
import {
  listMyWorkflowTasks,
  listMyWorkflowTaskBuckets,
  updateWorkflowTaskStatus,
} from "../services/workflow/workflowTaskService";
import { validateTagResource } from "../services/workflow/resourceTagAccess";
import { notifyTagMembers } from "../services/workflow/workflowNotify";

const DOCUMENT_TAG_ENTITY_TYPES: DocumentTagEntityType[] = [
  "quotation",
  "contract",
  "sales_order",
  "sales_invoice",
];

function requireAdmin(req: Request, res: Response): boolean {
  const role = (req as any).userRole as string | undefined;
  if (role !== "admin" && role !== "director") {
    res.status(403).json({ ok: false, message: "Admin or director only" });
    return false;
  }
  return true;
}

const ENGINE_ENTITIES = (Object.keys(ENTITY_TAG_SUPPORT) as WorkflowEntityType[]).filter(usesTaskEngine);
const actorOf = (req: Request) => ((req as any).userId as number | undefined) ?? null;

async function recordLabelFor(entityType: string, entityId: number): Promise<string> {
  if (entityType === "quotation") {
    const q = await AppDataSource.getRepository(Quotation).findOne({
      where: { id: entityId },
      select: ["id", "quotation_number"],
    });
    if (q?.quotation_number) return `Quotation ${q.quotation_number}`;
  }
  return `${ENTITY_CATEGORY_LABELS[entityType as WorkflowEntityType] || entityType} #${entityId}`;
}

function serializeTag(
  t: WorkflowTag,
  members: WorkflowTagMembership[]
) {
  return {
    id: t.id,
    name: t.name,
    description: t.description,
    tagType: t.tagType || "other",
    resourceId: t.resourceId ?? null,
    resource: t.resource
      ? {
          id: t.resource.id,
          name: t.resource.name,
          code: t.resource.code,
          category: t.resource.category,
        }
      : null,
    members: members.map((m) => ({
      id: m.id,
      employeeId: m.employeeId,
      priorityOrder: m.priorityOrder,
      employee: m.employee
        ? {
            id: m.employee.id,
            name: m.employee.fullName,
            email: m.employee.email,
            avatarUrl: m.employee.profileImage,
            avatarPresetId: m.employee.avatarPresetId,
          }
        : null,
    })),
  };
}

export const workflowTagController = {
  async listTags(_req: Request, res: Response) {
    try {
      const tags = await AppDataSource.getRepository(WorkflowTag).find({
        order: { name: "ASC" },
        relations: ["resource"],
      });
      const memberships = await AppDataSource.getRepository(WorkflowTagMembership).find({
        relations: ["employee"],
        order: { priorityOrder: "ASC" },
      });
      const byTag = new Map<number, typeof memberships>();
      for (const m of memberships) {
        const list = byTag.get(m.tagId) || [];
        list.push(m);
        byTag.set(m.tagId, list);
      }
      return res.json({
        ok: true,
        tags: tags.map((t) => serializeTag(t, byTag.get(t.id) || [])),
      });
    } catch (err: any) {
      console.error("[WorkflowTags] list", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async createTag(req: Request, res: Response) {
    if (!requireAdmin(req, res)) return;
    try {
      const name = String(req.body.name || "").trim();
      const description = req.body.description ? String(req.body.description).trim() : null;
      const tagType = String(req.body.tagType || req.body.tag_type || "other").toLowerCase();
      const rawResourceId =
        req.body.resourceId != null
          ? Number(req.body.resourceId)
          : req.body.resource_id != null
            ? Number(req.body.resource_id)
            : null;
      if (!name) return res.status(400).json({ ok: false, message: "Name required" });

      const validated = await validateTagResource(tagType, rawResourceId);
      if (validated.ok === false) {
        return res.status(400).json({ ok: false, message: validated.message });
      }

      const repo = AppDataSource.getRepository(WorkflowTag);
      const exists = await repo.findOne({ where: { name } });
      if (exists) return res.status(400).json({ ok: false, message: "Tag name already exists" });
      const tag = await repo.save(
        repo.create({
          name,
          description,
          tagType: tagType as "machine" | "process" | "other",
          resourceId: validated.resourceId,
        })
      );
      const withResource = await repo.findOne({ where: { id: tag.id }, relations: ["resource"] });
      return res.json({ ok: true, tag: withResource || tag });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async updateTag(req: Request, res: Response) {
    if (!requireAdmin(req, res)) return;
    try {
      const id = Number(req.params.id);
      const repo = AppDataSource.getRepository(WorkflowTag);
      const tag = await repo.findOne({ where: { id } });
      if (!tag) return res.status(404).json({ ok: false, message: "Not found" });
      if (req.body.name != null) tag.name = String(req.body.name).trim();
      if (req.body.description !== undefined) {
        tag.description = req.body.description ? String(req.body.description).trim() : null;
      }

      const nextType =
        req.body.tagType != null || req.body.tag_type != null
          ? String(req.body.tagType || req.body.tag_type).toLowerCase()
          : tag.tagType || "other";
      const hasResourceField =
        req.body.resourceId !== undefined || req.body.resource_id !== undefined;
      const nextResourceRaw = hasResourceField
        ? req.body.resourceId != null
          ? Number(req.body.resourceId)
          : req.body.resource_id != null
            ? Number(req.body.resource_id)
            : null
        : tag.resourceId;

      const validated = await validateTagResource(nextType, nextResourceRaw);
      if (validated.ok === false) {
        return res.status(400).json({ ok: false, message: validated.message });
      }
      tag.tagType = nextType as "machine" | "process" | "other";
      tag.resourceId = validated.resourceId;

      await repo.save(tag);
      const withResource = await repo.findOne({ where: { id: tag.id }, relations: ["resource"] });
      return res.json({ ok: true, tag: withResource || tag });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async deleteTag(req: Request, res: Response) {
    if (!requireAdmin(req, res)) return;
    try {
      const id = Number(req.params.id);
      await AppDataSource.getRepository(WorkflowTag).delete({ id });
      queueFullSync(ENGINE_ENTITIES, actorOf(req));
      return res.json({ ok: true });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async addMember(req: Request, res: Response) {
    if (!requireAdmin(req, res)) return;
    try {
      const tagId = Number(req.params.id);
      const employeeId = Number(req.body.employeeId);
      if (!tagId || !employeeId) return res.status(400).json({ ok: false, message: "employeeId required" });
      const user = await AppDataSource.getRepository(User).findOne({ where: { id: employeeId } });
      if (!user) return res.status(404).json({ ok: false, message: "Employee not found" });

      const repo = AppDataSource.getRepository(WorkflowTagMembership);
      const existing = await repo.findOne({ where: { tagId, employeeId } });
      if (existing) return res.status(400).json({ ok: false, message: "Already in this tag" });

      const max = await repo
        .createQueryBuilder("m")
        .select("MAX(m.priority_order)", "max")
        .where("m.tag_id = :tagId", { tagId })
        .getRawOne();
      const priorityOrder = Number(max?.max || 0) + 1;
      const member = await repo.save(repo.create({ tagId, employeeId, priorityOrder }));
      queueFullSync(ENGINE_ENTITIES, actorOf(req));
      return res.json({ ok: true, member });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async removeMember(req: Request, res: Response) {
    if (!requireAdmin(req, res)) return;
    try {
      const membershipId = Number(req.params.membershipId);
      await AppDataSource.getRepository(WorkflowTagMembership).delete({ id: membershipId });
      queueFullSync(ENGINE_ENTITIES, actorOf(req));
      return res.json({ ok: true });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /** Body: { orderedEmployeeIds: number[] } — reassigns priority 1..n */
  async reorderMembers(req: Request, res: Response) {
    if (!requireAdmin(req, res)) return;
    try {
      const tagId = Number(req.params.id);
      const ordered: number[] = Array.isArray(req.body.orderedEmployeeIds)
        ? req.body.orderedEmployeeIds.map(Number)
        : [];
      const repo = AppDataSource.getRepository(WorkflowTagMembership);
      const members = await repo.find({ where: { tagId } });
      for (let i = 0; i < ordered.length; i++) {
        const m = members.find((x) => x.employeeId === ordered[i]);
        if (m) {
          m.priorityOrder = i + 1;
          await repo.save(m);
        }
      }
      return res.json({ ok: true });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async listSections(_req: Request, res: Response) {
    const sections: Record<string, Array<Record<string, unknown>>> = {};
    for (const entityType of Object.keys(ENTITY_SECTIONS) as WorkflowEntityType[]) {
      sections[entityType] = sectionsForEntity(entityType).map((s) => ({
        key: s.key,
        label: s.label,
        description:
          s.key === "_full_page"
            ? "Assign tags to the entire page — all sections inherit these tags"
            : undefined,
        fields: s.fieldDefs?.map((f) => ({ key: f.key, label: f.label, type: f.type || "text" })),
        layout: s.layout,
        finishedWhen: s.finishedWhen,
        tabKey: s.layout?.tab,
        tabLabel: s.layout?.tab,
      }));
    }
    return res.json({
      ok: true,
      sections,
      categoryLabels: ENTITY_CATEGORY_LABELS,
      support: ENTITY_TAG_SUPPORT,
    });
  },

  async getSectionSequence(req: Request, res: Response) {
    try {
      const entityType = String(req.query.entityType || "") as WorkflowEntityType;
      if (!entityType) {
        return res.status(400).json({ ok: false, message: "entityType required" });
      }
      const sequence = await getSectionSequence(entityType);
      return res.json({ ok: true, sequence });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async saveSectionSequence(req: Request, res: Response) {
    if (!requireAdmin(req, res)) return;
    try {
      const entityType = String(req.body.entityType || "") as WorkflowEntityType;
      const orderedSectionKeys = Array.isArray(req.body.orderedSectionKeys)
        ? req.body.orderedSectionKeys.map(String)
        : [];
      if (!entityType || !orderedSectionKeys.length) {
        return res.status(400).json({ ok: false, message: "entityType and orderedSectionKeys required" });
      }
      const sequence = await saveSectionSequence(entityType, orderedSectionKeys);
      return res.json({ ok: true, sequence });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async listSectionRules(req: Request, res: Response) {
    try {
      const entityType = req.query.entityType as string | undefined;
      const rules = entityType
        ? await getRulesForEntity(entityType as WorkflowEntityType)
        : await AppDataSource.getRepository(EntitySectionTagRule).find({
            relations: ["requiredTag"],
            order: { entityType: "ASC", sectionKey: "ASC", id: "ASC" },
          });
      const byEntity = new Map<string, EntitySectionTagRule[]>();
      for (const r of rules) byEntity.set(r.entityType, [...(byEntity.get(r.entityType) || []), r]);
      return res.json({
        ok: true,
        rules: [...byEntity].flatMap(([type, rows]) =>
          [...groupTargets(rows).values()].map((t) => ({
            entityType: type,
            sectionKey: t.sectionKey,
            fieldKey: t.fieldKey,
            enforcementMode: t.mode,
            requiredTagIds: t.tagIds,
            requiredTagNames: t.tagNames,
          }))
        ),
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /** Replaces the tags on one page, section or field. An empty list removes the rule. */
  async upsertSectionRule(req: Request, res: Response) {
    if (!requireAdmin(req, res)) return;
    try {
      const entityType = String(req.body.entityType || "") as WorkflowEntityType;
      const sectionKey = String(req.body.sectionKey || "").trim();
      const fieldKey = String(req.body.fieldKey || "").trim();
      const enforcementMode = req.body.enforcementMode === "strict" ? "strict" : "warn";
      const raw = req.body.requiredTagIds ?? req.body.tagIds ?? [req.body.requiredTagId];
      const tagIds = [...new Set((Array.isArray(raw) ? raw : []).map(Number).filter(Boolean))];

      if (!entityType || !sectionKey) {
        return res.status(400).json({ ok: false, message: "entityType and sectionKey required" });
      }
      const support = ENTITY_TAG_SUPPORT[entityType];
      const def = sectionDef(entityType, sectionKey);
      if (!support || (sectionKey !== FULL_PAGE_SECTION_KEY && !def)) {
        return res.status(400).json({ ok: false, message: "Unknown screen or section" });
      }
      if (fieldKey && !def?.fieldDefs?.some((f) => f.key === fieldKey)) {
        return res.status(400).json({ ok: false, message: "This field cannot be tagged on its own" });
      }
      if (tagIds.length && support === "planned") {
        return res.status(400).json({ ok: false, message: "Tags are not available on this screen yet" });
      }
      if (tagIds.length && support === "sections" && enforcementMode === "strict") {
        return res.status(400).json({ ok: false, message: "This screen can only warn, not lock, for now" });
      }

      await AppDataSource.transaction(async (tx) => {
        const repo = tx.getRepository(EntitySectionTagRule);
        await repo.delete({ entityType, sectionKey, fieldKey });
        await repo.save(
          tagIds.map((requiredTagId) =>
            repo.create({ entityType, sectionKey, fieldKey, enforcementMode, requiredTagId })
          )
        );
      });
      queueFullSync([entityType], actorOf(req));
      return res.json({ ok: true });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /** GET ?scope=mine|team|all&status=open|completed */
  async tasks(req: Request, res: Response) {
    try {
      const scope = String(req.query.scope || "mine");
      if (!["mine", "team", "all"].includes(scope)) {
        return res.status(400).json({ ok: false, message: "Invalid scope" });
      }
      const tasks = await listTasks({
        userId: (req as any).userId,
        role: (req as any).userRole,
        scope: scope as TaskScope,
        status: req.query.status === "completed" ? "completed" : "open",
      });
      return res.json({ ok: true, tasks });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /** Body: { taskIds, toEmployeeId, note? } */
  async passTasks(req: Request, res: Response) {
    try {
      const taskIds = (Array.isArray(req.body.taskIds) ? req.body.taskIds : []).map(Number).filter(Boolean);
      const toEmployeeId = Number(req.body.toEmployeeId);
      if (!taskIds.length || !toEmployeeId) {
        return res.status(400).json({ ok: false, message: "Choose tasks and a person" });
      }
      const result = await passTasks({
        userId: (req as any).userId,
        role: (req as any).userRole,
        taskIds,
        toEmployeeId,
        note: req.body.note ? String(req.body.note) : null,
      });
      return res.json({ ok: true, ...result });
    } catch (err: any) {
      return res.status(400).json({ ok: false, message: err.message });
    }
  },

  async setTaskStatus(req: Request, res: Response) {
    try {
      const status = String(req.body.status || "");
      if (status !== "pending" && status !== "processing" && status !== "completed") {
        return res.status(400).json({ ok: false, message: "Invalid status" });
      }
      await setTaskStatus({
        userId: (req as any).userId,
        role: (req as any).userRole,
        taskId: Number(req.params.id),
        status,
      });
      return res.json({ ok: true });
    } catch (err: any) {
      return res.status(400).json({ ok: false, message: err.message });
    }
  },

  async requestAccess(req: Request, res: Response) {
    try {
      const entityType = String(req.body.entityType || "") as WorkflowEntityType;
      const result = await requestAccess({
        userId: (req as any).userId,
        entityType,
        entityId: Number(req.body.entityId) || null,
        sectionKey: String(req.body.sectionKey || ""),
        fieldKey: String(req.body.fieldKey || ""),
      });
      return res.json({ ok: true, ...result });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /**
   * "Edit anyway" on a section whose saves do not go through the record itself
   * (BOM & Routing belongs to the item), so the save cannot be checked later.
   */
  async acknowledgeOverride(req: Request, res: Response) {
    try {
      const entityType = String(req.body.entityType || "") as WorkflowEntityType;
      const entityId = Number(req.body.entityId);
      const sectionKey = String(req.body.sectionKey || "");
      if (!entityId || sectionDef(entityType, sectionKey)?.completion !== "manual") {
        return res.status(400).json({ ok: false, message: "Nothing to record for this section" });
      }
      const userId = (req as any).userId as number;
      const findings = await checkEdit({
        entityType,
        entityId,
        changedKeys: [],
        touchedSections: [sectionKey],
        userId,
      });
      await reportEdits({
        entityType,
        entityId,
        recordLabel: await recordLabelFor(entityType, entityId),
        userId,
        findings,
        verb: "opened for editing:",
      });
      return res.json({ ok: true });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /** Edits made outside a tag or out of turn, newest first. */
  async overrides(req: Request, res: Response) {
    if (!requireAdmin(req, res)) return;
    try {
      const rows = await AppDataSource.getRepository(RecordEditHistory).find({
        where: { wasTagViolation: true },
        order: { id: "DESC" },
        take: 200,
      });
      const labels = new Map<string, string>();
      for (const r of rows) {
        const key = `${r.recordType}:${r.recordId}`;
        if (!labels.has(key)) labels.set(key, await recordLabelFor(r.recordType, r.recordId));
      }
      return res.json({
        ok: true,
        overrides: rows.map((r) => ({
          id: r.id,
          entityType: r.recordType,
          entityId: r.recordId,
          recordLabel: labels.get(`${r.recordType}:${r.recordId}`),
          sectionLabel: r.sectionKey
            ? targetLabel(r.recordType as WorkflowEntityType, r.sectionKey, r.fieldKey || "")
            : null,
          sectionKey: r.sectionKey,
          userName: r.updatedBy,
          summary: r.summary,
          at: r.updatedAt,
        })),
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async entityPageTags(req: Request, res: Response) {
    try {
      const entityType = String(req.query.entityType || "") as WorkflowEntityType;
      if (!entityType) return res.status(400).json({ ok: false, message: "entityType required" });
      const { fullPageTags, allTags } = await getEntityTagsWithMembers(entityType);
      const displayTags = fullPageTags.length ? fullPageTags : allTags;
      return res.json({
        ok: true,
        tags: displayTags.map((t) => ({ id: t.id, name: t.name })),
        fullPageTags,
        allTags,
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async listTransitionRules(req: Request, res: Response) {
    try {
      const entityType = req.query.entityType as string | undefined;
      const where = entityType ? { entityType } : {};
      const rules = await AppDataSource.getRepository(StatusTransitionRule).find({
        where,
        order: { entityType: "ASC", id: "ASC" },
      });
      return res.json({ ok: true, rules });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async upsertTransitionRule(req: Request, res: Response) {
    if (!requireAdmin(req, res)) return;
    try {
      const repo = AppDataSource.getRepository(StatusTransitionRule);
      const id = req.body.id ? Number(req.body.id) : null;
      const payload = {
        entityType: String(req.body.entityType || ""),
        fromStatus: String(req.body.fromStatus || ""),
        toStatus: String(req.body.toStatus || ""),
        completionStrategyKey: String(req.body.completionStrategyKey || "fields_non_empty"),
        strategyConfig:
          typeof req.body.strategyConfig === "string"
            ? req.body.strategyConfig
            : req.body.strategyConfig
              ? JSON.stringify(req.body.strategyConfig)
              : null,
        notifyTagIds: Array.isArray(req.body.notifyTagIds)
          ? req.body.notifyTagIds.join(",")
          : req.body.notifyTagIds != null
            ? String(req.body.notifyTagIds)
            : null,
        emailTemplateKey: req.body.emailTemplateKey || null,
        notificationMessage: req.body.notificationMessage || null,
        isActive: req.body.isActive !== false,
      };
      if (!payload.entityType || !payload.fromStatus || !payload.toStatus) {
        return res.status(400).json({ ok: false, message: "entityType, fromStatus, toStatus required" });
      }
      if (id) {
        const existing = await repo.findOne({ where: { id } });
        if (!existing) return res.status(404).json({ ok: false, message: "Not found" });
        Object.assign(existing, payload);
        await repo.save(existing);
        return res.json({ ok: true, rule: existing });
      }
      const rule = await repo.save(repo.create(payload));
      return res.json({ ok: true, rule });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async deleteTransitionRule(req: Request, res: Response) {
    if (!requireAdmin(req, res)) return;
    try {
      await AppDataSource.getRepository(StatusTransitionRule).delete({ id: Number(req.params.id) });
      return res.json({ ok: true });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /** Current user's permissions for an entity type's sections */
  async myPermissions(req: Request, res: Response) {
    try {
      const userId = (req as any).userId as number;
      const entityType = String(req.query.entityType || "") as WorkflowEntityType;
      if (!entityType) return res.status(400).json({ ok: false, message: "entityType required" });

      if (usesTaskEngine(entityType)) {
        const access = await getScreenAccess(userId, entityType, Number(req.query.entityId) || null);
        return res.json({ ok: true, ...access });
      }

      const userRole = (req as any).userRole as string;
      const result = await buildSectionPermissions(userId, entityType, userRole);
      return res.json({ ok: true, ...result });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async handoff(req: Request, res: Response) {
    try {
      const userId = (req as any).userId as number;
      const { tagId, entityType, entityId, sectionKey } = req.body || {};
      if (!tagId || !entityType || !entityId || !sectionKey) {
        return res.status(400).json({ ok: false, message: "tagId, entityType, entityId, sectionKey required" });
      }
      const result = await handoffWithinTag({
        tagId: Number(tagId),
        afterEmployeeId: userId,
        entityType: String(entityType),
        entityId: Number(entityId),
        sectionKey: String(sectionKey),
      });
      if (!result.handedOffTo) {
        return res.status(400).json({ ok: false, message: "No available person left in this tag hierarchy" });
      }
      return res.json({ ok: true, ...result });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async assignTask(req: Request, res: Response) {
    try {
      const assignerId = (req as any).userId as number;
      const role = (req as any).userRole as string;
      const { tagId, assigneeId, title, description, entityType, entityId, sectionKey } = req.body || {};
      if (!tagId || !assigneeId || !title) {
        return res.status(400).json({ ok: false, message: "tagId, assigneeId, and title required" });
      }
      const result = await assignWorkflowTask({
        assignerId,
        assigneeId: Number(assigneeId),
        tagId: Number(tagId),
        title: String(title).trim(),
        description: description ? String(description).trim() : undefined,
        entityType: entityType ? String(entityType) : undefined,
        entityId: entityId ? Number(entityId) : undefined,
        sectionKey: sectionKey ? String(sectionKey) : undefined,
        isAdmin: role === "admin" || role === "director",
      });
      return res.json(result);
    } catch (err: any) {
      return res.status(400).json({ ok: false, message: err.message });
    }
  },

  async assignableMembers(req: Request, res: Response) {
    try {
      const assignerId = (req as any).userId as number;
      const role = (req as any).userRole as string;
      const tagId = Number(req.params.tagId);
      if (!tagId) return res.status(400).json({ ok: false, message: "tagId required" });

      if (role === "admin" || role === "director") {
        const members = await AppDataSource.getRepository(WorkflowTagMembership).find({
          where: { tagId },
          relations: ["employee"],
          order: { priorityOrder: "ASC" },
        });
        const total = members.length;
        return res.json({
          ok: true,
          members: members.map((m) => ({
            employeeId: m.employeeId,
            name: m.employee?.fullName || `User #${m.employeeId}`,
            priorityOrder: m.priorityOrder,
            priorityLabel: m.priorityOrder <= 1 ? "High" : m.priorityOrder >= total ? "Low" : "Medium",
          })),
        });
      }

      const members = await getLowerPriorityMembersInTag(assignerId, tagId);
      return res.json({ ok: true, members });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async sectionUnlock(req: Request, res: Response) {
    try {
      const entityType = String(req.query.entityType || "") as WorkflowEntityType;
      const entityId = Number(req.query.entityId);
      if (!entityType || !entityId) {
        return res.status(400).json({ ok: false, message: "entityType and entityId required" });
      }
      const sections = await getSectionUnlockState(entityType, entityId);
      return res.json({ ok: true, sections });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async sectionAccess(req: Request, res: Response) {
    try {
      const userId = (req as any).userId as number;
      const userRole = (req as any).userRole as string;
      const entityType = String(req.query.entityType || "") as WorkflowEntityType;
      const entityId = Number(req.query.entityId);
      const sectionKey = String(req.query.sectionKey || "");
      if (!entityType || !entityId || !sectionKey) {
        return res.status(400).json({ ok: false, message: "entityType, entityId, sectionKey required" });
      }
      const access = await canEditSectionWithHierarchy({
        userId,
        entityType,
        entityId,
        sectionKey,
        userRole,
      });
      return res.json({ ok: true, ...access });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async myTasks(req: Request, res: Response) {
    try {
      const userId = (req as any).userId as number;
      const userRole = (req as any).userRole as string;
      const includeCompleted = req.query.includeCompleted === "true";
      const grouped = req.query.grouped === "true";
      if (grouped) {
        const buckets = await listMyWorkflowTaskBuckets(userId, includeCompleted, userRole);
        return res.json({ ok: true, ...buckets, tasks: buckets.all });
      }
      const tasks = await listMyWorkflowTasks(userId, includeCompleted, userRole);
      return res.json({ ok: true, tasks });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async employeeTasks(req: Request, res: Response) {
    try {
      const viewerId = (req as any).userId as number;
      const role = (req as any).userRole as string;
      const employeeId = Number(req.params.employeeId);
      if (viewerId !== employeeId && role !== "admin" && role !== "director") {
        return res.status(403).json({ ok: false, message: "Forbidden" });
      }
      const includeCompleted = req.query.includeCompleted === "true";
      const grouped = req.query.grouped === "true";
      if (grouped) {
        const buckets = await listMyWorkflowTaskBuckets(employeeId, includeCompleted, role);
        return res.json({ ok: true, ...buckets, tasks: buckets.all });
      }
      const tasks = await listMyWorkflowTasks(employeeId, includeCompleted, role);
      return res.json({ ok: true, tasks });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async updateTaskStatus(req: Request, res: Response) {
    try {
      const userId = (req as any).userId as number;
      const notificationId = Number(req.params.id);
      const taskStatus = String(req.body.taskStatus || "") as "pending" | "processing" | "completed";
      if (!["pending", "processing", "completed"].includes(taskStatus)) {
        return res.status(400).json({ ok: false, message: "Invalid taskStatus" });
      }
      const result = await updateWorkflowTaskStatus(userId, notificationId, taskStatus);
      return res.json(result);
    } catch (err: any) {
      return res.status(400).json({ ok: false, message: err.message });
    }
  },

  async listDocumentTags(req: Request, res: Response) {
    try {
      const entityType = String(req.query.entityType || "") as DocumentTagEntityType;
      const entityId = Number(req.query.entityId);
      if (!DOCUMENT_TAG_ENTITY_TYPES.includes(entityType) || !entityId) {
        return res.status(400).json({
          ok: false,
          message: "entityType (quotation|contract|sales_order|sales_invoice) and entityId required",
        });
      }
      const rows = await AppDataSource.getRepository(DocumentWorkflowTag).find({
        where: { entityType, entityId },
        relations: ["tag", "tag.resource", "tag.memberships", "tag.memberships.employee"],
        order: { id: "ASC" },
      });
      return res.json({
        ok: true,
        tags: rows.map((r) => ({
          attachmentId: r.id,
          tagId: r.tagId,
          id: r.tagId,
          name: r.tag?.name,
          description: r.tag?.description,
          tagType: r.tag?.tagType || "other",
          resourceId: r.tag?.resourceId ?? null,
          resource: r.tag?.resource
            ? {
                id: r.tag.resource.id,
                name: r.tag.resource.name,
                category: r.tag.resource.category,
              }
            : null,
          members: (r.tag?.memberships || [])
            .slice()
            .sort((a, b) => a.priorityOrder - b.priorityOrder)
            .map((m) => ({
              employeeId: m.employeeId,
              name: m.employee?.fullName || `User #${m.employeeId}`,
              avatarUrl: m.employee?.profileImage,
              avatarPresetId: m.employee?.avatarPresetId,
              priorityOrder: m.priorityOrder,
            })),
        })),
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async attachDocumentTag(req: Request, res: Response) {
    try {
      const userId = (req as any).userId as number;
      const entityType = String(req.body.entityType || "") as DocumentTagEntityType;
      const entityId = Number(req.body.entityId);
      const tagId = Number(req.body.tagId);
      if (!DOCUMENT_TAG_ENTITY_TYPES.includes(entityType) || !entityId || !tagId) {
        return res.status(400).json({ ok: false, message: "entityType, entityId, tagId required" });
      }
      const tag = await AppDataSource.getRepository(WorkflowTag).findOne({ where: { id: tagId } });
      if (!tag) return res.status(404).json({ ok: false, message: "Tag not found" });

      const repo = AppDataSource.getRepository(DocumentWorkflowTag);
      const existing = await repo.findOne({ where: { entityType, entityId, tagId } });
      if (existing) return res.json({ ok: true, attachment: existing, alreadyAttached: true });

      const attachment = await repo.save(
        repo.create({ entityType, entityId, tagId, createdBy: userId || null })
      );

      await notifyTagMembers(tagId, {
        type: "document_tag_assigned",
        message: `Tag "${tag.name}" was attached to ${entityType.replace(/_/g, " ")} #${entityId}`,
        icon: "tag",
        meta: { entityType, entityId, tagId, tagName: tag.name, action: "attach" },
      });

      return res.json({ ok: true, attachment });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async detachDocumentTag(req: Request, res: Response) {
    try {
      const entityType = String(req.body.entityType || req.query.entityType || "") as DocumentTagEntityType;
      const entityId = Number(req.body.entityId || req.query.entityId);
      const tagId = Number(req.params.tagId || req.body.tagId);
      if (!DOCUMENT_TAG_ENTITY_TYPES.includes(entityType) || !entityId || !tagId) {
        return res.status(400).json({ ok: false, message: "entityType, entityId, tagId required" });
      }
      const repo = AppDataSource.getRepository(DocumentWorkflowTag);
      const existing = await repo.findOne({ where: { entityType, entityId, tagId }, relations: ["tag"] });
      if (!existing) return res.status(404).json({ ok: false, message: "Attachment not found" });

      await repo.delete({ id: existing.id });

      if (existing.tagId) {
        await notifyTagMembers(existing.tagId, {
          type: "document_tag_removed",
          message: `Tag "${existing.tag?.name || existing.tagId}" was removed from ${entityType.replace(/_/g, " ")} #${entityId}`,
          icon: "tag",
          meta: {
            entityType,
            entityId,
            tagId: existing.tagId,
            tagName: existing.tag?.name,
            action: "detach",
          },
        });
      }

      return res.json({ ok: true });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err.message });
    }
  },
};
