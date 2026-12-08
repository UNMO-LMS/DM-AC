const cron = require("node-cron");
import { AppDataSource } from "../config/data-source";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";

type DueField = {
  key: "ordered_date" | "production_due_date" | "ship_by_date" | "delivery_due_date";
  label: string;
};

const DUE_FIELDS: DueField[] = [
  { key: "ordered_date", label: "Order date" },
  { key: "production_due_date", label: "Production due date" },
  { key: "ship_by_date", label: "Ship by date" },
  { key: "delivery_due_date", label: "Delivery due date" },
];

function toDateOnly(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const normalized = new Date(date);
  normalized.setHours(0, 0, 0, 0);
  return normalized;
}

function daysUntil(target: Date): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffMs = target.getTime() - today.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

function formatDate(date: Date): string {
  return date.toISOString().split("T")[0];
}

function buildMessage(
  fieldLabel: string,
  itemTitle: string,
  orderNumber: string,
  dueDate: Date
) {
  return `⚠️ ${fieldLabel} for item ${itemTitle} (${orderNumber}) is on ${formatDate(
    dueDate
  )} (within 2 days). Have you completed or progressed this item?`;
}

async function notifyAllUsers(message: string, meta: Record<string, any>) {
  const userRepo = AppDataSource.getRepository(User);
  const notificationRepo = AppDataSource.getRepository(Notification);
  const users = await userRepo.find({ select: ["id"] });
  for (const user of users) {
    const existing = await notificationRepo.findOne({
      where: { userId: user.id, message, type: "sales-order-item-due" },
      order: { createdAt: "DESC" },
    });
    if (existing) continue;
    const notification = notificationRepo.create({
      userId: user.id,
      message,
      type: "sales-order-item-due",
      icon: "⚠️",
      meta,
    });
    await notificationRepo.save(notification);
  }
}

export function startSalesOrderItemDueReminderCron() {
  const runCheck = async () => {
    try {
      const itemRepo = AppDataSource.getRepository(SalesOrderItem);
      const items = await itemRepo
        .createQueryBuilder("item")
        .leftJoinAndSelect("item.salesOrder", "order")
        .andWhere(
          "(item.ordered_date IS NOT NULL OR item.production_due_date IS NOT NULL OR item.ship_by_date IS NOT NULL OR item.delivery_due_date IS NOT NULL)"
        )
        .getMany();

      const statusSet = new Set(["in-progress", "in progress", "processing", "active"]);

      for (const item of items) {
        const status = (item.salesOrder?.status || "").toLowerCase();
        if (!statusSet.has(status)) continue;
        const orderNumber = item.salesOrder?.sales_order_number || `SO-${item.salesOrder?.id || ""}`;
        const itemTitle = item.itemTitle || "Item";
        for (const field of DUE_FIELDS) {
          const rawValue = (item as any)[field.key] as string | Date | null;
          const date = toDateOnly(rawValue);
          if (!date) continue;
          const diff = daysUntil(date);
          if (diff < 0 || diff > 2) continue;
          const message = buildMessage(field.label, itemTitle, orderNumber, date);
          await notifyAllUsers(message, {
            itemId: item.id,
            orderId: item.salesOrder?.id || null,
            orderNumber,
            field: field.key,
            dueDate: formatDate(date),
          });
        }
      }
    } catch (err) {
      console.error("[SalesOrderDueReminder] Error:", err);
    }
  };

  runCheck();
  cron.schedule("*/5 * * * *", runCheck);
  console.log("✔ Sales Order item due reminder cron started");
}
