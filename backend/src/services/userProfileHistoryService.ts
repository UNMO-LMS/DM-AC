import { AppDataSource } from "../config/data-source";
import { UserProfileHistory } from "../entity/UserProfileHistory";
import { User } from "../entity/User";

export async function recordProfileFieldChanges(params: {
  targetUserId: number;
  actorUserId: number | null;
  actorName: string | null;
  oldUser: Partial<User>;
  newFields: Record<string, any>;
}): Promise<void> {
  const { targetUserId, actorUserId, actorName, oldUser, newFields } = params;
  if (!targetUserId || !newFields) return;

  try {
    const historyRepo = AppDataSource.getRepository(UserProfileHistory);
    const historyEntries: UserProfileHistory[] = [];

    const fieldMap: Record<string, keyof User> = {
      fullName: "fullName",
      phone: "phone",
      email: "email",
      gender: "gender",
      country: "country",
      designation: "designation",
      department: "department",
      team: "team",
      managerId: "managerId",
      managerName: "managerName",
      location: "location",
      shiftLabel: "shiftLabel",
      skills: "skills",
      profileImage: "profileImage",
      avatarPresetId: "avatarPresetId",
      managerNotes: "managerNotes",
      emergencyContactName: "emergencyContactName",
      emergencyContactPhone: "emergencyContactPhone",
      reportingManagerName: "reportingManagerName",
      reportingManagerPhone: "reportingManagerPhone",
      breakMinutes: "breakMinutes",
    };

    for (const [inputKey, userProp] of Object.entries(fieldMap)) {
      if (newFields[inputKey] === undefined) continue;

      const oldVal = oldUser[userProp] != null ? String(oldUser[userProp]) : null;
      const newVal = newFields[inputKey] != null ? String(newFields[inputKey]) : null;

      // Skip logging if value hasn't actually changed
      if (oldVal === newVal) continue;
      if (oldVal === "" && newVal === null) continue;
      if (oldVal === null && newVal === "") continue;

      const entry = historyRepo.create({
        userId: targetUserId,
        fieldName: inputKey,
        oldValue: oldVal,
        newValue: newVal,
        changedByUserId: actorUserId,
        changedByName: actorName,
      });
      historyEntries.push(entry);
    }

    if (historyEntries.length > 0) {
      await historyRepo.save(historyEntries);
    }
  } catch (err) {
    console.error("[UserProfileHistory] Failed to log profile changes:", err);
  }
}
