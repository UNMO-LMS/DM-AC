import axios from "axios";
import { api } from "./api";

const PREFIX = "[ROUTING-DEBUG]";

let operationOrderToastCount = 0;

export type RoutingLogLevel = "info" | "warn" | "error";

function safeJson(data: Record<string, unknown>): string {
  try {
    return JSON.stringify(data);
  } catch {
    return "{}";
  }
}

function line(event: string, data: Record<string, unknown>): string {
  return `${PREFIX} ${new Date().toISOString()} ${event} ${safeJson(data)}`;
}

function emit(level: RoutingLogLevel, event: string, data: Record<string, unknown>): void {
  const text = line(event, data);
  if (level === "error") console.error(text);
  else if (level === "warn") console.warn(text);
  else console.info(text);
}

function relay(level: RoutingLogLevel, event: string, data: Record<string, unknown>): void {
  try {
    let payload: Record<string, unknown> = { level, event, ...data };
    let raw = JSON.stringify(payload);
    if (raw.length > 4096) {
      payload = { level, event, truncated: true };
      raw = JSON.stringify(payload);
    }
    void api.post("/api/client-log", payload, { timeout: 8000 }).catch(() => {});
  } catch {
    // ignore
  }
}

function axiosFailure(err: unknown): { status?: number; message: string } {
  if (axios.isAxiosError(err)) {
    const msg =
      (err.response?.data as { message?: string } | undefined)?.message ||
      err.message ||
      "Request failed";
    return { status: err.response?.status, message: String(msg) };
  }
  if (err instanceof Error) return { message: err.message };
  return { message: String(err) };
}

function stackPreview(err: unknown): string {
  const stack =
    err instanceof Error && err.stack ? err.stack : err instanceof Error ? err.message : String(err);
  return stack.split("\n").slice(0, 5).join("\n");
}

export function routingBuildMeta(): { gitSha?: string; buildTime?: string } {
  const env = import.meta.env as Record<string, string | undefined>;
  const gitSha = env.VITE_APP_GIT_SHA || env.VITE_GIT_SHA;
  const buildTime = env.VITE_APP_BUILD_TIME || env.VITE_BUILD_TIME;
  const out: { gitSha?: string; buildTime?: string } = {};
  if (gitSha) out.gitSha = gitSha;
  if (buildTime) out.buildTime = buildTime;
  return out;
}

export function routingTabOpened(payload: {
  itemId: number | string;
  userId?: number;
  role?: string;
}): void {
  try {
    const data: Record<string, unknown> = {
      itemId: payload.itemId,
      userId: payload.userId ?? null,
      role: payload.role ?? null,
      userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
      width: typeof window !== "undefined" ? window.innerWidth : null,
      height: typeof window !== "undefined" ? window.innerHeight : null,
      devicePixelRatio: typeof window !== "undefined" ? window.devicePixelRatio : null,
      maxTouchPoints: typeof navigator !== "undefined" ? navigator.maxTouchPoints : null,
      pointerCoarse:
        typeof window !== "undefined" && window.matchMedia
          ? window.matchMedia("(pointer: coarse)").matches
          : null,
      ...routingBuildMeta(),
    };
    emit("info", "tab.opened", data);
    relay("info", "tab.opened", data);
  } catch {
    // ignore
  }
}

export function routingFetchStart(resource: string): void {
  try {
    emit("info", "fetch.start", { resource });
  } catch {
    // ignore
  }
}

export function routingFetchSuccess(
  resource: string,
  status: number,
  ms: number,
  rowCount: number,
  relayToServer = true
): void {
  try {
    const data = { resource, status, ms, rowCount };
    emit("info", "fetch.success", data);
    if (relayToServer) relay("info", "fetch.success", data);
  } catch {
    // ignore
  }
}

export function routingFetchFailure(resource: string, err: unknown): void {
  try {
    const { status, message } = axiosFailure(err);
    const data = { resource, status: status ?? null, message };
    emit("error", "fetch.failure", data);
    relay("error", "fetch.failure", data);
  } catch {
    // ignore
  }
}

export function routingListSummary(payload: {
  rowCount: number;
  duplicateIdCount: number;
  nullIdCount: number;
  emptyMachineCount: number;
  zeroSetupCount: number;
  zeroRuntimeCount: number;
}): void {
  try {
    emit("info", "list.summary", payload);
    if (
      payload.duplicateIdCount > 0 ||
      payload.nullIdCount > 0 ||
      payload.emptyMachineCount > 0 ||
      payload.zeroSetupCount > 0 ||
      payload.zeroRuntimeCount > 0
    ) {
      emit("warn", "list.summary.warnings", payload);
      relay("warn", "list.summary.warnings", payload);
    }
  } catch {
    // ignore
  }
}

export type RoutingDragLogSession = {
  active: boolean;
  sawDrop: boolean;
  sawCardDragOver: boolean;
  lastTargetOpId: number | null;
  loggedDragOverTargets: Set<number>;
};

