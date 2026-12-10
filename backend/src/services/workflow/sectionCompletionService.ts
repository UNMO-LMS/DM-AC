import { AppDataSource } from "../../config/data-source";
import { QuotationItem } from "../../entity/QuotationItem";
import { requiredFieldsForSection, type WorkflowEntityType } from "./sectionCatalog";
import { loadWorkflowEntity } from "./entityWorkflowLoader";

function valuePresent(v: unknown): boolean {
  if (v == null) return false;
  if (typeof v === "string") return v.trim() !== "";
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

function entityFieldValue(entity: Record<string, unknown>, field: string): unknown {
  if (field === "customer_id") {
    return entity.customer_id ?? (entity.customer as { id?: number } | undefined)?.id ?? null;
  }
  return entity[field];
}

function reviewComplete(review: unknown): boolean {
  if (!review || typeof review !== "object") return false;
  return String((review as Record<string, unknown>).isCompleted || "").toLowerCase() === "yes";
}

function attachmentsPresent(raw: unknown): boolean {
  if (raw == null) return false;
  if (Array.isArray(raw)) return raw.length > 0;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return false;
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.length > 0;
    } catch {
      return trimmed.length > 0;
    }
  }
  return true;
}

export async function isSectionComplete(
  entityType: WorkflowEntityType,
  entityId: number,
  sectionKey: string
): Promise<boolean> {
  const entity = await loadWorkflowEntity(entityType, entityId);
  if (!entity) return false;

  if (entityType === "contract") {
    if (sectionKey === "contract_commercial") return reviewComplete(entity.commercial);
    if (sectionKey === "contract_production") return reviewComplete(entity.production);
    if (sectionKey === "contract_quality") return reviewComplete(entity.quality);
    if (sectionKey === "contract_supply_chain") return reviewComplete(entity.supplyChain);
    if (sectionKey === "contract_attachments") return attachmentsPresent(entity.attachments);
  }

  const fields = requiredFieldsForSection(entityType, sectionKey);
  if (!fields.length) {
    if (entityType === "quotation" && sectionKey === "quotation_items") {
      const count = await AppDataSource.getRepository(QuotationItem)
        .createQueryBuilder("qi")
        .where("qi.quotation_id = :id", { id: entityId })
        .getCount();
      return count > 0;
    }
    if (entityType === "contract" && sectionKey.startsWith("contract_")) {
      return false;
    }
    return true;
  }
  return fields.every((f) => valuePresent(entityFieldValue(entity as Record<string, unknown>, f)));
}
