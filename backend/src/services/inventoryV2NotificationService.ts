import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";

function materialGroupLabel(parent: Item): string {
  const grade = parent.material_grade?.trim();
  if (grade) return grade;
  const name = parent.itemName?.trim();
  if (name) return name;
  return parent.itemId?.trim() || "Item";
}

async function resolveActorName(actorId?: number | null): Promise<string> {
  if (!actorId) return "Someone";
  try {
    const userRepo = AppDataSource.getRepository(User);
    const actor = await userRepo.findOne({ where: { id: actorId }, select: ["id", "fullName"] });
    return actor?.fullName?.trim() || "Someone";
  } catch {
    return "Someone";
  }
}

async function broadcastToAllUsers(message: string, meta: Record<string, unknown>): Promise<void> {
  const userRepo = AppDataSource.getRepository(User);
  const notificationRepo = AppDataSource.getRepository(Notification);
  const users = await userRepo.find({ select: ["id"] });
  if (!users.length) return;
  const payloads = users.map((user) =>
    notificationRepo.create({
      userId: user.id,
      message,
      type: "item",
      icon: "🔔",
      meta,
    })
  );
  await notificationRepo.save(payloads);
}

/** New v2 raw-material group parent plus its first size row. */
export async function notifyInventoryV2GroupCreatedWithFirstSize(
  parent: Item,
  size: Item,
  actorId?: number | null
): Promise<void> {
  try {
    const actorName = await resolveActorName(actorId);
    const label = materialGroupLabel(parent);
    const message = `🔔 New inventory item created with 1 variation: ${label} by ${actorName}`;
    await broadcastToAllUsers(message, {
      itemId: size.id,
      parentId: parent.id,
      action: "inventory_v2_group_created",
    });
  } catch (err) {
    console.error("Inventory v2 group created notification error:", err);
  }
}

/** Additional size row on an existing v2 material group. */
export async function notifyInventoryV2VariationAdded(
  parent: Item,
  size: Item,
  actorId?: number | null
): Promise<void> {
  try {
    const actorName = await resolveActorName(actorId);
    const label = materialGroupLabel(parent);
    const message = `🔔 New variation added for ${label} by ${actorName}`;
    await broadcastToAllUsers(message, {
      itemId: size.id,
      parentId: parent.id,
      action: "inventory_v2_variation_added",
      sizeLabel: size.sizeLabel ?? null,
    });
  } catch (err) {
    console.error("Inventory v2 variation notification error:", err);
  }
}
