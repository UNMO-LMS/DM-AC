import { api } from "../lib/api";

export type WorkflowTagType = "machine" | "process" | "other";

export type WorkflowTagMember = {
  id: number;
  employeeId: number;
  priorityOrder: number;
  employee: {
    id: number;
    name: string;
    email?: string;
    avatarUrl?: string | null;
    avatarPresetId?: string | null;
  } | null;
};

export type WorkflowTagResource = {
  id: number;
  name: string;
  code?: string;
  category?: string;
};

export type WorkflowTag = {
  id: number;
  name: string;
  description?: string | null;
  tagType?: WorkflowTagType;
  resourceId?: number | null;
  resource?: WorkflowTagResource | null;
  members: WorkflowTagMember[];
};

export type DocumentWorkflowTagAttachment = {
  attachmentId: number;
  tagId: number;
  id: number;
  name: string;
  description?: string | null;
  tagType?: WorkflowTagType;
  resourceId?: number | null;
  resource?: { id: number; name: string; category?: string } | null;
  members?: {
    employeeId: number;
    name: string;
    avatarUrl?: string | null;
    avatarPresetId?: string | null;
    priorityOrder: number;
  }[];
};

export type SectionRule = {
  entityType: string;
  sectionKey: string;
  requiredTagIds: number[];
  requiredTagNames: string[];
};

export type SectionCatalogItem = {
  key: string;
  label: string;
  description?: string;
};

export type TransitionRule = {
  id: number;
  entityType: string;
  fromStatus: string;
  toStatus: string;
  completionStrategyKey: string;
  strategyConfig?: string | null;
  notifyTagIds?: string | null;
  emailTemplateKey?: string | null;
  notificationMessage?: string | null;
  isActive?: boolean;
};

export type SectionPermission = {
  hasPermission: boolean;
  requiredTagIds: number[];
  requiredTagNames: string[];
  /** @deprecated use requiredTagNames */
  requiredTagId?: number | null;
  /** @deprecated use requiredTagNames */
  requiredTagName?: string | null;
};

export type EntityPermissions = {
  sections: Record<string, SectionPermission>;
  pageTags: { id: number; name: string }[];
  allPageTags: { id: number; name: string }[];
};

export type WorkflowTask = {
  id: number;
  message: string;
  type: string;
  taskStatus: "pending" | "processing" | "completed";
  createdAt: string;
  assignedDate?: string;
  dueDate?: string;
  isLate?: boolean;
  pendingSectionKeys?: string[];
  entityType?: string;
  entityId?: number;
  sectionKey?: string;
  actionUrl?: string;
  tagName?: string;
  tagId?: number;
  canHandoff?: boolean;
  quotationNumber?: string;
  contractNo?: string;
};

export type WorkflowTaskBuckets = {
  today: WorkflowTask[];
  late: WorkflowTask[];
  all: WorkflowTask[];
};

