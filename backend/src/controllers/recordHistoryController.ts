import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { RecordEditHistory } from "../entity/RecordEditHistory";
import { User } from "../entity/User";

const allowedTypes = new Set([
  "quotation",
  "sales-order",
  "purchase-order",
  "customer",
  "vendor",
  "job",
  "rfq",
  "contract-review",
  "goods-receipt",
  "quality-inspection",
  "employee",
]);

export const getRecordHistory = async (req: Request, res: Response) => {
  try {
    const { type, id } = req.params as { type: string; id: string };
    if (!allowedTypes.has(type)) {
      return res.status(400).json({ ok: false, message: "Invalid history type" });
    }
    const recordId = Number(id);
    if (!recordId || Number.isNaN(recordId)) {
      return res.status(400).json({ ok: false, message: "Invalid record id" });
    }
    const limit = Math.max(1, Math.min(Number(req.query.limit) || 10, 50));
    const historyRepo = AppDataSource.getRepository(RecordEditHistory);
    const history = await historyRepo.find({
      where: { recordType: type, recordId },
      order: { updatedAt: "DESC" },
      take: limit,
    });

    const userIds = [...new Set(history.map((h) => h.updatedByUserId).filter((id): id is number => id !== null))];
    const userMap = new Map<number, { profileImage: string | null; avatarPresetId: string | null }>();
    if (userIds.length > 0) {
      const users = await AppDataSource.getRepository(User)
        .createQueryBuilder("user")
        .where("user.id IN (:...userIds)", { userIds })
        .select(["user.id", "user.profileImage", "user.avatarPresetId"])
        .getMany();
      users.forEach((u) => userMap.set(u.id, { profileImage: u.profileImage, avatarPresetId: u.avatarPresetId }));
    }

    const enhancedHistory = history.map((h) => {
      const uInfo = h.updatedByUserId ? userMap.get(h.updatedByUserId) : null;
      return {
        ...h,
        avatarUrl: uInfo?.profileImage || null,
        avatarPresetId: uInfo?.avatarPresetId || null,
      };
    });

    return res.json({ ok: true, history: enhancedHistory });
  } catch (err) {
    console.error("[RecordHistory] fetch error:", err);
    return res.status(500).json({ ok: false, message: "Failed to fetch history" });
  }
};
