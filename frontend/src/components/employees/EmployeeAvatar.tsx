import type { Employee } from "../../types/employee.types";
import { EmployeeAvatar as SharedEmployeeAvatar } from "../shared/EmployeeAvatar";

export function EmployeeAvatar({ employee, size = "md" }: { employee: Employee; size?: "sm" | "md" }) {
  const mappedSize = size === "sm" ? "sm" : "md";
  const name = employee.fullName || employee.email || "?";
  return (
    <SharedEmployeeAvatar
      name={name}
      size={mappedSize}
      avatarUrl={(employee as any).avatarUrl ?? employee.profileImage ?? null}
      avatarPresetId={(employee as any).avatarPresetId ?? null}
    />
  );
}