export const workflowService = {
  listTags: async () => {
    const res = await api.get("/api/workflow/tags");
    return (res.data?.tags ?? []) as WorkflowTag[];
  },
  createTag: async (
    name: string,
    description?: string,
    extras?: { tagType?: WorkflowTagType; resourceId?: number | null }
  ) => {
    const res = await api.post("/api/workflow/tags", {
      name,
      description,
      tagType: extras?.tagType || "other",
      resourceId: extras?.tagType === "other" ? null : extras?.resourceId ?? null,
    });
    return res.data as {
      ok: boolean;
      tag?: {
        id: number;
        name: string;
        description?: string | null;
        tagType?: WorkflowTagType;
        resourceId?: number | null;
      };
    };
  },
  updateTag: async (
    id: number,
    payload: {
      name?: string;
      description?: string | null;
      tagType?: WorkflowTagType;
      resourceId?: number | null;
    }
  ) => {
    const res = await api.put(`/api/workflow/tags/${id}`, payload);
    return res.data;
  },
  listDocumentTags: async (entityType: string, entityId: number) => {
    const res = await api.get(
      `/api/workflow/document-tags?entityType=${encodeURIComponent(entityType)}&entityId=${entityId}`
    );
    return (res.data?.tags ?? []) as DocumentWorkflowTagAttachment[];
  },
  attachDocumentTag: async (entityType: string, entityId: number, tagId: number) => {
    const res = await api.post("/api/workflow/document-tags", { entityType, entityId, tagId });
    return res.data;
  },
  detachDocumentTag: async (entityType: string, entityId: number, tagId: number) => {
    const res = await api.delete(`/api/workflow/document-tags/${tagId}`, {
      data: { entityType, entityId },
    });
    return res.data;
  },
  deleteTag: async (id: number) => {
    const res = await api.delete(`/api/workflow/tags/${id}`);
    return res.data;
  },
  addMember: async (tagId: number, employeeId: number) => {
    const res = await api.post(`/api/workflow/tags/${tagId}/members`, { employeeId });
    return res.data;
  },
  removeMember: async (tagId: number, membershipId: number) => {
    const res = await api.delete(`/api/workflow/tags/${tagId}/members/${membershipId}`);
    return res.data;
  },
  reorderMembers: async (tagId: number, orderedEmployeeIds: number[]) => {
    const res = await api.put(`/api/workflow/tags/${tagId}/members/reorder`, { orderedEmployeeIds });
    return res.data;
  },
  listSections: async () => {
    const res = await api.get("/api/workflow/sections");
    return (res.data?.sections ?? {}) as Record<string, SectionCatalogItem[]>;
  },
  listSectionRules: async (entityType?: string) => {
    const qs = entityType ? `?entityType=${encodeURIComponent(entityType)}` : "";
    const res = await api.get(`/api/workflow/section-rules${qs}`);
    return (res.data?.rules ?? []) as SectionRule[];
  },
  setSectionTags: async (payload: {
    entityType: string;
    sectionKey: string;
    requiredTagIds: number[];
  }) => {
    const res = await api.put("/api/workflow/section-rules", payload);
    return res.data;
  },
  listTransitionRules: async (entityType?: string) => {
    const qs = entityType ? `?entityType=${encodeURIComponent(entityType)}` : "";
    const res = await api.get(`/api/workflow/transition-rules${qs}`);
    return (res.data?.rules ?? []) as TransitionRule[];
  },
  upsertTransitionRule: async (payload: {
    id?: number;
    entityType: string;
    fromStatus: string;
    toStatus: string;
    completionStrategyKey?: string;
    strategyConfig?: string | null;
    notifyTagIds?: number[] | string | null;
    emailTemplateKey?: string | null;
    notificationMessage?: string | null;
    isActive?: boolean;
  }) => {
    const res = await api.post("/api/workflow/transition-rules", payload);
    return res.data;
  },
  deleteTransitionRule: async (id: number) => {
    const res = await api.delete(`/api/workflow/transition-rules/${id}`);
    return res.data;
  },
  myPermissions: async (entityType: string) => {
    const res = await api.get(`/api/workflow/my-permissions?entityType=${encodeURIComponent(entityType)}`);
    return {
      sections: (res.data?.sections ?? {}) as Record<string, SectionPermission>,
      pageTags: (res.data?.pageTags ?? []) as { id: number; name: string }[],
      allPageTags: (res.data?.allPageTags ?? []) as { id: number; name: string }[],
    } satisfies EntityPermissions;
  },
  entityPageTags: async (entityType: string) => {
    const res = await api.get(`/api/workflow/entity-tags?entityType=${encodeURIComponent(entityType)}`);
    return {
      tags: (res.data?.tags ?? []) as { id: number; name: string }[],
      fullPageTags: (res.data?.fullPageTags ?? []) as {
        id: number;
        name: string;
        scope?: string;
        sectionKeys?: string[];
        members?: {
          employeeId: number;
          name: string;
          avatarUrl?: string | null;
          avatarPresetId?: string | null;
          priorityOrder: number;
        }[];
      }[],
      allTags: (res.data?.allTags ?? []) as {
        id: number;
        name: string;
        scope?: string;
        sectionKeys?: string[];
        members?: {
          employeeId: number;
          name: string;
          avatarUrl?: string | null;
          avatarPresetId?: string | null;
          priorityOrder: number;
        }[];
      }[],
    };
  },
  handoff: async (payload: {
    tagId: number;
    entityType: string;
    entityId: number;
    sectionKey: string;
  }) => {
    const res = await api.post("/api/workflow/handoff", payload);
    return res.data;
  },
  assignTask: async (payload: {
    tagId: number;
    assigneeId: number;
    title: string;
    description?: string;
    entityType?: string;
    entityId?: number;
    sectionKey?: string;
  }) => {
    const res = await api.post("/api/workflow/assign-task", payload);
    return res.data;
  },
  assignableMembers: async (tagId: number) => {
    const res = await api.get(`/api/workflow/tags/${tagId}/assignable-members`);
    return (res.data?.members ?? []) as {
      employeeId: number;
      name: string;
      priorityOrder: number;
      priorityLabel: string;
    }[];
  },
  sectionUnlock: async (entityType: string, entityId: number) => {
    const res = await api.get(
      `/api/workflow/section-unlock?entityType=${encodeURIComponent(entityType)}&entityId=${entityId}`
    );
    return (res.data?.sections ?? {}) as Record<
      string,
      { unlocked: boolean; missingPrerequisites: string[] }
    >;
  },
  sectionAccess: async (entityType: string, entityId: number, sectionKey: string) => {
    const res = await api.get(
      `/api/workflow/section-access?entityType=${encodeURIComponent(entityType)}&entityId=${entityId}&sectionKey=${encodeURIComponent(sectionKey)}`
    );
    return res.data as {
      ok: boolean;
      allowed: boolean;
      reason?: string;
      canHandoff?: boolean;
      tagId?: number | null;
      settled?: boolean;
    };
  },
  getSectionSequence: async (entityType: string) => {
    const res = await api.get(
      `/api/workflow/section-sequence?entityType=${encodeURIComponent(entityType)}`
    );
    return (res.data?.sequence ?? []) as string[];
  },
  saveSectionSequence: async (entityType: string, orderedSectionKeys: string[]) => {
    const res = await api.put("/api/workflow/section-sequence", { entityType, orderedSectionKeys });
    return (res.data?.sequence ?? []) as string[];
  },
  myTasks: async (includeCompleted = false, grouped = false) => {
    const res = await api.get(
      `/api/workflow/my-tasks?includeCompleted=${includeCompleted}&grouped=${grouped}`
    );
    if (grouped) {
      return {
        today: (res.data?.today ?? []) as WorkflowTask[],
        late: (res.data?.late ?? []) as WorkflowTask[],
        all: (res.data?.all ?? res.data?.tasks ?? []) as WorkflowTask[],
      } satisfies WorkflowTaskBuckets;
    }
    return (res.data?.tasks ?? []) as WorkflowTask[];
  },
  employeeTasks: async (employeeId: number, includeCompleted = false, grouped = false) => {
    const res = await api.get(
      `/api/workflow/employee-tasks/${employeeId}?includeCompleted=${includeCompleted}&grouped=${grouped}`
    );
    if (grouped) {
      return {
        today: (res.data?.today ?? []) as WorkflowTask[],
        late: (res.data?.late ?? []) as WorkflowTask[],
        all: (res.data?.all ?? res.data?.tasks ?? []) as WorkflowTask[],
      } satisfies WorkflowTaskBuckets;
    }
    return (res.data?.tasks ?? []) as WorkflowTask[];
  },
  updateTaskStatus: async (notificationId: number, taskStatus: "pending" | "processing" | "completed") => {
    const res = await api.patch(`/api/workflow/my-tasks/${notificationId}`, { taskStatus });
    return res.data;
  },
};
