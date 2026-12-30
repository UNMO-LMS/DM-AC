import { api } from "../lib/api";
import {
  WORKFLOW_CATALOG_FALLBACK,
  WORKFLOW_CATEGORY_LABELS,
} from "../lib/workflowCatalogFallback";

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

export type WorkflowEnforcementMode = "strict" | "warn";

export type SectionRule = {
  entityType: string;
  sectionKey: string;
  fieldKey?: string;
  enforcementMode?: WorkflowEnforcementMode;
  requiredTagIds: number[];
  requiredTagNames: string[];
};

export type SectionFieldCatalogItem = {
  key: string;
  label: string;
  type?: string;
};

export type SectionCatalogItem = {
  key: string;
  label: string;
  tabKey?: string;
  tabLabel?: string;
  fields?: SectionFieldCatalogItem[];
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
  enforcementMode?: WorkflowEnforcementMode;
  requiredTagIds: number[];
  requiredTagNames: string[];
  isFieldOverride?: boolean;
  /** @deprecated use requiredTagNames */
  requiredTagId?: number | null;
  /** @deprecated use requiredTagNames */
  requiredTagName?: string | null;
};

export type EntityPermissions = {
  sections: Record<string, SectionPermission>;
  fields?: Record<string, SectionPermission>;
  pageTags: { id: number; name: string }[];
  allPageTags: { id: number; name: string }[];
};

