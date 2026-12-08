import { AppDataSource } from "../../config/data-source";
import { QuotationItem } from "../../entity/QuotationItem";
import { Quotation } from "../../entity/Quotation";
import { Customer } from "../../entity/Customer";
import {
  requiredFieldsForSection,
  type WorkflowEntityType,
} from "./sectionCatalog";
import { loadWorkflowEntity } from "./entityWorkflowLoader";

export type CompletionContext = {
  entityId: number;
  entityType: WorkflowEntityType;
  sectionKey?: string;
  [key: string]: unknown;
};

export type CompletionChecker = (entity: any, ctx: CompletionContext) => Promise<boolean>;

function valuePresent(v: unknown): boolean {
  if (v == null) return false;
  if (typeof v === "string") return v.trim() !== "";
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

export const COMPLETION_STRATEGIES: Record<string, CompletionChecker> = {
  fields_non_empty: async (entity, ctx) => {
    const sectionKey = String(ctx.sectionKey || "");
    if (!sectionKey) return false;
    const fields = requiredFieldsForSection(ctx.entityType, sectionKey);
    if (!fields.length) return false;
    return fields.every((f) => valuePresent(entity?.[f]));
  },

  has_section_complete: async (entity, ctx) => {
    return COMPLETION_STRATEGIES.fields_non_empty(entity, ctx);
  },

  /** All listed sections must have required fields filled. Config: { sectionKeys: string[] } */
  all_sections_complete: async (_entity, ctx) => {
    const keys = Array.isArray(ctx.sectionKeys)
      ? (ctx.sectionKeys as string[])
      : ctx.sectionKey
        ? [String(ctx.sectionKey)]
        : [];
    if (!keys.length) return false;

    for (const sectionKey of keys) {
      const entity = await loadWorkflowEntity(ctx.entityType, ctx.entityId);
      if (!entity) return false;

      const fields = requiredFieldsForSection(ctx.entityType, sectionKey);
      if (!fields.length) {
        if (ctx.entityType === "quotation" && sectionKey === "quotation_items") {
          const count = await AppDataSource.getRepository(QuotationItem)
            .createQueryBuilder("qi")
            .where("qi.quotation_id = :id", { id: ctx.entityId })
            .getCount();
          if (count === 0) return false;
        }
        continue;
      }

      const getVal = (field: string): unknown => {
        if (field === "customer_id") {
          return entity.customer_id ?? (entity.customer as { id?: number } | undefined)?.id ?? null;
        }
        return entity[field];
      };

      if (!fields.every((f) => valuePresent(getVal(f)))) return false;
    }
    return true;
  },

  has_line_items: async (_entity, ctx) => {
    if (ctx.entityType === "quotation") {
      const count = await AppDataSource.getRepository(QuotationItem)
        .createQueryBuilder("qi")
        .where("qi.quotation_id = :id", { id: ctx.entityId })
        .getCount();
      return count > 0;
    }
    return false;
  },

  has_attachment: async (entity, ctx) => {
    if (ctx.entityType === "quotation") {
      const q =
        entity ||
        (await AppDataSource.getRepository(Quotation).findOne({ where: { id: ctx.entityId } }));
      if (!q) return false;
      const raw = (q as Quotation).attachments;
      if (!raw) return false;
      try {
        const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (Array.isArray(parsed)) return parsed.length > 0;
      } catch {
        return String(raw).trim().length > 0;
      }
      return String(raw).trim().length > 0;
    }
    return false;
  },
};

export async function loadEntity(entityType: WorkflowEntityType, entityId: number): Promise<any | null> {
  return loadWorkflowEntity(entityType, entityId);
}

export async function updateEntityStatus(
  entityType: WorkflowEntityType,
  entityId: number,
  toStatus: string
): Promise<void> {
  if (entityType === "quotation") {
    await AppDataSource.getRepository(Quotation).update({ id: entityId }, { status: toStatus });
    return;
  }
  // Customer has no workflow status column in this schema — noop for now
}
