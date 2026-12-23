import React, { useEffect, useMemo, useState, useRef } from "react";
import { ItemTabSkeleton } from "./ItemTabSkeleton";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  GripVertical,
  Loader2,
  Plus,
  Trash2,
  Save,
  Layers,
  Clock,
  Timer,
  Zap,
} from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../../../lib/api";
import { routingService } from "../../../api/routingService";
import { itemService } from "../../../api/itemService";
import { isMakeItem } from "../../../lib/itemFilters";
import { formatItemCurrency, machineDetailUrl } from "../../../lib/itemDetailUtils";
import { getEntityPaletteIndex } from "../../../lib/entityColor";
import { EntityAvatar } from "../../shared/EntityAvatar";
import { ServiceCard } from "../../ui/service-card";
import { ImageUploadField } from "../../ui/image-uploader";
import { SlowBorderBeam } from "../../ui/slow-border-beam";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AnimatePresence, motion, Reorder, useDragControls, type DragControls } from "motion/react";
import { VendorAvatar } from "../../shared/VendorAvatar";
import { SearchableVendorSelect } from "../../shared/SearchableVendorSelect";
import type { CatalogItem } from "../../../types/item.types";
import type { ScheduleMachine, ScheduleAssignment } from "../../../types/scheduling.types";
import { getMachineAvailability } from "../../../lib/schedulingUtils";
import {
  RoutingResourceSidebar,
  readRoutingDragData,
  type RoutingDragPayload,
} from "../../routing/RoutingResourceSidebar";
import { RoutingTemplatePanel } from "../../routing/RoutingTemplatePanel";
import toast from "react-hot-toast";
import { useCurrentUser } from "../../../hooks/useCurrentUser";
import {
  attachRoutingTabGlobalErrors,
  newRoutingDragLogSession,
  routingDragEnd,
  routingDragOverCard,
  routingDragStart,
  routingDrop,
  routingFetchFailure,
  routingFetchStart,
  routingFetchSuccess,
  routingListSummary,
  routingReorderFailure,
  routingReorderStart,
  routingReorderSuccess,
  routingTabOpened,
  typesIncludeReorderMime,
  type RoutingDragLogSession,
} from "../../../lib/routingLog";
import { blockNonIntegerTimeKeys, parseWholeMinutes } from "../../../lib/timeInputUtils";
import { inHouseRoutingFieldErrorsFromOp, isInHouseRoutingOperationComplete, routingHasInHouseResource } from "../../../lib/routingOperationValidation";
import {
  createLocalRoutingDraftOp,
  isLocalRoutingDraftId,
  routingOpIncludedInSummary,
} from "../../../lib/routingLocalDraft";

const getSetupMinutes = (op: Record<string, unknown>) =>
  Number(op.setupTimeMinutes ?? op.setupTime ?? op.setup_time ?? 0);

const getRuntimeMinutes = (op: Record<string, unknown>) =>
  Number(op.runtimePerUnitMinutes ?? op.runTime ?? op.run_time ?? 0);

const findMachineForOp = (op: Record<string, unknown>, machines: ScheduleMachine[]) => {
  const type = String(op.machineType || op.machineName || "");
  if (!type) return undefined;
  return machines.find((m) => m.name === type || m.code === type);
};

const getHourlyRate = (op: Record<string, unknown>, machines: ScheduleMachine[]) => {
  const fromApi = op.hourlyCostPerHour ?? op.hourly_cost_per_hour ?? op.hourly_cost_used;
  if (fromApi != null && Number(fromApi) > 0) return Number(fromApi);
  const machine = findMachineForOp(op, machines);
  if (machine?.hourlyCost != null && Number(machine.hourlyCost) > 0) return Number(machine.hourlyCost);
  return Number(fromApi ?? 0);
};

const getCategoryId = (op: Record<string, unknown>) => {
  const raw = op.machineWorkCategoryId ?? op.machine_work_category_id;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
};

const getCategoryName = (op: Record<string, unknown>, categories: { id: number; name: string }[]) => {
  const fromOp = op.machineWorkCategoryName ?? op.machine_work_category_name;
  if (fromOp) return String(fromOp);
  const id = getCategoryId(op);
  if (!id) return null;
  return categories.find((c) => c.id === id)?.name ?? null;
};

const resolveResourceSelectValue = (op: Record<string, unknown>, machines: ScheduleMachine[]) => {
  const categoryId = getCategoryId(op);
  if (categoryId) return `c:${categoryId}`;
  const machineId = resolveMachineId(op, machines);
  if (machineId) return `m:${machineId}`;
  return "";
};

const routingResourceSelected = (op: Record<string, unknown>, machines: ScheduleMachine[]) =>
  routingHasInHouseResource({
    machineType: (op.machineType as string | null) ?? null,
    machineWorkCategoryId: getCategoryId(op),
  }) || Boolean(resolveMachineId(op, machines));

const resolveMachineId = (op: Record<string, unknown>, machines: ScheduleMachine[]) => {
  const direct = op.machineId ?? (op.machine as { id?: number } | undefined)?.id;
  if (direct) return String(direct);
  const machine = findMachineForOp(op, machines);
  return machine?.id ? String(machine.id) : "";
};

const ROUTING_OP_DRAG_MIME = "application/x-routing-op-reorder";

const buildReorderOperations = (orderedList: Record<string, unknown>[]) =>
  orderedList.map((op, index) => ({
    id: op.id,
    colorPaletteIndex: op.color_palette_index ?? op.colorPaletteIndex ?? null,
    operationName: op.operationName || op.name || `Operation ${index + 1}`,
    operationSequence: index + 1,
    workCenterId: op.workCenterId ?? null,
    machineType: op.machineType ?? null,
    machineWorkCategoryId:
      op.machineWorkCategoryId != null
        ? Number(op.machineWorkCategoryId)
        : op.machine_work_category_id != null
          ? Number(op.machine_work_category_id)
          : null,
    setupTimeMinutes: getSetupMinutes(op),
    runtimePerUnitMinutes: getRuntimeMinutes(op),
    notes: op.notes ?? null,
    isSubcontracted: Boolean(op.isSubcontracted),
    vendorId: op.vendorId ?? (op.vendor as { id?: number } | undefined)?.id ?? null,
    expectedLeadTimeDays: op.expectedLeadTimeDays ?? null,
    firstOffRequired: Boolean(op.firstOffRequired),
    firstOffDurationMinutes: Number(op.firstOffDurationMinutes ?? 0),
    firstOffCost: Number(op.firstOffCost ?? 0),
    imageUrl: op.imageUrl ?? null,
    hourlyCostPerHour: op.hourlyCostPerHour ?? op.hourly_cost_per_hour ?? null,
    assignedMachinistId: op.assignedMachinistId ?? null,
    assignedMachinistName: op.assignedMachinistName ?? null,
  }));

const MACHINE_STATUS_BADGE: Record<string, { dot: string; text: string; bg: string; pulse?: boolean }> = {
  running: { dot: "bg-emerald-500", text: "text-emerald-700", bg: "bg-emerald-50", pulse: true },
  paused: { dot: "bg-amber-500", text: "text-amber-700", bg: "bg-amber-50" },
  available: { dot: "bg-green-600", text: "text-green-700", bg: "bg-green-50" },
  off: { dot: "bg-gray-400", text: "text-gray-600", bg: "bg-gray-100" },
};

export interface OperationColorTheme {
  numberBg: string;
  borderLeft: string;
  badgeBg: string;
  accentHex: string;
}

/** Same order as entity PALETTE in entityColor.ts — keeps routing cards aligned with machine avatars. */
const OPERATION_COLOR_THEMES_BY_ENTITY_PALETTE: OperationColorTheme[] = [
  {
    numberBg: "bg-gradient-to-br from-rose-700 to-red-800 text-white shadow-rose-500/20",
    borderLeft: "border-l-4 border-l-[#A00000]",
    badgeBg: "bg-rose-50 text-rose-800 border-rose-200",
    accentHex: "#A00000",
  },
  {
    numberBg: "bg-gradient-to-br from-indigo-600 to-violet-700 text-white shadow-indigo-500/20",
    borderLeft: "border-l-4 border-l-indigo-500",
    badgeBg: "bg-gray-100 text-gray-600 border-indigo-200",
    accentHex: "#6366F1",
  },
  {
    numberBg: "bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-emerald-500/20",
    borderLeft: "border-l-4 border-l-emerald-500",
    badgeBg: "bg-emerald-50 text-emerald-700 border-emerald-200",
    accentHex: "#059669",
  },
  {
    numberBg: "bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-amber-500/20",
    borderLeft: "border-l-4 border-l-amber-500",
    badgeBg: "bg-amber-50 text-amber-800 border-amber-200",
    accentHex: "#D97706",
  },
  {
    numberBg: "bg-gradient-to-br from-cyan-600 to-teal-700 text-white shadow-cyan-500/20",
    borderLeft: "border-l-4 border-l-cyan-600",
    badgeBg: "bg-cyan-50 text-cyan-800 border-cyan-200",
    accentHex: "#0891B2",
  },
  {
    numberBg: "bg-gradient-to-br from-pink-600 to-rose-700 text-white shadow-pink-500/20",
    borderLeft: "border-l-4 border-l-pink-500",
    badgeBg: "bg-pink-50 text-pink-700 border-pink-200",
    accentHex: "#DB2777",
  },
  {
    numberBg: "bg-gradient-to-br from-purple-600 to-purple-800 text-white shadow-purple-500/20",
    borderLeft: "border-l-4 border-l-purple-500",
    badgeBg: "bg-gray-100 text-gray-600 border-purple-200",
    accentHex: "#7C3AED",
  },
  {
    numberBg: "bg-gradient-to-br from-teal-600 to-emerald-700 text-white shadow-teal-500/20",
    borderLeft: "border-l-4 border-l-teal-600",
    badgeBg: "bg-teal-50 text-teal-800 border-teal-200",
    accentHex: "#0D9488",
  },
];