export type WorkflowTask = {
  id: number;
  /** "task" = a row from the new task queue; otherwise id is a notification id. */
  source?: "task";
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

export type TagSupport = "full" | "sections" | "planned";

export type ScreenSection = SectionCatalogItem & {
  layout?: { tab: string; column: "left" | "right" | "full" };
  /** What finishes the work, for sections the app tracks itself (jobs, GRNs, reviews). */
  finishedWhen?: string;
};

export type ScreenCatalog = {
  sections: Record<string, ScreenSection[]>;
  categoryLabels: Record<string, string>;
  support: Record<string, TagSupport>;
};

export type TagMemberInfo = {
  employeeId: number;
  name: string;
  avatarUrl?: string | null;
  avatarPresetId?: string | null;
  priorityOrder: number;
};

/** What the live form needs to know about one tagged section or field. */
export type TargetAccess = SectionPermission & {
  inheritedFromPage?: boolean;
  tags?: { id: number; name: string; members: TagMemberInfo[] }[];
  task?: {
    id: number;
    status: string;
    tagId: number;
    assigneeId: number | null;
    assigneeName: string | null;
    isMine: boolean;
    /** Fields filled from the customer, waiting for this tag to check them. */
    toCheck?: string[];
  } | null;
};

export type ScreenAccess = {
  sections: Record<string, TargetAccess>;
  fields: Record<string, TargetAccess>;
  /** "section.field" → tags still to check a value filled from the customer. */
  fromCustomer?: Record<string, string[]>;
  pageTags: { id: number; name: string }[];
  allPageTags: { id: number; name: string }[];
};

export type QueueTask = {
  id: number;
  entityType: string;
  entityTypeLabel: string;
  entityId: number;
  entityLabel: string;
  entitySubtitle: string | null;
  sectionKey: string;
  fieldKey: string;
  targetLabel: string;
  missing: string[];
  /** Filled from the customer by someone outside the tag: confirm rather than fill in. */
  toCheck?: string[];
  tagId: number;
  tagName: string;
  status: "pending" | "processing" | "completed" | "cancelled";
  assignee: { id: number; name: string; avatarUrl?: string | null; avatarPresetId?: string | null } | null;
  assignedAt: string;
  completedAt: string | null;
  passedByName: string | null;
  passNote: string | null;
  canPass: boolean;
  actionUrl: string;
};

export type OverrideEntry = {
  id: number;
  entityType: string;
  entityId: number;
  recordLabel?: string;
  sectionLabel: string | null;
  sectionKey: string | null;
  userName: string | null;
  summary: string | null;
  at: string;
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
  listSectionCatalog: async () => {
    const res = await api.get("/api/workflow/sections");
    const serverSections = (res.data?.sections ?? {}) as Record<string, SectionCatalogItem[]>;
    const merged: Record<string, SectionCatalogItem[]> = { ...WORKFLOW_CATALOG_FALLBACK };
    for (const [mod, items] of Object.entries(serverSections)) {
      const fallbackItems = WORKFLOW_CATALOG_FALLBACK[mod] || [];
      const fallbackMap = new Map(fallbackItems.map((it) => [it.key, it]));
      const combined: SectionCatalogItem[] = items.map((s) => {
        const fb = fallbackMap.get(s.key);
        return {
          ...fb,
          ...s,
          fields: s.fields?.length ? s.fields : fb?.fields,
          tabKey: s.tabKey || fb?.tabKey,
          tabLabel: s.tabLabel || fb?.tabLabel,
        };
      });
      for (const fb of fallbackItems) {
        if (!combined.some((c) => c.key === fb.key)) combined.push(fb);
      }
      merged[mod] = combined;
    }
    return {
      sections: merged,
      categoryLabels: {
        ...WORKFLOW_CATEGORY_LABELS,
        ...((res.data?.categoryLabels ?? {}) as Record<string, string>),
      },
    };
  },
  listSectionRules: async (entityType?: string) => {
    const qs = entityType ? `?entityType=${encodeURIComponent(entityType)}` : "";
    const res = await api.get(`/api/workflow/section-rules${qs}`);
    return (res.data?.rules ?? []) as SectionRule[];
  },
  setSectionTags: async (payload: {
    entityType: string;
    sectionKey: string;
    fieldKey?: string;
    enforcementMode?: WorkflowEnforcementMode;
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
      fields: (res.data?.fields ?? {}) as Record<string, SectionPermission>,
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
  updateTaskStatus: async (
    notificationId: number,
    taskStatus: "pending" | "processing" | "completed",
    source?: "task"
  ) => {
    if (source === "task") return workflowService.setQueueTaskStatus(notificationId, taskStatus);
    const res = await api.patch(`/api/workflow/my-tasks/${notificationId}`, { taskStatus });
    return res.data;
  },

  /* ---------------- tag engine (quotations first) ---------------- */
  screenCatalog: async (): Promise<ScreenCatalog> => {
    const res = await api.get("/api/workflow/sections");
    return {
      sections: (res.data?.sections ?? {}) as Record<string, ScreenSection[]>,
      categoryLabels: (res.data?.categoryLabels ?? {}) as Record<string, string>,
      support: (res.data?.support ?? {}) as Record<string, TagSupport>,
    };
  },
  screenAccess: async (entityType: string, entityId?: number | null): Promise<ScreenAccess> => {
    const qs = new URLSearchParams({ entityType });
    if (entityId) qs.set("entityId", String(entityId));
    const res = await api.get(`/api/workflow/my-permissions?${qs}`);
    return {
      sections: res.data?.sections ?? {},
      fields: res.data?.fields ?? {},
      fromCustomer: res.data?.fromCustomer ?? {},
      pageTags: res.data?.pageTags ?? [],
      allPageTags: res.data?.allPageTags ?? [],
    };
  },
  queue: async (scope: "mine" | "team" | "all", status: "open" | "completed" = "open") => {
    const res = await api.get(`/api/workflow/tasks?scope=${scope}&status=${status}`);
    return (res.data?.tasks ?? []) as QueueTask[];
  },
  passQueueTasks: async (taskIds: number[], toEmployeeId: number, note?: string) => {
    const res = await api.post("/api/workflow/tasks/pass", { taskIds, toEmployeeId, note });
    return res.data as { passed: number; toName: string; skipped: { id: number; reason: string }[] };
  },
  setQueueTaskStatus: async (taskId: number, status: "pending" | "processing" | "completed") => {
    const res = await api.patch(`/api/workflow/tasks/${taskId}`, { status });
    return res.data;
  },
  requestAccess: async (payload: {
    entityType: string;
    entityId?: number | null;
    sectionKey: string;
    fieldKey?: string;
  }) => {
    const res = await api.post("/api/workflow/request-access", payload);
    return res.data as { notified: number };
  },
  acknowledgeOverride: async (entityType: string, entityId: number, sectionKey: string) => {
    const res = await api.post("/api/workflow/acknowledge-override", { entityType, entityId, sectionKey });
    return res.data;
  },
  overrides: async () => {
    const res = await api.get("/api/workflow/overrides");
    return (res.data?.overrides ?? []) as OverrideEntry[];
  },
};