export function newRoutingDragLogSession(): RoutingDragLogSession {
  return {
    active: false,
    sawDrop: false,
    sawCardDragOver: false,
    lastTargetOpId: null,
    loggedDragOverTargets: new Set(),
  };
}

export function routingDragStart(
  session: RoutingDragLogSession,
  opId: number,
  types: readonly string[] | DOMStringList
): void {
  try {
    session.active = true;
    session.sawDrop = false;
    session.sawCardDragOver = false;
    session.lastTargetOpId = null;
    session.loggedDragOverTargets.clear();
    const typeList = typesAsArray(types);
    emit("info", "drag.dragstart", { opId, types: typeList });
  } catch {
    // ignore
  }
}

function typesAsArray(types: readonly string[] | DOMStringList): string[] {
  if (typeof (types as DOMStringList).contains === "function") {
    const list = types as DOMStringList;
    const out: string[] = [];
    for (let i = 0; i < list.length; i++) out.push(list[i]);
    return out;
  }
  return [...(types as readonly string[])];
}

export function typesIncludeReorderMime(types: readonly string[] | DOMStringList, mime: string): boolean {
  try {
    const arr = typesAsArray(types);
    if (typeof arr.includes === "function") return arr.includes(mime);
    return arr.indexOf(mime) >= 0;
  } catch {
    return false;
  }
}

export function routingDragOverCard(
  session: RoutingDragLogSession,
  targetOpId: number,
  types: readonly string[] | DOMStringList,
  reorderMime: string,
  preventDefaultCalled: boolean
): void {
  try {
    if (session.loggedDragOverTargets.has(targetOpId)) return;
    session.loggedDragOverTargets.add(targetOpId);
    session.sawCardDragOver = true;
    session.lastTargetOpId = targetOpId;
    emit("info", "drag.dragover", {
      targetOpId,
      types: typesAsArray(types),
      reorderMimePresent: typesIncludeReorderMime(types, reorderMime),
      preventDefaultCalled,
    });
  } catch {
    // ignore
  }
}

export function routingDrop(
  session: RoutingDragLogSession,
  types: readonly string[] | DOMStringList,
  _reorderMime: string,
  reorderBranchTaken: boolean,
  getDataResult: string | null
): void {
  try {
    session.sawDrop = true;
    emit("info", "drag.drop", {
      types: typesAsArray(types),
      reorderBranchTaken,
      getData: getDataResult,
    });
  } catch {
    // ignore
  }
}

export function routingDragEnd(session: RoutingDragLogSession, dropEffect: string): void {
  try {
    emit("info", "drag.dragend", { dropEffect });
    if (session.active && !session.sawDrop) {
      const data = {
        dropEffect,
        lastTargetOpId: session.lastTargetOpId,
      };
      emit("warn", "drag.ended-without-drop", data);
      relay("warn", "drag.ended-without-drop", data);
    }
    if (session.active && !session.sawCardDragOver) {
      emit("warn", "drag.no-card-dragover", { dropEffect });
      relay("warn", "drag.no-card-dragover", { dropEffect });
    }
    session.active = false;
    session.sawDrop = false;
    session.sawCardDragOver = false;
    session.lastTargetOpId = null;
    session.loggedDragOverTargets.clear();
  } catch {
    // ignore
  }
}

export function routingReorderStart(source: "arrow" | "drop", opCount: number): void {
  try {
    emit("info", "reorder.start", { source, opCount });
  } catch {
    // ignore
  }
}

export function routingReorderSuccess(source: "arrow" | "drop", ms: number): void {
  try {
    operationOrderToastCount += 1;
    emit("info", "reorder.success", {
      source,
      ms,
      operationOrderToastCount,
    });
  } catch {
    // ignore
  }
}

export function routingReorderFailure(source: "arrow" | "drop", err: unknown): void {
  try {
    const { status, message } = axiosFailure(err);
    const data = { source, status: status ?? null, message };
    emit("error", "reorder.failure", data);
    relay("error", "reorder.failure", data);
  } catch {
    // ignore
  }
}

export function attachRoutingTabGlobalErrors(onError: (payload: Record<string, unknown>) => void): () => void {
  const onWindowError = (event: ErrorEvent) => {
    try {
      const data = {
        message: event.message,
        stack: stackPreview(event.error ?? event.message),
      };
      emit("error", "window.error", data);
      relay("error", "window.error", data);
      onError(data);
    } catch {
      // ignore
    }
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    try {
      const data = {
        message: event.reason instanceof Error ? event.reason.message : String(event.reason),
        stack: stackPreview(event.reason),
      };
      emit("error", "unhandledrejection", data);
      relay("error", "unhandledrejection", data);
      onError(data);
    } catch {
      // ignore
    }
  };
  window.addEventListener("error", onWindowError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("error", onWindowError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