const OPERATION_COLOR_THEMES: OperationColorTheme[] = [
  {
    numberBg: "bg-gradient-to-br from-rose-600 to-red-700 text-white shadow-rose-500/20",
    borderLeft: "border-l-4 border-l-rose-500",
    badgeBg: "bg-rose-50 text-rose-700 border-rose-200",
    accentHex: "#E11D48",
  },
  {
    numberBg: "bg-gradient-to-br from-indigo-600 to-violet-700 text-white shadow-indigo-500/20",
    borderLeft: "border-l-4 border-l-indigo-600",
    badgeBg: "bg-gray-100 text-gray-600 border-indigo-200",
    accentHex: "#4F46E5",
  },
  {
    numberBg: "bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-emerald-500/20",
    borderLeft: "border-l-4 border-l-emerald-500",
    badgeBg: "bg-emerald-50 text-emerald-700 border-emerald-200",
    accentHex: "#059669",
  },
  {
    numberBg: "bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-amber-500/20",
    borderLeft: "border-l-4 border-l-amber-500",
    badgeBg: "bg-amber-50 text-amber-800 border-amber-200",
    accentHex: "#D97706",
  },
  {
    numberBg: "bg-gradient-to-br from-blue-600 to-blue-800 text-white shadow-blue-500/20",
    borderLeft: "border-l-4 border-l-blue-500",
    badgeBg: "bg-gray-100 text-gray-600 border-blue-200",
    accentHex: "#2563EB",
  },
  {
    numberBg: "bg-gradient-to-br from-purple-600 to-purple-800 text-white shadow-purple-500/20",
    borderLeft: "border-l-4 border-l-purple-500",
    badgeBg: "bg-gray-100 text-gray-600 border-purple-200",
    accentHex: "#9333EA",
  },
  {
    numberBg: "bg-gradient-to-br from-cyan-600 to-teal-700 text-white shadow-cyan-500/20",
    borderLeft: "border-l-4 border-l-cyan-500",
    badgeBg: "bg-cyan-50 text-cyan-800 border-cyan-200",
    accentHex: "#0891B2",
  },
  {
    numberBg: "bg-gradient-to-br from-pink-600 to-rose-700 text-white shadow-pink-500/20",
    borderLeft: "border-l-4 border-l-pink-500",
    badgeBg: "bg-pink-50 text-pink-700 border-pink-200",
    accentHex: "#DB2777",
  },
];

/** Colour follows the operation (stable when reordering), not list position. */
export function getOperationColorThemeByOpId(opId: number, isSubcontracted?: boolean): OperationColorTheme {
  if (isSubcontracted) {
    return {
      numberBg: "bg-gradient-to-br from-indigo-600 to-violet-700 text-white shadow-indigo-500/25",
      borderLeft: "border-l-4 border-l-indigo-600",
      badgeBg: "bg-indigo-50 text-indigo-800 border-indigo-200",
      accentHex: "#4F46E5",
    };
  }
  const idx = Math.abs(opId) % OPERATION_COLOR_THEMES.length;
  return OPERATION_COLOR_THEMES[idx];
}

/** Card accent matches machine avatar (same palette as scheduling column headers). */
export function getOperationColorThemeForMachine(machineId: number): OperationColorTheme {
  const idx = getEntityPaletteIndex(machineId);
  return OPERATION_COLOR_THEMES_BY_ENTITY_PALETTE[idx % OPERATION_COLOR_THEMES_BY_ENTITY_PALETTE.length];
}

export function getOperationColorThemeFromOp(
  op: { id?: number; color_palette_index?: number | null; colorPaletteIndex?: number | null; isSubcontracted?: boolean },
  fallbackIndex?: number,
  linkedMachineId?: number | null
): OperationColorTheme {
  if (op.isSubcontracted) {
    return getOperationColorThemeByOpId(Number(op.id || 0), true);
  }
  if (linkedMachineId != null) {
    return getOperationColorThemeForMachine(linkedMachineId);
  }
  const raw = op.color_palette_index ?? op.colorPaletteIndex;
  if (raw != null && Number(raw) >= 0) {
    return OPERATION_COLOR_THEMES[Number(raw) % OPERATION_COLOR_THEMES.length];
  }
  if (op.id != null) return getOperationColorThemeByOpId(Number(op.id), false);
  return OPERATION_COLOR_THEMES[(fallbackIndex ?? 0) % OPERATION_COLOR_THEMES.length];
}

/** @deprecated Use getOperationColorThemeByOpId — index-based themes swap on reorder. */
export function getOperationColorTheme(idx: number, isSubcontracted?: boolean): OperationColorTheme {
  return getOperationColorThemeByOpId(idx + 1, isSubcontracted);
}

interface Props {
  item: CatalogItem;
  onUnsavedLocalDraftsChange?: (hasUnsaved: boolean) => void;
  onItemUpdated?: () => void;
  onGoToDetails?: () => void;
}

type SortableOpProps = Pick<
  React.HTMLAttributes<HTMLDivElement>,
  "className" | "onDragOver" | "onDragLeave" | "onDrop"
> & {
  value: any;
  onDragEnd: () => void;
  children: (controls: DragControls) => React.ReactNode;
};

/** Card sirf grip handle se uthta hai, taake inputs aur buttons normal chalein. */
function SortableOp({ children, value, ...props }: SortableOpProps) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      as="div"
      value={value}
      layout="position"
      dragListener={false}
      dragControls={controls}
      whileDrag={{ scale: 1.01 }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ type: "spring", stiffness: 600, damping: 45, mass: 0.6, opacity: { duration: 0.25 } }}
      style={{ willChange: "transform" }}
      {...props}
    >
      {children(controls)}
    </Reorder.Item>
  );
}

