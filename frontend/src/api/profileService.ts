import { api } from "../lib/api";
import type {
  ChangePasswordPayload,
  EmployeeProfile,
  MachinistRequestPayload,
  ProfileRole,
  UpdateProfilePayload,
} from "../types/profile.types";

function mapProfileUser(
  user: Record<string, unknown>,
  extras?: { machinistRequestPending?: boolean }
): EmployeeProfile {
  const role = (user.role as ProfileRole) || "admin";
  const alsoApproved = Boolean(user.alsoMachinistApprovedAt || user.alsoMachinistApproved);
  const isMachinist = role === "machinist" || alsoApproved;
  let machinistRequestStatus: EmployeeProfile["machinistRequestStatus"] = "none";
  if (isMachinist) machinistRequestStatus = "approved";
  else if (extras?.machinistRequestPending) machinistRequestStatus = "pending";

  const rawImage =
    (typeof user.profileImage === "string" && user.profileImage.trim()) ||
    (typeof user.avatarUrl === "string" && user.avatarUrl.trim()) ||
    "";
  const rawPreset =
    user.avatarPresetId != null && String(user.avatarPresetId).trim()
      ? String(user.avatarPresetId).trim()
      : "";

  return {
    id: Number(user.id),
    fullName: String(user.fullName || ""),
    email: String(user.email || ""),
    phone: user.phone ? String(user.phone) : undefined,
    avatarUrl: rawImage || undefined,
    avatarPresetId: rawPreset || undefined,
    role,
    designation: user.designation ? String(user.designation) : undefined,
    department: user.department ? String(user.department) : undefined,
    team: user.team ? String(user.team) : undefined,
    managerName: user.managerName ? String(user.managerName) : undefined,
    location: user.location ? String(user.location) : undefined,
    shiftLabel: user.shiftLabel ? String(user.shiftLabel) : undefined,
    skills: user.skills ? String(user.skills) : undefined,
    gender: user.gender ? String(user.gender) : undefined,
    country: user.country ? String(user.country) : undefined,
    isMachinist,
    machinistRequestStatus,
    createdAt: user.createdAt ? String(user.createdAt) : undefined,
  };
}

export const profileService = {
  getMyProfile: async (): Promise<EmployeeProfile> => {
    const [profileRes, meRes] = await Promise.all([
      api.get("/api/profile/get"),
      api.get("/api/auth/me"),
    ]);
    const user = profileRes.data?.user ?? {};
    return mapProfileUser(user, {
      machinistRequestPending: Boolean(meRes.data?.machinistRequestPending),
    });
  },

  updateProfile: async (payload: UpdateProfilePayload, avatarFile?: File | null) => {
    const form = new FormData();
    if (payload.fullName !== undefined) form.append("fullName", payload.fullName);
    if (payload.phone !== undefined) form.append("phone", payload.phone);
    if (payload.email !== undefined) form.append("email", payload.email);
    if (payload.gender !== undefined) form.append("gender", payload.gender);
    if (payload.country !== undefined) form.append("country", payload.country);
    if (payload.designation !== undefined) form.append("designation", payload.designation);
    if (payload.department !== undefined) form.append("department", payload.department);
    if (payload.team !== undefined) form.append("team", payload.team);
    if (payload.managerName !== undefined) form.append("managerName", payload.managerName);
    if (payload.location !== undefined) form.append("location", payload.location);
    if (payload.shiftLabel !== undefined) form.append("shiftLabel", payload.shiftLabel);
    if (payload.skills !== undefined) form.append("skills", payload.skills);
    // Only send avatarPresetId when the user deliberately picked one, OR when uploading a file
    // (which must clear the preset). Sending null/empty wipes the existing preset unintentionally.
    if (avatarFile) {
      // A new file upload always clears the preset
      form.append("avatarPresetId", "");
    } else if (payload.avatarPresetId !== undefined && payload.avatarPresetId !== null && payload.avatarPresetId !== "") {
      form.append("avatarPresetId", payload.avatarPresetId);
    }
    if (avatarFile) form.append("profileImage", avatarFile);

    const res = await api.post("/api/profile/update", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    if (!res.data?.ok) throw new Error(res.data?.message || "Update failed");
    const mapped = mapProfileUser(res.data.user ?? {});
    // Add a cache-busting timestamp to the avatarUrl so it matches exactly what
    // GET /api/auth/me returns (which also adds ?v=<updatedAt>). This prevents
    // the optimistic state and the background refetch from disagreeing on the URL,
    // which would otherwise cause an unnecessary image reload / stale-avatar flash.
    if (mapped.avatarUrl && mapped.avatarUrl.startsWith("/") && !mapped.avatarUrl.includes("?v=")) {
      mapped.avatarUrl = `${mapped.avatarUrl}?v=${Date.now()}`;
    }
    return {
      ...mapped,
      pendingApproval: Boolean(res.data?.pendingApproval),
      message: res.data?.message,
    };
  },

  changePassword: async (payload: ChangePasswordPayload) => {
    const res = await api.post("/api/profile/change-password", payload);
    if (!res.data?.ok) throw new Error(res.data?.message || "Password change failed");
    return res.data as { success: boolean };
  },

  requestMachinistAccess: async (payload: MachinistRequestPayload) => {
    const res = await api.post("/api/users/become-machinist", payload);
    if (!res.data?.ok) throw new Error(res.data?.message || "Request failed");
    return res.data as { success: boolean };
  },

  approveChangeRequest: async (requestId: number) => {
    const res = await api.post(`/api/profile/change-requests/${requestId}/approve`);
    if (!res.data?.ok) throw new Error(res.data?.message || "Approval failed");
    return res.data;
  },

  rejectChangeRequest: async (requestId: number, reason?: string) => {
    const res = await api.post(`/api/profile/change-requests/${requestId}/reject`, { reason });
    if (!res.data?.ok) throw new Error(res.data?.message || "Rejection failed");
    return res.data;
  },
};
