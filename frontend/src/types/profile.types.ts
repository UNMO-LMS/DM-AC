export type ProfileRole = "admin" | "director" | "accountant" | "machinist";

export type MachinistRequestStatus = "none" | "pending" | "approved" | "rejected";

export interface EmployeeProfile {
  id: number;
  fullName: string;
  email: string;
  phone?: string;
  avatarUrl?: string;
  avatarPresetId?: string;
  role: ProfileRole;
  designation?: string;
  department?: string;
  team?: string;
  managerName?: string;
  location?: string;
  shiftLabel?: string;
  skills?: string;
  gender?: string;
  country?: string;
  isMachinist: boolean;
  machinistRequestStatus: MachinistRequestStatus;
  createdAt?: string;
}

export interface UpdateProfilePayload {
  fullName?: string;
  phone?: string;
  email?: string;
  gender?: string;
  country?: string;
  designation?: string;
  department?: string;
  team?: string;
  managerName?: string;
  location?: string;
  shiftLabel?: string;
  skills?: string;
  avatarPresetId?: string | null;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface MachinistRequestPayload {
  password: string;
  pin: string;
  machineIds: number[];
}
