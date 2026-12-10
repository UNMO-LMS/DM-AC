import { AppDataSource } from "../../config/data-source";
import { EntitySectionSequence } from "../../entity/EntitySectionSequence";
import { ENTITY_SECTIONS, FULL_PAGE_SECTION_KEY, type WorkflowEntityType } from "./sectionCatalog";

/** Sections excluded from workflow sequence (not locked by order). */
export const SEQUENCE_EXCLUDED_KEYS = new Set([FULL_PAGE_SECTION_KEY]);

const DEFAULT_SEQUENCES: Partial<Record<WorkflowEntityType, string[]>> = {
  quotation: ["quotation_information", "timeline_commercial_terms", "quotation_items"],
  customer: ["customer_information", "billing_compliance_details", "point_of_contact"],
  vendor: ["vendor_information"],
  contract: [
    "contract_information",
    "contract_commercial",
    "contract_production",
    "contract_quality",
    "contract_supply_chain",
    "contract_attachments",
    "contract_final_approval",
  ],
};

export function defaultSequenceForEntity(entityType: WorkflowEntityType): string[] {
  const fromDefaults = DEFAULT_SEQUENCES[entityType];
  if (fromDefaults?.length) return fromDefaults;
  return (ENTITY_SECTIONS[entityType] || [])
    .map((s) => s.key)
    .filter((k) => !SEQUENCE_EXCLUDED_KEYS.has(k));
}

export async function getSectionSequence(entityType: WorkflowEntityType): Promise<string[]> {
  const rows = await AppDataSource.getRepository(EntitySectionSequence).find({
    where: { entityType },
    order: { sortOrder: "ASC" },
  });
  if (!rows.length) return defaultSequenceForEntity(entityType);
  return rows.map((r) => r.sectionKey).filter((k) => !SEQUENCE_EXCLUDED_KEYS.has(k));
}

export function prerequisitesForSection(sequence: string[], sectionKey: string): string[] {
  const idx = sequence.indexOf(sectionKey);
  if (idx <= 0) return [];
  return sequence.slice(0, idx);
}

export async function saveSectionSequence(
  entityType: WorkflowEntityType,
  orderedSectionKeys: string[]
): Promise<string[]> {
  const keys = orderedSectionKeys.filter((k) => k && !SEQUENCE_EXCLUDED_KEYS.has(k));
  const repo = AppDataSource.getRepository(EntitySectionSequence);

  await repo.delete({ entityType });
  if (keys.length) {
    await repo.save(
      keys.map((sectionKey, index) =>
        repo.create({
          entityType,
          sectionKey,
          sortOrder: index + 1,
        })
      )
    );
  }

  return keys;
}
