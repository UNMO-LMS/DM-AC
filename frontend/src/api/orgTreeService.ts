import { api } from "../lib/api";

export type OrgTreeNode = {
  id: number;
  fullName: string;
  email: string;
  roleName: string;
  orgRoleId: number | null;
  isDirectorTier: boolean;
  accessTier: string;
  reportsToUserId: number | null;
  contractedHours: number;
  holidayRemaining: number;
  holidayEntitlement: number;
  tagCount: number;
  tags: string[];
  profileImage: string | null;
  avatarPresetId: string | null;
  children: OrgTreeNode[];
};

export type OrgRoleDto = {
  id: number;
  name: string;
  isDirectorTier: boolean;
  accessTier: string;
  sortOrder: number;
};

export type TeamMemberDto = {
  id: number;
  fullName: string;
  email: string;
  roleName: string;
  jobTitle: string;
  reportsToUserId: number | null;
  profileImage: string | null;
  avatarPresetId: string | null;
  isDirectorTier: boolean;
};

export type MyTeamResponse = {
  ok: boolean;
  viewMode: "director" | "manager" | "member";
  me: TeamMemberDto;
  lineManager: TeamMemberDto | null;
  managementChain: TeamMemberDto[];
  directReports: TeamMemberDto[];
  peers: TeamMemberDto[];
  managerTeams?: Array<{ manager: TeamMemberDto; members: TeamMemberDto[] }>;
  teamName: string;
  phase2: Record<string, { status: string; label: string }>;
};

export const orgTreeService = {
  getTree: async () => {
    const res = await api.get("/api/org/tree");
    return {
      directors: (res.data?.directors || []) as OrgTreeNode[],
      roots: (res.data?.roots || []) as OrgTreeNode[],
      roles: (res.data?.roles || []) as OrgRoleDto[],
    };
  },

  getMyTeam: async (): Promise<MyTeamResponse> => {
    const res = await api.get("/api/org/my-team");
    return res.data as MyTeamResponse;
  },

  moveEmployee: async (employeeId: number, reportsToUserId: number | null) => {
    const res = await api.patch(`/api/org/users/${employeeId}/reports-to`, { reportsToUserId });
    return res.data;
  },

  listRoles: async () => {
    const res = await api.get("/api/org/roles");
    return (res.data?.roles || []) as OrgRoleDto[];
  },

  createRole: async (payload: {
    name: string;
    isDirectorTier?: boolean;
    accessTier?: string;
  }) => {
    const res = await api.post("/api/org/roles", payload);
    return res.data?.role as OrgRoleDto;
  },

  getScreenAccess: async () => {
    const res = await api.get("/api/org/screen-access");
    return res.data as {
      screens: Array<{ key: string; label: string; path: string; module?: string }>;
      rules: Array<{ id: number; screenKey: string; allowedRoleIds: number[] }>;
    };
  },

  updateScreenAccess: async (screenKey: string, allowedRoleIds: number[]) => {
    const res = await api.put(`/api/org/screen-access/${screenKey}`, { allowedRoleIds });
    return res.data?.rule;
  },
};
