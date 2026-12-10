import type { Repository } from "typeorm";
import { Item } from "../entity/Item";

export function pickGroupSizeDescription(
  inputDescription: string | null | undefined,
  parentDescription: string | null | undefined
): string | null {
  const input = inputDescription != null ? String(inputDescription).trim() : "";
  if (input) return input;
  const parent = parentDescription != null ? String(parentDescription).trim() : "";
  return parent || null;
}

export function shouldUpdateParentDescription(
  parent: Item,
  nextDescription: string | null
): boolean {
  const current = parent.description != null ? String(parent.description).trim() : "";
  const next = nextDescription != null ? String(nextDescription).trim() : "";
  if (!next) return false;
  return next !== current;
}

/** Parent row is canonical; fall back to earliest size row for legacy data. */
export async function resolveGroupDescriptionForDisplay(
  itemRepo: Repository<Item>,
  parent: Item
): Promise<string | null> {
  const onParent = parent.description != null ? String(parent.description).trim() : "";
  if (onParent) return onParent;
  const child = await itemRepo.findOne({
    where: { parentItemId: parent.id, isGroup: false },
    order: { id: "ASC" },
    select: ["id", "description"],
  });
  const onChild = child?.description != null ? String(child.description).trim() : "";
  return onChild || null;
}
