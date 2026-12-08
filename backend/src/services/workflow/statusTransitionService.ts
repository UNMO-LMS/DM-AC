import { AppDataSource } from "../../config/data-source";
import { StatusTransitionRule } from "../../entity/StatusTransitionRule";
import { RecordEditHistory } from "../../entity/RecordEditHistory";
import { Quotation } from "../../entity/Quotation";
import { COMPLETION_STRATEGIES, loadEntity, updateEntityStatus } from "./completionStrategies";
import { notifyTagMembers, getEmailsForTagIds, tagNameOf } from "./workflowNotify";
import type { WorkflowEntityType } from "./sectionCatalog";
import { sendMailSafe } from "../../config/mailer";
import { notifyWorkAfterStatus } from "./taskHandoffService";
import { markWorkflowTasksCompleted } from "./hierarchyEditService";

function parseTagIds(raw: string | null): number[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => n > 0);
}

function renderTemplate(tpl: string | null | undefined, vars: Record<string, string | number>) {
  if (!tpl) return `${vars.entityType} #${vars.entityId} status updated`;
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, key) => String(vars[key] ?? ""));
}

function entityLabel(entityType: WorkflowEntityType, entity: any): string {
  if (entityType === "quotation") {
    return entity?.quotation_number ? `Quotation ${entity.quotation_number}` : `Quotation #${entity?.id}`;
  }
  return `${entityType} #${entity?.id}`;
}

function isAutoStatusEnabled(entityType: WorkflowEntityType, entity: any): boolean {
  if (entityType === "quotation") {
    return entity?.auto_status_enabled !== false;
  }
  return true;
}

/**
 * After every save: evaluate configurable transition rules.
 * Strategies decide completeness; notify/email config lives on the rule row.
 */
export async function evaluateStatusTransitions(entityType: WorkflowEntityType, entityId: number) {
  const rules = await AppDataSource.getRepository(StatusTransitionRule).find({
    where: { entityType, isActive: true },
  });
  if (!rules.length) return { transitions: [] as string[] };

  const entity = await loadEntity(entityType, entityId);
  if (!entity) return { transitions: [] as string[] };

  if (!isAutoStatusEnabled(entityType, entity)) {
    return { transitions: [] as string[], skipped: "manual_status_control" as const };
  }

  const currentStatus = String(entity.status || "").toLowerCase();
  const historyRepo = AppDataSource.getRepository(RecordEditHistory);
  const transitions: string[] = [];
  const label = entityLabel(entityType, entity);

  for (const rule of rules) {
    if (String(rule.fromStatus || "").toLowerCase() !== currentStatus) continue;

    const checker = COMPLETION_STRATEGIES[rule.completionStrategyKey];
    if (!checker) {
      console.warn(`[StatusTransition] Unknown strategy: ${rule.completionStrategyKey}`);
      continue;
    }

    let config: Record<string, unknown> = {};
    try {
      config = rule.strategyConfig ? JSON.parse(rule.strategyConfig) : {};
    } catch {
      config = {};
    }

    const isComplete = await checker(entity, {
      entityId,
      entityType,
      ...config,
    });
    if (!isComplete) continue;

    const fromLabel = rule.fromStatus;
    const toLabel = rule.toStatus;
    await updateEntityStatus(entityType, entityId, rule.toStatus);
    entity.status = rule.toStatus;
    transitions.push(`${fromLabel}→${toLabel}`);

    await historyRepo.save(
      historyRepo.create({
        recordType: entityType,
        recordId: entityId,
        action: "status_changed",
        updatedBy: "system",
        updatedByUserId: null,
        wasTagViolation: false,
        summary: `Auto-transitioned ${fromLabel} → ${toLabel}`,
      })
    );

    const tagIds = parseTagIds(rule.notifyTagIds);
    const actionUrl =
      entityType === "quotation"
        ? `/quotations/edit/${entityId}`
        : entityType === "customer"
          ? `/customers/edit/${entityId}`
          : "/";

    const message =
      `${label} status automatically changed from ${fromLabel} to ${toLabel}.` +
      (rule.notificationMessage
        ? ` ${renderTemplate(rule.notificationMessage, {
            entityId,
            entityType,
            fromStatus: rule.fromStatus,
            toStatus: rule.toStatus,
          })}`
        : "");

    for (const tagId of tagIds) {
      const tagName = await tagNameOf(tagId);

      await notifyTagMembers(tagId, {
        type: "status_transition",
        message: `${label} status automatically changed from ${fromLabel} to ${toLabel}.` +
          (rule.notificationMessage
            ? ` ${renderTemplate(rule.notificationMessage, {
                entityId,
                entityType,
                fromStatus: rule.fromStatus,
                toStatus: rule.toStatus,
              })}`
            : ""),
        meta: {
          entityType,
          entityId,
          fromStatus: rule.fromStatus,
          toStatus: rule.toStatus,
          tagName,
          taskStatus: "pending",
          actionUrl,
          autoTransition: true,
        },
        icon: "alert",
      });
    }

    try {
      await notifyWorkAfterStatus(entityType, entityId, rule.toStatus, entity);
    } catch (err) {
      console.warn("[StatusTransition] post-transition task notify failed", err);
    }

    if (entityType === "quotation" && rule.toStatus === "pending") {
      try {
        await markWorkflowTasksCompleted({
          entityType: "quotation",
          entityId,
          sectionKey: "quotation_items",
        });
      } catch (err) {
        console.warn("[StatusTransition] complete items tasks failed", err);
      }
    }

    /*
    if (rule.emailTemplateKey && tagIds.length) {
      try {
        const recipients = await getEmailsForTagIds(tagIds);
        if (recipients.length) {
          await sendMailSafe({
            to: recipients.join(", "),
            subject: `[MRP] ${message}`,
            html: `<p>${message}</p><p>Entity: ${entityType} #${entityId}</p><p>Template: ${rule.emailTemplateKey}</p>`,
          });
        }
      } catch (err) {
        console.warn("[StatusTransition] email failed", err);
      }
    }
    */
  }

  return { transitions };
}

/** Disable automatic status transitions when a user manually sets status. */
export async function disableAutoStatusForQuotation(quotationId: number) {
  await AppDataSource.getRepository(Quotation).update(
    { id: quotationId },
    { auto_status_enabled: false }
  );
}