export const ItemDetailRoutingTab: React.FC<Props> = ({
  item,
  onUnsavedLocalDraftsChange,
  onItemUpdated,
  onGoToDetails,
}) => {
  const { user } = useCurrentUser();
  const [enablingMakeType, setEnablingMakeType] = useState(false);
  const [ops, setOps] = useState<any[]>([]);
  const [machines, setMachines] = useState<any[]>([]);
  const [workCategories, setWorkCategories] = useState<
    { id: number; name: string; machineCount?: number; displayName?: string }[]
  >([]);
  const [assignments, setAssignments] = useState<ScheduleAssignment[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [routingNotes, setRoutingNotes] = useState(item.routing_notes || "");
  const [savingRoutingNotes, setSavingRoutingNotes] = useState(false);
  const [loading, setLoading] = useState(true);
  const [dropActive, setDropActive] = useState(false);
  useEffect(() => {
    const reset = () => {
      setDropActive(false);
      setResourceDropOpId(null);
    };
    window.addEventListener("dragend", reset);
    window.addEventListener("drop", reset);
    return () => {
      window.removeEventListener("dragend", reset);
      window.removeEventListener("drop", reset);
    };
  }, []);
  const [machineSavingId, setMachineSavingId] = useState<number | null>(null);
  const [dragOpId, setDragOpId] = useState<number | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [previewOps, setPreviewOps] = useState<any[] | null>(null);
  const previewRef = useRef<any[] | null>(null);
  const [dropOpId, setDropOpId] = useState<number | null>(null);
  const [resourceDropOpId, setResourceDropOpId] = useState<number | null>(null);
  const [timeDrafts, setTimeDrafts] = useState<Record<number, { setup: number; run: number }>>({});
  const [savingTimeKey, setSavingTimeKey] = useState<string | null>(null);
  const [expandedOpId, setExpandedOpId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedOpIdForImage, setSelectedOpIdForImage] = useState<number | null>(null);
  const [localDraftOps, setLocalDraftOps] = useState<Record<string, unknown>[]>([]);
  const localDraftIdRef = useRef(0);
  const dragLogSessionRef = useRef<RoutingDragLogSession>(newRoutingDragLogSession());
  const routingInitialExpandDoneRef = useRef(false);
  const suppressExpandClickRef = useRef(false);

  const allocateLocalDraftId = () => {
    localDraftIdRef.current -= 1;
    return localDraftIdRef.current;
  };

  const expandOp = (opId: number) => {
    if (suppressExpandClickRef.current) return;
    setExpandedOpId((prev) => (prev === opId ? null : opId));
  };

  const uploadOpImage = async (opId: number, file: File) => {

          const formData = new FormData();
          formData.append("image", file);

          const toastId = toast.loading("Uploading image...");
          try {
            const res = await api.post(`/api/routing/${opId}/image`, formData, {
              headers: {
                "Content-Type": "multipart/form-data",
              },
            });
            if (res.data?.ok) {
              toast.success("Image uploaded successfully", { id: toastId });
              fetchRouting();
            } else {
              toast.error(res.data?.message || "Failed to upload image", { id: toastId });
            }
          } catch (err: any) {
            console.error(err);
            toast.error(err.response?.data?.message || "Failed to upload image", { id: toastId });
          }
  };

  const handleImageClick = (opId: number) => {
    setSelectedOpIdForImage(opId);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const fetchRouting = async () => {
    setLoading(true);
    routingFetchStart("routing");
    const t0 = performance.now();
    try {
      const res = await api.get(`/api/routing/item/${item.id}`);
      const routing = res.data?.routing ?? res.data?.operations ?? [];
      const categories = res.data?.workCategories ?? [];
      setOps(Array.isArray(routing) ? routing : []);
      setWorkCategories(Array.isArray(categories) ? categories : []);
      routingFetchSuccess(
        "routing",
        res.status,
        Math.round(performance.now() - t0),
        Array.isArray(routing) ? routing.length : 0
      );
    } catch (err) {
      routingFetchFailure("routing", err);
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchMachines = async (relayToServer = true) => {
    routingFetchStart("machines");
    const t0 = performance.now();
    try {
      const res = await api.get("/api/machines/all");
      const data = res.data?.machines ?? [];
      setMachines(data || []);
      routingFetchSuccess(
        "machines",
        res.status,
        Math.round(performance.now() - t0),
        Array.isArray(data) ? data.length : 0,
        relayToServer
      );
    } catch (err) {
      routingFetchFailure("machines", err);
      console.error("Failed to fetch machines", err);
    }
  };

  const fetchAssignments = async (relayToServer = true) => {
    routingFetchStart("assignments");
    const t0 = performance.now();
    try {
      const params = new URLSearchParams();
      params.set("_t", String(Date.now()));
      const res = await api.get(`/api/scheduling/assignments/all?${params.toString()}`, {
        headers: { "Cache-Control": "no-cache" },
      });
      const data = res.data?.assignments ?? [];
      setAssignments(Array.isArray(data) ? data : []);
      routingFetchSuccess(
        "assignments",
        res.status,
        Math.round(performance.now() - t0),
        Array.isArray(data) ? data.length : 0,
        relayToServer
      );
    } catch (err) {
      routingFetchFailure("assignments", err);
      console.error("Failed to fetch scheduling assignments", err);
    }
  };

  const fetchVendors = async (relayToServer = true) => {
    routingFetchStart("vendors");
    const t0 = performance.now();
    try {
      const res = await api.get("/api/vendors");
      const raw = res.data;
      const list = Array.isArray(raw) ? raw : raw?.vendors || [];
      setVendors(list);
      routingFetchSuccess(
        "vendors",
        res.status,
        Math.round(performance.now() - t0),
        Array.isArray(list) ? list.length : 0,
        relayToServer
      );
    } catch (err) {
      routingFetchFailure("vendors", err);
      console.error("Failed to fetch vendors", err);
    }
  };

  useEffect(() => {
    if (!isMakeItem(item)) return;
    fetchRouting();
    fetchMachines(true);
    fetchVendors(true);
    fetchAssignments(true);

    const interval = setInterval(() => void fetchAssignments(false), 30000);
    return () => clearInterval(interval);
  }, [item]);

  useEffect(() => {
    if (!isMakeItem(item)) return;
    routingTabOpened({
      itemId: item.id,
      userId: user?.id,
      role: user?.role,
    });
  }, [item.id, user?.id, user?.role]);

  useEffect(() => {
    if (!isMakeItem(item)) return;
    return attachRoutingTabGlobalErrors(() => {});
  }, [item.id]);

  useEffect(() => {
    if (!isMakeItem(item) || ops.length === 0) return;
    const seen = new Set<number | string>();
    let duplicateIdCount = 0;
    let nullIdCount = 0;
    let emptyMachineCount = 0;
    let zeroSetupCount = 0;
    let zeroRuntimeCount = 0;
    for (const op of ops) {
      if (op?.id == null) {
        nullIdCount += 1;
      } else {
        const id = op.id as number | string;
        if (seen.has(id)) duplicateIdCount += 1;
        else seen.add(id);
      }
      if (!routingResourceSelected(op, machines)) emptyMachineCount += 1;
      if (getSetupMinutes(op) <= 0) zeroSetupCount += 1;
      if (getRuntimeMinutes(op) <= 0) zeroRuntimeCount += 1;
    }
    routingListSummary({
      rowCount: ops.length,
      duplicateIdCount,
      nullIdCount,
      emptyMachineCount,
      zeroSetupCount,
      zeroRuntimeCount,
    });
  }, [ops, machines, item.id]);

  useEffect(() => {
    const drafts: Record<number, { setup: number; run: number }> = {};
    for (const op of [...ops, ...localDraftOps]) {
      if (op?.id == null) continue;
      drafts[op.id as number] = {
        setup: getSetupMinutes(op),
        run: getRuntimeMinutes(op),
      };
    }
    setTimeDrafts(drafts);
  }, [ops, localDraftOps]);

  useEffect(() => {
    onUnsavedLocalDraftsChange?.(localDraftOps.length > 0);
  }, [localDraftOps.length, onUnsavedLocalDraftsChange]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (localDraftOps.length === 0) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [localDraftOps.length]);

  const handleSaveRoutingNotes = async () => {
    setSavingRoutingNotes(true);
    try {
      await itemService.update(item.id, { routing_notes: routingNotes } as any);
      toast.success("Routing internal notes saved");
    } catch (err) {
      console.error(err);
      toast.error("Failed to save routing notes");
    } finally {
      setSavingRoutingNotes(false);
    }
  };

  const orderedOps = useMemo(() => {
    const list = [...(Array.isArray(ops) ? ops : []), ...localDraftOps];
    list.sort(
      (a, b) =>
        (Number(a.sequence ?? a.operationSequence ?? a.stepNumber ?? 0) || 0) -
        (Number(b.sequence ?? b.operationSequence ?? b.stepNumber ?? 0) || 0)
    );
    return list;
  }, [ops, localDraftOps]);

  const maxOperationSequence = useMemo(
    () =>
      orderedOps.reduce(
        (max, o) => Math.max(max, Number(o.sequence ?? o.operationSequence ?? o.stepNumber ?? 0) || 0),
        0
      ),
    [orderedOps]
  );

  const tryPersistLocalDraft = async (draftId: number) => {
    if (!isLocalRoutingDraftId(draftId)) return;
    const op = localDraftOps.find((o) => o.id === draftId);
    if (!op) return;

    const times = timeDrafts[draftId] ?? {
      setup: getSetupMinutes(op),
      run: getRuntimeMinutes(op),
    };
    const resourceSelected = routingResourceSelected(op, machines);
    if (
      !isInHouseRoutingOperationComplete(
        resourceSelected,
        times.setup,
        times.run,
        Boolean(op.isSubcontracted)
      )
    ) {
      return;
    }

    try {
      const created = await routingService.create({
        itemId: item.id,
        operationName: String(op.operationName || op.name || `Operation ${op.operationSequence}`),
        machineType: getCategoryId(op) ? null : ((op.machineType as string | null) ?? null),
        machineWorkCategoryId: getCategoryId(op),
        setupTime: times.setup,
        runTime: times.run,
        sequence: Number(op.operationSequence ?? op.sequence ?? 1),
        isSubcontracted: Boolean(op.isSubcontracted),
        vendorId: op.vendorId != null ? Number(op.vendorId) : undefined,
      });
      setLocalDraftOps((prev) => prev.filter((o) => o.id !== draftId));
      setTimeDrafts((prev) => {
        const next = { ...prev };
        delete next[draftId];
        return next;
      });
      await fetchRouting();
      const newId = created?.id != null ? Number(created.id) : null;
      if (newId != null) setExpandedOpId(newId);
      toast.success("Operation saved.");
    } catch (err: any) {
      console.error(err);
      toast.error(err?.response?.data?.message || "Failed to save operation.");
    }
  };

  const applyResequencedList = async (
    resequenced: Record<string, unknown>[],
    movedId?: number,
    source?: "arrow" | "drop"
  ) => {
    const drafts = resequenced.filter((o) => isLocalRoutingDraftId(o.id as number));
    const persisted = resequenced.filter((o) => !isLocalRoutingDraftId(o.id as number));
    setLocalDraftOps(drafts);
    if (persisted.length > 0) {
      await persistReorder(
        persisted,
        movedId && !isLocalRoutingDraftId(movedId) ? movedId : undefined,
        source
      );
    }
  };

  useEffect(() => {
    if (orderedOps.length === 0) {
      setExpandedOpId(null);
      routingInitialExpandDoneRef.current = false;
      return;
    }
    setExpandedOpId((prev) => {
      if (prev != null && orderedOps.some((o) => o.id === prev)) return prev;
      if (prev === null && routingInitialExpandDoneRef.current) return null;
      routingInitialExpandDoneRef.current = true;
      return orderedOps[0]?.id ?? null;
    });
  }, [orderedOps]);

  const handleEnableMakeForRouting = async () => {
    setEnablingMakeType(true);
    try {
      await itemService.update(item.id, { item_type: "Make Sell" });
      toast.success("Item type updated to Make Sell. You can now add BOM and routing.");
      onItemUpdated?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update item type.");
    } finally {
      setEnablingMakeType(false);
    }
  };

  if (!isMakeItem(item)) {
    const currentTypeLabel = (item.item_type || "").trim() || "Buy";
    return (
      <div className="flex flex-col items-center justify-center p-10 text-center border-2 border-dashed border-gray-200 rounded-xl bg-gray-50 max-w-2xl mx-auto my-4">
        <h3 className="text-lg font-semibold text-gray-900 mb-1.5">
          BOM &amp; Routing not enabled for this item
        </h3>
        <p className="text-sm text-gray-600 mb-1">
          This item is currently set to <span className="font-semibold text-gray-900">&ldquo;{currentTypeLabel}&rdquo;</span>.
        </p>
        <p className="text-sm text-gray-500 mb-5">
          Switching this item to <span className="font-semibold text-gray-700">Make Sell</span> unlocks BOM and Routing configuration so you can define production steps for jobs.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={enablingMakeType}
            onClick={() => void handleEnableMakeForRouting()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#A00000] text-white text-sm font-semibold hover:bg-[#8A0000] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {enablingMakeType && <Loader2 className="w-4 h-4 animate-spin" />}
            Enable BOM &amp; Routing (Set as Make Sell)
          </button>
          {onGoToDetails && (
            <button
              type="button"
              disabled={enablingMakeType}
              onClick={onGoToDetails}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
            >
              Open Details tab
            </button>
          )}
        </div>
      </div>
    );
  }

  const handleInlineResourceChange = async (
    opId: number,
    value: string,
    refreshHourlyCost = false
  ) => {
    if (!value) return;
    const op = orderedOps.find((o) => o.id === opId);
    const current = op ? resolveResourceSelectValue(op, machines) : "";
    if (value === current && !refreshHourlyCost) return;

    if (value.startsWith("c:")) {
      const categoryId = Number(value.slice(2));
      if (!Number.isFinite(categoryId) || categoryId <= 0) return;
      const categoryName =
        workCategories.find((c) => c.id === categoryId)?.name ||
        getCategoryName(op || {}, workCategories) ||
        "Operation";

      if (isLocalRoutingDraftId(opId)) {
        setLocalDraftOps((prev) =>
          prev.map((d) =>
            d.id === opId
              ? {
                  ...d,
                  machineWorkCategoryId: categoryId,
                  machineType: null,
                  operationName: categoryName,
                }
              : d
          )
        );
        void tryPersistLocalDraft(opId);
        return;
      }

      setMachineSavingId(opId);
      try {
        await routingService.update(opId, {
          machineWorkCategoryId: categoryId,
          machineType: null,
          operationName: categoryName,
          refreshHourlyCost,
        });
        await fetchRouting();
        toast.success("Work category updated.");
      } catch (err: any) {
        console.error(err);
        toast.error(err?.response?.data?.message || "Failed to update work category.");
      } finally {
        setMachineSavingId(null);
      }
      return;
    }

    if (value.startsWith("m:")) {
      const machineId = value.slice(2);
      void handleInlineMachineChange(opId, machineId, refreshHourlyCost);
    }
  };

  const handleInlineMachineChange = async (opId: number, machineId: string, refreshHourlyCost = false) => {
    if (!machineId) return;
    const machine = machines.find((m) => String(m.id) === machineId);
    if (!machine) return;
    const op = orderedOps.find((o) => o.id === opId);
    const currentId = op ? resolveMachineId(op, machines) : "";
    if (machineId === currentId && !refreshHourlyCost) return;

    if (isLocalRoutingDraftId(opId)) {
      setLocalDraftOps((prev) =>
        prev.map((d) =>
          d.id === opId
            ? { ...d, machineType: machine.name, machineWorkCategoryId: null, operationName: machine.name }
            : d
        )
      );
      void tryPersistLocalDraft(opId);
      return;
    }

    setMachineSavingId(opId);
    try {
      await routingService.update(opId, {
        machineType: machine.name,
        machineWorkCategoryId: null,
        operationName: machine.name,
        refreshHourlyCost,
      });
      await fetchRouting();
      toast.success("Machine updated.");
    } catch (err: any) {
      console.error(err);
      toast.error(err?.response?.data?.message || "Failed to update machine.");
    } finally {
      setMachineSavingId(null);
    }
  };

  const handleInlineVendorChange = async (opId: number, vendorId: string) => {
    setMachineSavingId(opId);
    try {
      await routingService.update(opId, {
        isSubcontracted: true,
        vendorId: vendorId ? Number(vendorId) : null,
      });
      await fetchRouting();
      toast.success("Vendor updated.");
    } catch (err: any) {
      console.error(err);
      toast.error(err?.response?.data?.message || "Failed to update vendor.");
    } finally {
      setMachineSavingId(null);
    }
  };

  const handleDeleteOp = async (id: number) => {
    setPendingDeleteId(null);
    if (isLocalRoutingDraftId(id)) {
      setLocalDraftOps((prev) => prev.filter((o) => o.id !== id));
      toast.success("Removed unsaved step.");
      return;
    }
    try {
      await routingService.delete(id);
      fetchRouting();
      toast.success("Operation deleted.");
    } catch (err: any) {
      console.error(err);
      const apiMsg = err?.response?.data?.message as string | undefined;
      if (
        err?.response?.status === 400 ||
        (apiMsg && /job|assign|cannot delete/i.test(apiMsg))
      ) {
        toast.error("Job is already running, you can't delete this operation.");
      } else {
        toast.error(apiMsg || "Failed to delete operation.");
      }
    }
  };

  const handleAddFromResource = async (payload: RoutingDragPayload, targetIndex?: number) => {
    try {
      const nextSeq = maxOperationSequence + 1;
      if (payload.kind === "subcontractor") {
        const opName = String(payload.name || "Subcontract").startsWith("Subcontract")
          ? payload.name
          : `Subcontract - ${payload.name}`;
        const newOp = await routingService.create({
          itemId: item.id,
          operationName: opName,
          machineType: payload.machineType || null,
          setupTime: 0,
          runTime: 0,
          sequence: nextSeq,
          vendorId: payload.vendorId,
          isSubcontracted: true,
        });
        toast.success("Added subcontractor to routing");
        if (targetIndex != null && targetIndex >= 0 && newOp?.id) {
          const nextList = [...orderedOps, newOp];
          const fromIdx = nextList.length - 1;
          const [inserted] = nextList.splice(fromIdx, 1);
          nextList.splice(targetIndex, 0, inserted);
          await applyResequencedList(
            nextList.map((op, index) => ({
              ...op,
              operationSequence: index + 1,
              sequence: index + 1,
            })),
            Number(newOp.id)
          );
        } else {
          await fetchRouting();
        }
        return;
      }

      if (payload.kind === "category") {
        const newOp = await routingService.create({
          itemId: item.id,
          operationName: payload.name,
          machineWorkCategoryId: payload.id,
          setupTime: 0,
          runTime: 0,
          sequence: nextSeq,
        });
        toast.success("Added work category to routing");
        if (targetIndex != null && targetIndex >= 0 && newOp?.id) {
          const nextList = [...orderedOps, newOp];
          const fromIdx = nextList.length - 1;
          const [inserted] = nextList.splice(fromIdx, 1);
          nextList.splice(targetIndex, 0, inserted);
          await applyResequencedList(
            nextList.map((op, index) => ({
              ...op,
              operationSequence: index + 1,
              sequence: index + 1,
            })),
            Number(newOp.id)
          );
        } else {
          await fetchRouting();
        }
        return;
      }

      const setup = Number(payload.setupTimeMinutes ?? 0);
      const runtime = Number(payload.runtimePerUnitMinutes ?? 0);
      const draftId = allocateLocalDraftId();
      const draft = createLocalRoutingDraftOp({
        id: draftId,
        operationSequence: nextSeq,
        operationName: payload.name || "New Operation",
        machineType: payload.name,
        setupTimeMinutes: setup,
        runtimePerUnitMinutes: runtime,
      });

      const merged = [...orderedOps];
      if (targetIndex != null && targetIndex >= 0 && targetIndex <= merged.length) {
        merged.splice(targetIndex, 0, draft);
      } else {
        merged.push(draft);
      }
      const resequenced = merged.map((op, index) => ({
        ...op,
        operationSequence: index + 1,
        sequence: index + 1,
      }));
      await applyResequencedList(resequenced);
      setExpandedOpId(draftId);
      toast.success("Added operation, complete setup and runtime to save.");
      void tryPersistLocalDraft(draftId);
    } catch (err: any) {
      console.error(err);
      const apiMsg = err?.response?.data?.message;
      toast.error(apiMsg || "Failed to add to routing.");
    }
  };

  const handleAddEmptyOp = () => {
    const nextSeq = maxOperationSequence + 1;
    const draftId = allocateLocalDraftId();
    const draft = createLocalRoutingDraftOp({
      id: draftId,
      operationSequence: nextSeq,
    });
    setLocalDraftOps((prev) => [...prev, draft]);
    setExpandedOpId(draftId);
  };

  const persistReorder = async (
    reorderedList: Record<string, unknown>[],
    movedRoutingId?: number,
    source: "arrow" | "drop" = "arrow"
  ) => {
    routingReorderStart(source, reorderedList.length);
    const t0 = performance.now();
    try {
      await routingService.reorder(item.id, buildReorderOperations(reorderedList), movedRoutingId);
      await fetchRouting();
      routingReorderSuccess(source, Math.round(performance.now() - t0));
      toast.success("Operation order updated.");
    } catch (err: any) {
      routingReorderFailure(source, err);
      console.error(err);
      const apiMsg = err?.response?.data?.message;
      toast.error(apiMsg || "Failed to reorder operations.");
    }
  };

  const handleMove = async (id: number, dir: -1 | 1) => {
    const list = [...orderedOps];
    const idx = list.findIndex((x) => x.id === id);
    if (idx < 0) return;
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= list.length) return;
    const next = [...list];
    [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
    const resequenced = next.map((op, index) => ({
      ...op,
      operationSequence: index + 1,
      sequence: index + 1,
    }));
    await applyResequencedList(resequenced, id, "arrow");
  };

  const handleOpDrop = async (targetOpId: number) => {
    if (dragOpId == null || dragOpId === targetOpId) return;
    const list = [...orderedOps];
    const from = list.findIndex((o) => o.id === dragOpId);
    const to = list.findIndex((o) => o.id === targetOpId);
    if (from < 0 || to < 0) return;
    const next = [...list];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setDragOpId(null);
    setDropOpId(null);
    const resequenced = next.map((op, index) => ({
      ...op,
      operationSequence: index + 1,
      sequence: index + 1,
    }));
    await applyResequencedList(resequenced, dragOpId ?? undefined, "drop");
  };

  const handleSortEnd = async (movedId: number) => {
    setDragOpId(null);
    const next = previewRef.current;
    previewRef.current = null;
    if (!next || next.every((op, i) => op.id === orderedOps[i]?.id)) {
      setPreviewOps(null);
      return;
    }
    const resequenced = next.map((op, index) => ({
      ...op,
      operationSequence: index + 1,
      sequence: index + 1,
    }));
    try {
      await applyResequencedList(resequenced, movedId, "drop");
    } finally {
      setPreviewOps(null);
    }
  };

  const handleInlineTimeBlur = async (opId: number, field: "setup" | "run") => {
    const op = orderedOps.find((o) => o.id === opId);
    const draft = timeDrafts[opId];
    if (!op || !draft) return;

    const value = field === "setup" ? draft.setup : draft.run;
    const current = field === "setup" ? getSetupMinutes(op) : getRuntimeMinutes(op);
    if (value === current) return;

    if (!op.isSubcontracted) {
      if (field === "setup" && value <= 0) {
        toast.error("Setup time must be greater than zero.");
        setTimeDrafts((prev) => ({
          ...prev,
          [opId]: {
            setup: getSetupMinutes(op),
            run: prev[opId]?.run ?? getRuntimeMinutes(op),
          },
        }));
        return;
      }
      if (field === "run" && value <= 0) {
        toast.error("Runtime must be greater than zero.");
        setTimeDrafts((prev) => ({
          ...prev,
          [opId]: {
            setup: prev[opId]?.setup ?? getSetupMinutes(op),
            run: getRuntimeMinutes(op),
          },
        }));
        return;
      }
    }

    if (isLocalRoutingDraftId(opId)) {
      setLocalDraftOps((prev) =>
        prev.map((d) =>
          d.id === opId
            ? {
                ...d,
                setupTimeMinutes: field === "setup" ? value : getSetupMinutes(d),
                runtimePerUnitMinutes: field === "run" ? value : getRuntimeMinutes(d),
              }
            : d
        )
      );
      void tryPersistLocalDraft(opId);
      return;
    }

    const saveKey = `${opId}-${field}`;
    setSavingTimeKey(saveKey);
    try {
      await routingService.update(opId, field === "setup" ? { setupTime: value } : { runTime: value });
      await fetchRouting();
      toast.success(field === "setup" ? "Setup time saved." : "Runtime saved.");
    } catch (err: any) {
      console.error(err);
      const apiMsg = err?.response?.data?.message;
      toast.error(apiMsg || "Failed to save time.");
      setTimeDrafts((prev) => ({
        ...prev,
        [opId]: {
          setup: getSetupMinutes(op),
          run: getRuntimeMinutes(op),
        },
      }));
    } finally {
      setSavingTimeKey(null);
    }
  };
  const [leadTimeDrafts, setLeadTimeDrafts] = useState<Record<number, number>>({});

  const handleInlineLeadTimeBlur = async (opId: number) => {
    const op = orderedOps.find((o) => o.id === opId);
    const draft = leadTimeDrafts[opId];
    if (!op || draft === undefined) return;

    const current = Number(op.expectedLeadTimeDays || op.expected_lead_time_days || 0);
    if (draft === current) return;

    const saveKey = `${opId}-leadtime`;
    setSavingTimeKey(saveKey);
    try {
      await routingService.update(opId, { expectedLeadTimeDays: draft });
      await fetchRouting();
      toast.success("Subcon lead time saved.");
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to save lead time.");
    } finally {
      setSavingTimeKey(null);
    }
  };

  const handleToggleFirstOffInline = async (opId: number, currentStatus: boolean) => {
    if (isLocalRoutingDraftId(opId)) {
      toast.error("Save this operation before changing First-Off.");
      return;
    }
    const newStatus = !currentStatus;
    const toastId = toast.loading("Updating First-Off setting...");
    try {
      await routingService.update(opId, { firstOffRequired: newStatus });
      await fetchRouting();
      toast.success(newStatus ? "First-Off inspection required" : "First-Off not required", { id: toastId });
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to update First-Off requirement", { id: toastId });
    }
  };

  const [notesDrafts, setNotesDrafts] = useState<Record<number, string>>({});

  const handleInlineNotesBlur = async (opId: number) => {
    const op = orderedOps.find((o) => o.id === opId);
    const draft = notesDrafts[opId];
    if (!op || draft === undefined) return;

    const current = op.notes || "";
    if (draft === current) return;

    if (isLocalRoutingDraftId(opId)) {
      setLocalDraftOps((prev) =>
        prev.map((d) => (d.id === opId ? { ...d, notes: draft } : d))
      );
      return;
    }

    try {
      await routingService.update(opId, { notes: draft });
      await fetchRouting();
      toast.success("Operation notes saved.");
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to save operation notes.");
    }
  };

  if (loading && ops.length === 0 && localDraftOps.length === 0) {
    return <ItemTabSkeleton tab="routing" />;
  }

  const summaryOps = orderedOps.filter((op) => {
    const draft = timeDrafts[op.id as number];
    const setupMins = draft?.setup ?? getSetupMinutes(op);
    const runMins = draft?.run ?? getRuntimeMinutes(op);
    const resourceSelected = routingResourceSelected(op, machines);
    return routingOpIncludedInSummary(op, setupMins, runMins, resourceSelected);
  });

  const totalOps = summaryOps.length;
  const totalSetupTime = summaryOps.reduce((sum, op) => {
    const draft = timeDrafts[op.id as number];
    const mins = draft?.setup ?? getSetupMinutes(op);
    return sum + mins;
  }, 0);

  const totalRunTime = summaryOps.reduce((sum, op) => {
    const draft = timeDrafts[op.id as number];
    const mins = draft?.run ?? getRuntimeMinutes(op);
    return sum + mins;
  }, 0);

  const totalTime = totalSetupTime + totalRunTime;

  const totalCost = summaryOps.reduce((sum, op) => {
    const draft = timeDrafts[op.id as number];
    const setupMins = draft?.setup ?? getSetupMinutes(op);
    const runMins = draft?.run ?? getRuntimeMinutes(op);
    const hrRate = getHourlyRate(op, machines);
    const timeHours = (setupMins + runMins) / 60;
    return sum + hrRate * timeHours;
  }, 0);

  const formatMin = (m: number) => {
    if (m === 0) return "0 m";
    const h = Math.floor(m / 60);
    const min = m % 60;
    if (h > 0 && min > 0) return `${h}h ${min}m`;
    if (h > 0) return `${h}h`;
    return `${min}m`;
  };

  return (
    <div className="bg-transparent flex flex-col gap-6">
      {/* Top Metrics Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {(
          [
            { title: "Total Operation", value: totalOps, Icon: Layers, variant: "gray", art: "text-slate-500/30" },
            { title: "Total Setup Time", value: formatMin(totalSetupTime), Icon: Clock, variant: "default", art: "text-emerald-600/25" },
            { title: "Total Runtime", value: formatMin(totalRunTime), Icon: Zap, variant: "default", art: "text-amber-500/30" },
            { title: "Total Time", value: formatMin(totalTime), Icon: Timer, variant: "blue", art: "text-white/25" },
            { title: "Total Cost", value: formatItemCurrency(totalCost), Icon: null, variant: "red", art: "text-white/25" },
          ] as const
        ).map(({ title, value, Icon, variant, art }) => (
          <ServiceCard
            key={title}
            title={title}
            variant={variant}
            className="min-h-[140px]"
            art={
              Icon ? (
                <Icon className={`h-28 w-28 ${art}`} strokeWidth={1.25} />
              ) : (
                <span className={`block text-[112px] font-bold leading-none ${art}`}>&pound;</span>
              )
            }
          >
            <AnimatePresence mode="wait">
              <motion.p
                key={String(value)}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="mt-4 text-3xl font-bold tracking-tight tabular-nums"
              >
                {value}
              </motion.p>
            </AnimatePresence>
          </ServiceCard>
        ))}
      </div>

      {/* Header section */}
      <div className="flex flex-col gap-3 rounded-[10px] border border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-[16px] leading-6 font-semibold text-[#0F172A]">Operation Sequence</h3>
            <span className="group relative inline-flex">
              <button
                type="button"
                aria-label="About Operation Sequence"
                className="flex size-5 items-center justify-center rounded-full border border-[#A00000]/40 bg-white font-serif text-xs font-bold italic text-[#A00000] hover:bg-[#A00000] hover:text-white focus-visible:ring-2 focus-visible:ring-[#A00000]/30"
              >
                i
              </button>
              <span
                role="tooltip"
                className="pointer-events-none invisible absolute left-1/2 top-full z-30 mt-2 w-60 -translate-x-1/2 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-normal leading-5 text-white opacity-0 shadow-lg transition-opacity duration-200 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
              >
                Drag machines, processes, or subcontractors from the left into the sequence.
              </span>
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={handleAddEmptyOp}
          className="px-5 py-2.5 text-sm font-bold rounded-full text-white bg-[#BF0B1B] hover:bg-[#8A0000] shadow-sm transition-colors inline-flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Add blank step
        </button>
      </div>

      <div className="flex flex-col lg:flex-row items-start gap-4">
        <div className="w-full lg:w-80 flex flex-col gap-4 shrink-0">
          <RoutingResourceSidebar
            machines={machines}
            vendors={vendors}
            onPick={handleAddFromResource}
          />

          <RoutingTemplatePanel
            itemId={item.id}
            operationCount={orderedOps.length}
            hasExistingRouting={orderedOps.length > 0}
            routingNotes={routingNotes}
            onApplied={() => {
              void fetchRouting();
            }}
            onRoutingNotesApplied={(notes) => setRoutingNotes(notes)}
          />

          {/* Internal Notes Sidebar Card */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm flex flex-col gap-3">
            <div className="-mx-4 -mt-4 flex items-center justify-between rounded-t-xl border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)] px-4 py-2.5">
              <h4 className="text-sm font-semibold text-[#0F172A]">Internal Routing Notes</h4>
              <button
                type="button"
                onClick={handleSaveRoutingNotes}
                disabled={savingRoutingNotes}
                className="px-3 py-1 text-xs font-semibold rounded-full text-white bg-[#BF0B1B] hover:bg-[#8A0000] transition-colors disabled:opacity-50 inline-flex items-center gap-1"
              >
                {savingRoutingNotes ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                Save
              </button>
            </div>
            <p className="text-xs text-gray-400">
              General notes & instructions for the overall routing sequence of this item.
            </p>
            <textarea
              value={routingNotes}
              onChange={(e) => setRoutingNotes(e.target.value)}
              placeholder="Enter overall routing notes..."
              rows={4}
              className="w-full p-2.5 text-xs border border-gray-200 rounded-xl focus:border-[#BF0B1B] focus:ring-1 focus:ring-[#BF0B1B] outline-none transition-colors"
            />
          </div>
        </div>

        {/* Main Content (Steps) */}
        <div
          className={`flex-1 w-full flex flex-col gap-3 min-w-0 rounded-2xl outline-2 outline-dashed outline-offset-4 transition-colors ${
            dropActive ? "outline-[#A00000] bg-[#A00000]/5" : "outline-transparent"
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            setDropActive(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setDropActive(false);
              setResourceDropOpId(null);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDropActive(false);
            setDropOpId(null);
            setResourceDropOpId(null);
            const payload = readRoutingDragData(e);
            if (payload) void handleAddFromResource(payload);
          }}
        >
          {orderedOps.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-gray-500 shadow-sm">
              <p className="font-semibold text-gray-700">No routing operations yet</p>
              <p className="text-sm mt-1">Drag a template from the left sidebar to build the sequence.</p>
            </div>
          ) : (
            <Reorder.Group
              as="div"
              axis="y"
              values={previewOps ?? orderedOps}
              onReorder={(next: any[]) => {
                previewRef.current = next;
                setPreviewOps(next);
              }}
              className="flex flex-col gap-3"
            >
            <AnimatePresence initial={false}>
            {(previewOps ?? orderedOps).map((op: any, idx: number) => {
              const isExpanded = expandedOpId === op.id;
              const setupMin = getSetupMinutes(op);
              const runtimeMin = getRuntimeMinutes(op);
              const hrRate = getHourlyRate(op, machines);
              const linkedMachine = findMachineForOp(op, machines);
              const machineAvailability = linkedMachine
                ? getMachineAvailability(linkedMachine, assignments)
                : null;
              const statusBadge = machineAvailability
                ? MACHINE_STATUS_BADGE[machineAvailability.status] || MACHINE_STATUS_BADGE.available
                : null;
              
              const categoryName = getCategoryName(op, workCategories);
              const draftTimes = timeDrafts[op.id] ?? { setup: setupMin, run: runtimeMin };
              const resourceSelected = routingResourceSelected(op, machines);
              const fieldErrors = inHouseRoutingFieldErrorsFromOp(
                op,
                resourceSelected,
                draftTimes.setup,
                draftTimes.run
              );
              const isDropTarget = (dropOpId === op.id && dragOpId !== op.id) || resourceDropOpId === op.id;
              const isSubconOp = Boolean(
                op.isSubcontracted ||
                linkedMachine?.category === "subcontractor" ||
                String(op.name || op.operationName || "").toLowerCase().includes("subcontract")
              );
              const opTheme = { borderLeft: "", numberBg: "bg-[#A00000] text-white" };

              return (
                <SortableOp
                  key={op.id ?? idx}
                  value={op}
                  onDragEnd={() => {
                    dragLogSessionRef.current.sawDrop = true;
                    routingDragEnd(dragLogSessionRef.current, "move");
                    void handleSortEnd(op.id);
                  }}
                  className={`bg-white border ${opTheme.borderLeft} rounded-2xl p-4 shadow-2xs flex flex-col gap-4 relative transition-[box-shadow,border-color,opacity] duration-200 hover:shadow-md hover:!border-r-[#A00000]/40 hover:!border-y-[#A00000]/40 ${
                    isDropTarget ? "border-[#A00000]/50" : "border-gray-200/90"
                  } ${isExpanded ? "ring-1 ring-[#A00000]/12 shadow-sm" : ""} ${dragOpId === op.id ? "ring-2 ring-[#A00000]/25 shadow-xl" : ""}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOpId) {
                      if (dragOpId !== op.id) {
                        setDropOpId(op.id);
                        routingDragOverCard(
                          dragLogSessionRef.current,
                          op.id,
                          e.dataTransfer.types,
                          ROUTING_OP_DRAG_MIME,
                          true
                        );
                      }
                    } else {
                      setDropActive(true);
                      setResourceDropOpId(op.id);
                    }
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      if (dropOpId === op.id) setDropOpId(null);
                      if (resourceDropOpId === op.id) setResourceDropOpId(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setDropActive(false);
                    setDropOpId(null);
                    setResourceDropOpId(null);
                    const reorderBranch = typesIncludeReorderMime(
                      e.dataTransfer.types,
                      ROUTING_OP_DRAG_MIME
                    );
                    let getDataResult: string | null = null;
                    if (reorderBranch) {
                      try {
                        getDataResult = e.dataTransfer.getData(ROUTING_OP_DRAG_MIME) || null;
                      } catch {
                        getDataResult = null;
                      }
                    }
                    routingDrop(
                      dragLogSessionRef.current,
                      e.dataTransfer.types,
                      ROUTING_OP_DRAG_MIME,
                      reorderBranch,
                      getDataResult
                    );
                    if (reorderBranch) {
                      void handleOpDrop(op.id);
                      return;
                    }
                    const payload = readRoutingDragData(e);
                    if (payload) {
                      void handleAddFromResource(payload, idx);
                    }
                  }}
                >
                  {(dragControls) => (
                  <>
                  <SlowBorderBeam
                    name={String(
                      (op.isSubcontracted ? op.vendorName || op.vendor?.vendorName : linkedMachine?.name || categoryName) ||
                        op.operationName ||
                        op.name ||
                        ""
                    )}
                  />
                  {resourceDropOpId === op.id && (
                    <div className="pointer-events-none absolute inset-x-0 -top-2 z-20 flex h-1 items-center justify-center rounded-full bg-[#A00000]">
                      <span className="rounded-full bg-[#A00000] px-3 py-0.5 text-[11px] font-semibold text-white shadow">
                        Drop here
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className="inline-flex items-stretch rounded-xl border border-gray-200 bg-gray-50/80 overflow-hidden shrink-0 shadow-sm"
                        title="Reorder operation"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div
                          onPointerDown={(e) => {
                            e.preventDefault();
                            previewRef.current = null;
                            setDragOpId(op.id);
                            setExpandedOpId((prev) => (prev === op.id ? null : prev));
                            routingDragStart(dragLogSessionRef.current, op.id, []);
                            dragControls.start(e);
                          }}
                          onPointerUp={() => setDragOpId(null)}
                          className="touch-none select-none cursor-grab active:cursor-grabbing px-2.5 flex items-center text-gray-400 hover:text-gray-600 hover:bg-gray-100/80 transition-colors"
                        >
                          <GripVertical className="w-4 h-4" />
                        </div>
                        <div className="flex flex-col border-l border-gray-200">
                          <button
                            type="button"
                            onClick={() => void handleMove(op.id, -1)}
                            disabled={idx === 0}
                            title="Move up"
                            className="px-2.5 py-1 text-gray-500 hover:text-gray-800 hover:bg-white disabled:opacity-25 disabled:hover:bg-transparent transition-colors"
                          >
                            <ChevronUp className="w-4 h-4" strokeWidth={2.5} />
                          </button>
                          <div className="h-px bg-gray-200" aria-hidden />
                          <button
                            type="button"
                            onClick={() => void handleMove(op.id, 1)}
                            disabled={idx === orderedOps.length - 1}
                            title="Move down"
                            className="px-2.5 py-1 text-gray-500 hover:text-gray-800 hover:bg-white disabled:opacity-25 disabled:hover:bg-transparent transition-colors"
                          >
                            <ChevronDown className="w-4 h-4" strokeWidth={2.5} />
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => expandOp(op.id)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left rounded-xl py-1 pr-2 -my-1 hover:bg-gray-50/90 transition-colors cursor-pointer"
                      >
                        <div className={`w-8 h-8 rounded-full ${opTheme.numberBg} flex items-center justify-center font-extrabold text-xs shrink-0 shadow-sm`}>
                          {idx + 1}
                        </div>
                        <div className="w-[260px] max-w-full min-w-0">
                          <h4 className="text-base font-bold text-[#1F192F] flex items-center justify-between gap-2">
                            <span className="truncate">{op.operationName || op.name || "—"}</span>
                            {isLocalRoutingDraftId(op.id) && (
                              <span
                                className="shrink-0 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200"
                                title="This step is only on this device until machine, setup, and runtime are complete"
                              >
                                Not saved
                              </span>
                            )}
                          </h4>
                        <div data-one-tone className="grid grid-cols-[auto_1fr] justify-items-start items-center gap-x-3 gap-y-1 whitespace-nowrap text-sm text-gray-500 mt-1">
                            <span className="inline-flex items-center gap-2 min-w-0">
                              {op.isSubcontracted ? (
                                <>
                                  <VendorAvatar
                                    logoUrl={
                                      vendors.find((v) => Number(v.id) === Number(op.vendorId || op.vendor?.id))
                                        ?.profilePicture
                                    }
                                    name={op.vendorName || op.vendor?.vendorName || "Subcontractor"}
                                    size="xs"
                                  />
                                  <span className="truncate">
                                    {op.vendorName || op.vendor?.vendorName || "Subcontractor"}
                                  </span>
                                </>
                              ) : linkedMachine ? (
                                <EntityAvatar
                                  imageUrl={linkedMachine.imageUrl}
                                  name={linkedMachine.name || "Machine"}
                                  size="xs"
                                  shape="rounded-square"
                                  accentColor="#475569"
                                />
                              ) : categoryName ? (
                                <span
                                  className="truncate font-semibold text-gray-700"
                                  title="Machine will be chosen automatically when the job is scheduled"
                                >
                                  {categoryName}
                                  <span className="text-gray-400 font-medium"> · auto-assign</span>
                                </span>
                              ) : null}
                            </span>
                          {linkedMachine && !op.isSubcontracted && statusBadge && machineAvailability && (
                            <span
                              className={`flex items-center gap-1.5 font-semibold px-2 py-0.5 rounded-full text-xs ${/broken/i.test(machineAvailability.label) ? "bg-red-50 text-red-700" : `${statusBadge.bg} ${statusBadge.text}`}`}
                              title={`Machine is ${machineAvailability.label.toLowerCase()}`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${/broken/i.test(machineAvailability.label) ? "bg-red-500" : statusBadge.dot} ${statusBadge.pulse ? "animate-pulse" : ""}`}
                              />
                              {machineAvailability.label}
                            </span>
                          )}
                          {linkedMachine?.id && !op.isSubcontracted && (
                            <Link
                              to={machineDetailUrl(linkedMachine.id)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="col-span-2 inline-flex w-fit items-center gap-1 text-xs font-bold text-[#BF0B1B] hover:underline"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Cost Calculator
                            </Link>
                          )}
                        </div>
                        </div>
                      </button>
                    </div>

                    <div className="flex items-center gap-4 shrink-0" onClick={(e) => e.stopPropagation()}>
                      {isSubconOp ? (
                        <div className="hidden sm:flex w-[190px] items-center justify-center gap-3">
                          <div className="text-center">
                            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">Subcon ETA</div>
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                value={leadTimeDrafts[op.id] ?? Number(op.expectedLeadTimeDays || op.expected_lead_time_days || 0)}
                                onChange={(e) =>
                                  setLeadTimeDrafts((prev) => ({
                                    ...prev,
                                    [op.id]: Number(e.target.value) || 0,
                                  }))
                                }
                                onBlur={() => void handleInlineLeadTimeBlur(op.id)}
                                className="w-16 h-8 px-2 border border-gray-200 bg-gray-50/70 hover:bg-gray-100/70 focus:bg-white rounded-lg text-sm font-bold text-gray-900 focus:ring-2 focus:ring-[#BF0B1B]/20 focus:border-[#BF0B1B] outline-none transition-all"
                              />
                              <span className="text-[10px] text-gray-400 font-semibold">Days</span>
                            </div>
                          </div>
                          {savingTimeKey === `${op.id}-leadtime` && (
                            <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
                          )}
                        </div>
                      ) : (
                        <div className="relative hidden sm:flex w-[190px] items-center justify-center gap-3">
                          <div className="text-center">
                            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">Setup</div>
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                step={1}
                                inputMode="numeric"
                                onKeyDown={blockNonIntegerTimeKeys}
                                onFocus={(e) => e.target.select()}
                                value={draftTimes.setup}
                                onChange={(e) =>
                                  setTimeDrafts((prev) => ({
                                    ...prev,
                                    [op.id]: { ...draftTimes, setup: parseWholeMinutes(e.target.value) },
                                  }))
                                }
                                onBlur={() => void handleInlineTimeBlur(op.id, "setup")}
                                className={`w-14 h-8 px-1.5 border bg-gray-50/70 hover:bg-gray-100/70 focus:bg-white rounded-lg text-sm font-bold text-gray-900 focus:ring-2 outline-none transition-all ${
                                  fieldErrors.setup
                                    ? "border-red-400 focus:ring-red-200 focus:border-red-500"
                                    : "border-gray-200 focus:ring-[#BF0B1B]/20 focus:border-[#BF0B1B]"
                                }`}
                              />
                              <span className="text-[10px] text-gray-400 font-semibold">m</span>
                            </div>
                          </div>
                          <div className="text-center">
                            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">Run</div>
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                step={1}
                                inputMode="numeric"
                                onKeyDown={blockNonIntegerTimeKeys}
                                onFocus={(e) => e.target.select()}
                                value={draftTimes.run}
                                onChange={(e) =>
                                  setTimeDrafts((prev) => ({
                                    ...prev,
                                    [op.id]: { ...draftTimes, run: parseWholeMinutes(e.target.value) },
                                  }))
                                }
                                onBlur={() => void handleInlineTimeBlur(op.id, "run")}
                                className={`w-14 h-8 px-1.5 border bg-gray-50/70 hover:bg-gray-100/70 focus:bg-white rounded-lg text-sm font-bold text-gray-900 focus:ring-2 outline-none transition-all ${
                                  fieldErrors.run
                                    ? "border-red-400 focus:ring-red-200 focus:border-red-500"
                                    : "border-gray-200 focus:ring-[#BF0B1B]/20 focus:border-[#BF0B1B]"
                                }`}
                              />
                              <span className="text-[10px] text-gray-400 font-semibold">m/u</span>
                            </div>
                          </div>
                          {savingTimeKey?.startsWith(`${op.id}-`) && (
                            <Loader2 className="absolute -right-2 w-4 h-4 animate-spin text-gray-400" />
                          )}
                        </div>
                      )}
                      <div className="w-28 shrink-0 whitespace-nowrap text-right">
                        {isSubconOp ? (
                          <>
                            <div className="text-sm font-extrabold text-gray-700">Subcon</div>
                            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Vendor Step</div>
                          </>
                        ) : (
                          <>
                            <div className="text-sm font-extrabold text-[#BF0B1B]">{formatItemCurrency(hrRate)}/hr</div>
                            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                              {getCategoryId(op) ? "Category avg. rate" : "Machine rate"}
                            </div>
                          </>
                        )}
                      </div>
                      <div className="inline-flex items-center rounded-xl border border-gray-200 bg-gray-50/60 p-0.5 gap-0.5 shadow-sm">
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(op.id)}
                          className="w-9 h-9 rounded-lg text-[#BF0B1B] hover:bg-red-50 flex items-center justify-center transition-colors"
                          title="Delete operation"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => expandOp(op.id)}
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-gray-500 hover:text-gray-800 hover:bg-white transition-all"
                          title={isExpanded ? "Collapse details" : "Expand details"}
                        >
                          <ChevronDown
                            className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>

                  <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      key="details"
                      initial={{ height: 0, opacity: 0, overflow: "hidden" }}
                      animate={{ height: "auto", opacity: 1, transitionEnd: { overflow: "visible" } }}
                      exit={{ height: 0, opacity: 0, overflow: "hidden" }}
                      transition={{ duration: 0.25, ease: "easeInOut" }}
                    >
                    <div data-op-panel className="mt-1 pt-4 border-t border-gray-100 flex flex-col gap-4">
                      <div className="flex flex-wrap items-end gap-4 pb-1">
                        {isSubconOp ? (
                          <div className="flex flex-col gap-1.5 min-w-[220px] flex-1">
                            <span className="text-[13px] font-bold text-gray-900">
                              Subcontractor
                            </span>
                            <SearchableVendorSelect
                              compact
                              vendors={vendors}
                              value={String(op.vendorId || op.vendor?.id || "")}
                              onChange={(vId) => void handleInlineVendorChange(op.id, vId ? String(vId) : "")}
                              placeholder="Select vendor..."
                            />
                          </div>
                        ) : (
                          <div className="flex flex-col gap-1.5 min-w-[220px] flex-1">
                            <span className="text-[13px] font-bold text-gray-900">
                              Machine or work category
                            </span>
                            <select
                              value={resolveResourceSelectValue(op, machines)}
                              disabled={machineSavingId === op.id}
                              onChange={(e) => void handleInlineResourceChange(op.id, e.target.value)}
                              className={`h-10 px-4 text-sm font-medium text-gray-900 border rounded-full bg-white focus:ring-2 outline-none ${
                                fieldErrors.machine
                                  ? "border-red-400 focus:border-red-500 focus:ring-red-200"
                                  : "border-gray-200 focus:border-[#BF0B1B] focus:ring-[#BF0B1B]/15"
                              }`}
                            >
                              <option value="">Select machine or category...</option>
                              {workCategories.length > 0 && (
                                <optgroup label="Work categories (auto-assign)">
                                  {workCategories.map((c) => (
                                    <option key={`cat-${c.id}`} value={`c:${c.id}`}>
                                      {c.displayName ?? c.name}
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                              <optgroup label="Fixed machine or process">
                                {machines.map((m) => (
                                  <option key={`m-${m.id}`} value={`m:${m.id}`}>
                                    {m.name}
                                  </option>
                                ))}
                              </optgroup>
                            </select>
                            {fieldErrors.machine && (
                              <span className="text-[11px] font-semibold text-red-600">{fieldErrors.machine}</span>
                            )}
                          </div>
                        )}
                        {!isSubconOp && (
                          <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer pb-1.5">
                            <input
                              type="checkbox"
                              className="rounded border-gray-300 text-[#BF0B1B] focus:ring-[#BF0B1B]"
                              onChange={(e) => {
                                const current = resolveResourceSelectValue(op, machines);
                                if (!e.target.checked) return;
                                e.target.checked = false;
                                if (isLocalRoutingDraftId(op.id)) {
                                  toast.error("This step is not saved yet. Enter setup and runtime above zero to save it, then refresh the rate.", { id: "refresh-rate" });
                                } else if (!current) {
                                  toast.error("Select a machine or work category first.", { id: "refresh-rate" });
                                } else {
                                  void handleInlineResourceChange(op.id, current, true);
                                }
                              }}
                            />
                            Refresh coded rate (machine or category average)
                          </label>
                        )}
                        {machineSavingId === op.id && (
                          <Loader2 className="w-4 h-4 animate-spin text-gray-400 mb-2" />
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                        {isSubconOp ? (
                          <div className="flex items-start gap-3.5 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                            <div className="w-11 h-11 rounded-xl bg-gray-100 text-gray-600 flex items-center justify-center shrink-0 shadow-2xs font-extrabold text-sm">
                              LT
                            </div>
                            <div>
                              <div className="text-[13px] font-bold text-gray-900">Subcon Lead Time (ETA)</div>
                              <div className="flex items-center gap-1.5 mt-1">
                                <input
                                  type="number"
                                  min={0}
                                  value={leadTimeDrafts[op.id] ?? Number(op.expectedLeadTimeDays || op.expected_lead_time_days || 0)}
                                  onChange={(e) =>
                                    setLeadTimeDrafts((prev) => ({
                                      ...prev,
                                      [op.id]: Number(e.target.value) || 0,
                                    }))
                                  }
                                  onBlur={() => void handleInlineLeadTimeBlur(op.id)}
                                  className="w-24 h-10 px-4 border border-gray-200 rounded-full text-sm font-medium text-gray-900 focus:ring-2 focus:ring-[#BF0B1B]/20 focus:border-[#BF0B1B] outline-none shadow-xs"
                                />
                                <span className="text-xs text-gray-600 font-bold">Days</span>
                              </div>
                            </div>
                          </div>
                        ) : (
                          /* In-House Machine Setup & Runtime */
                          <>
                            <div className="flex items-start gap-3.5 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                              <div className="w-11 h-11 rounded-xl bg-gray-100 text-gray-600 flex items-center justify-center shrink-0 shadow-2xs">
                                <span className="font-black text-sm">S</span>
                              </div>
                              <div>
                                <div className="text-[13px] font-bold text-gray-900">Setup Time</div>
                                <div className="flex items-center gap-1 mt-1">
                                  <input
                                    type="number"
                                    min={0}
                                    step={1}
                                    inputMode="numeric"
                                    onKeyDown={blockNonIntegerTimeKeys}
                                    onFocus={(e) => e.target.select()}
                                    value={draftTimes.setup}
                                    onChange={(e) =>
                                      setTimeDrafts((prev) => ({
                                        ...prev,
                                        [op.id]: { ...draftTimes, setup: parseWholeMinutes(e.target.value) },
                                      }))
                                    }
                                    onBlur={() => void handleInlineTimeBlur(op.id, "setup")}
                                    className={`w-24 h-10 px-4 border rounded-full text-sm font-medium text-gray-900 focus:ring-2 outline-none shadow-xs ${
                                      fieldErrors.setup
                                        ? "border-red-400 focus:ring-red-200 focus:border-red-500"
                                        : "border-gray-200 focus:ring-[#BF0B1B]/20 focus:border-[#BF0B1B]"
                                    }`}
                                  />
                                  <span className="text-xs text-gray-500 font-semibold">min</span>
                                </div>
                                {fieldErrors.setup && (
                                  <p className="text-[11px] font-semibold text-red-600 mt-0.5">{fieldErrors.setup}</p>
                                )}
                              </div>
                            </div>

                            

                            <div className="flex items-start gap-3.5 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                              <div className="w-11 h-11 rounded-xl bg-gray-100 text-gray-600 flex items-center justify-center shrink-0 shadow-2xs">
                                <span className="font-black text-sm">R</span>
                              </div>
                              <div>
                                <div className="text-[13px] font-bold text-gray-900">Runtime</div>
                                <div className="flex items-center gap-1 mt-1">
                                  <input
                                    type="number"
                                    min={0}
                                    step={1}
                                    inputMode="numeric"
                                    onKeyDown={blockNonIntegerTimeKeys}
                                    onFocus={(e) => e.target.select()}
                                    value={draftTimes.run}
                                    onChange={(e) =>
                                      setTimeDrafts((prev) => ({
                                        ...prev,
                                        [op.id]: { ...draftTimes, run: parseWholeMinutes(e.target.value) },
                                      }))
                                    }
                                    onBlur={() => void handleInlineTimeBlur(op.id, "run")}
                                    className={`w-24 h-10 px-4 border rounded-full text-sm font-medium text-gray-900 focus:ring-2 outline-none shadow-xs ${
                                      fieldErrors.run
                                        ? "border-red-400 focus:ring-red-200 focus:border-red-500"
                                        : "border-gray-200 focus:ring-[#BF0B1B]/20 focus:border-[#BF0B1B]"
                                    }`}
                                  />
                                  <span className="text-xs text-gray-500 font-semibold">min/u</span>
                                </div>
                                {fieldErrors.run && (
                                  <p className="text-[11px] font-semibold text-red-600 mt-0.5">{fieldErrors.run}</p>
                                )}
                              </div>
                            </div>
                          </>
                        )}

                        {!isSubconOp && (
                          <>
                            

                            {/* First-Off Section */}
                            <div className="flex items-start gap-3.5 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                              <button
                                type="button"
                                onClick={() => void handleToggleFirstOffInline(op.id, Boolean(op.firstOffRequired))}
                                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                                  op.firstOffRequired
                                    ? "bg-[#A00000] text-white font-black shadow-sm hover:bg-[#8A0000]"
                                    : "bg-gray-100 text-gray-400 font-bold hover:bg-gray-200"
                                }`}
                                title="Click to toggle First-Off requirement"
                              >
                                <span className="text-sm font-extrabold">FO</span>
                              </button>
                              <div>
                                <div className="text-[13px] font-bold text-gray-900">First-Off</div>
                                <label className="inline-flex items-center gap-2 mt-1 cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    id={`fo-${op.id}`}
                                    checked={Boolean(op.firstOffRequired)}
                                    onChange={() => void handleToggleFirstOffInline(op.id, Boolean(op.firstOffRequired))}
                                    className="w-4 h-4 text-[#BF0B1B] rounded focus:ring-[#BF0B1B] cursor-pointer"
                                  />
                                  <span className={`text-sm font-medium ${op.firstOffRequired ? "text-[#A00000]" : "text-gray-500"}`}>
                                    {op.firstOffRequired ? "Required" : "Not required"}
                                  </span>
                                </label>
                              </div>
                            </div>
                          </>
                        )}
                      </div>

                      {/* Reference Image Box */}
                      <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row items-start gap-4">
                        <ImageUploadField
                          className="w-48 shrink-0"
                          value={
                            op.imageUrl
                              ? op.imageUrl.startsWith("http") ? op.imageUrl : `${window.location.origin}${op.imageUrl}`
                              : null
                          }
                          onBrowse={() => handleImageClick(op.id)}
                          onFile={(file) => void uploadOpImage(op.id, file)}
                        />
                        <div>
                          <h5 className="text-[15px] font-semibold text-[#0F172A] mb-0.5">Reference Image</h5>
                          <p className="text-[13px] text-gray-500">
                            {op.imageUrl
                              ? "This reference image is shown to machinists on the work center floor."
                              : "Upload a reference image or diagram for this operation step."}
                          </p>
                        </div>
                      </div>

                      {/* Operation Comments / Instructions Box */}
                      <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm flex flex-col gap-3">
                        <div className="-mx-4 -mt-4 flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)] px-4 py-2.5">
                          <h5 className="text-[15px] font-semibold text-[#0F172A]">Operation Comments / Instructions</h5>
                          <span className="text-xs text-gray-500">Shop floor notes for operators (saved on blur)</span>
                        </div>
                        <textarea
                          value={notesDrafts[op.id] ?? (op.notes || "")}
                          onChange={(e) =>
                            setNotesDrafts((prev) => ({
                              ...prev,
                              [op.id]: e.target.value,
                            }))
                          }
                          onBlur={() => void handleInlineNotesBlur(op.id)}
                          placeholder="Add operation comments or specific instructions for this step..."
                          rows={3}
                          className="w-full px-4 py-3 text-sm text-gray-900 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-[#BF0B1B]/20 focus:border-[#BF0B1B] focus:outline-none bg-white transition-all"
                        />
                      </div>

                    </div>
                    </motion.div>
                  )}
                  </AnimatePresence>
                  </>
                  )}
                </SortableOp>
              );
            })}
            </AnimatePresence>
            </Reorder.Group>
          )}
          {dropActive && resourceDropOpId == null && orderedOps.length > 0 && (
            <div className="pointer-events-none rounded-xl border-2 border-dashed border-[#A00000]/50 bg-[#A00000]/5 py-4 text-center text-[13px] font-semibold text-[#A00000]">
              Drop here to add at the end
            </div>
          )}

          <button
            onClick={handleAddEmptyOp}
            onDragOver={(e) => {
              e.preventDefault();
              setDropActive(true);
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDropActive(false);
              setDropOpId(null);
              setResourceDropOpId(null);
              const payload = readRoutingDragData(e);
              if (payload) void handleAddFromResource(payload);
            }}
            className="w-full bg-[#f8f9fa] hover:bg-gray-100 border border-gray-200 rounded-xl py-6 flex flex-col items-center justify-center gap-2 transition-colors group"
          >
            <div className="flex items-center gap-2 text-[#1F192F] font-bold group-hover:text-[#BF0B1B] transition-colors">
              <div className="w-6 h-6 rounded-full border-2 border-current flex items-center justify-center">
                <Plus className="w-4 h-4" />
              </div>
              Add Operation
            </div>
            <span className="text-sm text-gray-500">Add a new machine operation to this routing</span>
          </button>
        </div>
      </div>

      <input
        type="file"
        ref={fileInputRef}
        className="hidden"
        accept="image/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && selectedOpIdForImage) void uploadOpImage(selectedOpIdForImage, file);
        }}
      />

      <AlertDialog
        open={pendingDeleteId !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteId(null);
        }}
      >
        <AlertDialogContent className="text-left">
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words text-gray-900">
              Delete &ldquo;
              {String(orderedOps.find((o) => o.id === pendingDeleteId)?.operationName || "this operation")}
              &rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-gray-500">
              This operation will be removed from the routing. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-gray-300 bg-white text-gray-700 hover:bg-gray-50 hover:text-gray-900">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-[#A00000] font-semibold text-white hover:bg-[#800000]"
              onClick={() => {
                if (pendingDeleteId !== null) void handleDeleteOp(pendingDeleteId);
              }}
            >
              Delete operation
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
