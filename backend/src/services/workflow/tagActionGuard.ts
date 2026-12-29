/**
 * Tag checks for actions that are not a plain form save: creating jobs, despatch notes,
 * CoCs, GRNs... The action belongs to a tagged section of its parent record.
 *
 * Before the action: Lock stops it with a 403. Warn lets it through.
 * After it succeeds: the edit is reported to the tag (Warn) and the record's tasks are re-synced,
 * so "create the jobs" disappears from My Work as soon as the jobs exist.
 */
import type { NextFunction, Request, Response } from "express";
import { AppDataSource } from "../../config/data-source";
import { SalesOrderItem } from "../../entity/SalesOrderItem";
import { usesTaskEngine, type WorkflowEntityType } from "./sectionCatalog";
import { recordAdapter } from "./recordAdapters";
import { checkEdit, lockMessage, reportEdits, syncRecordTasks } from "./workflowTaskEngine";

type IdResolver = (req: Request) => number | null | Promise<number | null>;

const positive = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** The record id from a route parameter, e.g. fromParam("id"). */
export const fromParam =
  (name: string): IdResolver =>
  (req) =>
    positive(req.params?.[name]);

/** The sales order a line belongs to, from a line id in the body. */
export const salesOrderFromLineInBody =
  (field: string): IdResolver =>
  async (req) => {
    const lineId = positive(req.body?.[field]);
    if (!lineId) return null;
    const line = await AppDataSource.getRepository(SalesOrderItem).findOne({
      where: { id: lineId },
      relations: ["salesOrder"],
      select: { id: true, salesOrder: { id: true } },
    });
    return line?.salesOrder?.id ?? null;
  };

export function guardTagAction(entityType: WorkflowEntityType, sectionKey: string, resolveId: IdResolver) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!usesTaskEngine(entityType)) return next();
    let entityId: number | null = null;
    try {
      entityId = await resolveId(req);
    } catch {
      entityId = null;
    }
    const userId = positive((req as any).userId);
    if (!entityId) return next();

    try {
      const findings = userId
        ? await checkEdit({ entityType, entityId, changedKeys: [], userId, touchedSections: [sectionKey] })
        : [];
      const lock = lockMessage(entityType, findings);
      if (lock) return res.status(403).json({ ok: false, code: "TAG_LOCKED", message: lock });

      const id = entityId;
      res.on("finish", () => {
        if (res.statusCode >= 400) return;
        void (async () => {
          if (userId && findings.length) {
            const record = await recordAdapter(entityType)?.loadOne(id);
            await reportEdits({
              entityType,
              entityId: id,
              recordLabel: record?.label || `${entityType} #${id}`,
              userId,
              findings,
            });
          }
          await syncRecordTasks(entityType, id, userId);
        })().catch((err) => console.warn("[Workflow] after-action sync failed", err));
      });
    } catch (err) {
      // A tag check must never block real work because the check itself failed.
      console.warn("[Workflow] tag action check failed", err);
    }
    return next();
  };
}

/** Re-sync tasks after any successful request (no tag check), e.g. a job edited from the Jobs screen. */
export function syncAfter(entityType: WorkflowEntityType, resolveId: IdResolver) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!usesTaskEngine(entityType)) return next();
    res.on("finish", () => {
      if (res.statusCode >= 400) return;
      void Promise.resolve(resolveId(req))
        .then((id) => (id ? syncRecordTasks(entityType, id, positive((req as any).userId)) : undefined))
        .catch((err) => console.warn("[Workflow] after-request sync failed", err));
    });
    return next();
  };
}
