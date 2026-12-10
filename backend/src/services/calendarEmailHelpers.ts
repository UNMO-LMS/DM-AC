import { AppDataSource } from "../config/data-source";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";

/** Calendar events created for PO warehouse receive dates — one daily digest, not per-item emails. */
export async function getPoLinkedCalendarEventIds(): Promise<Set<number>> {
  const rows = await AppDataSource.getRepository(PurchaseOrderItem)
    .createQueryBuilder("poi")
    .select("poi.calendar_event_id", "calendarEventId")
    .where("poi.calendar_event_id IS NOT NULL")
    .getRawMany<{ calendarEventId: number }>();

  return new Set(
    rows
      .map((r) => Number(r.calendarEventId))
      .filter((id) => Number.isFinite(id) && id > 0)
  );
}

export async function isPoLinkedCalendarEvent(eventId: number): Promise<boolean> {
  const count = await AppDataSource.getRepository(PurchaseOrderItem).count({
    where: { calendarEventId: eventId },
  });
  return count > 0;
}
