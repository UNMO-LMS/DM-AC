import React, { useRef, useState } from "react";
import toast from "react-hot-toast";
import { Lock, Tags, UserPlus } from "lucide-react";
import { useTagPermission } from "../../hooks/useTagPermission";
import { useSectionAccess } from "../../hooks/useSectionAccess";
import { workflowService } from "../../api/workflowService";

interface Props {
  entityType: string;
  sectionKey: string;
  entityId?: number | null;
  children: React.ReactNode;
  className?: string;
  enabled?: boolean;
  /** Sequence lock only — blocks interaction until prior sections are complete. */
  locked?: boolean;
  lockReason?: string;
  /**
   * When true, missing tag fully blocks the section (hard lock).
   * Default: soft — user can edit; first interaction shows a warning and saves are logged server-side.
   */
  hardBlock?: boolean;
}

const warnedKeys = new Set<string>();

export function TagGatedSection({
  entityType,
  sectionKey,
  entityId,
  children,
  className = "",
  enabled = true,
  locked = false,
  lockReason,
  hardBlock = false,
}: Props) {
  const { hasPermission, requiredTagName, requiredTagNames, loading: tagLoading } = useTagPermission(
    enabled ? entityType : "",
    enabled ? sectionKey : ""
  );
  const {
    canHandoff,
    tagId,
    settled,
    loading: accessLoading,
    refetch: refetchAccess,
  } = useSectionAccess(entityType, entityId, sectionKey, enabled && !locked && !!entityId);

  const containerRef = useRef<HTMLDivElement>(null);
  const [handoffBusy, setHandoffBusy] = useState(false);

  if (!enabled) return <>{children}</>;

  const tagLabel = requiredTagNames.length
    ? requiredTagNames.join(", ")
    : requiredTagName || "the required tag";
  const hasRequiredTags = requiredTagNames.length > 0 || !!requiredTagName;
  /** Tag mismatch — always checked, even when section work is settled. */
  const tagDenied = !locked && !tagLoading && !hasPermission && hasRequiredTags;
  const tagSoftWarning = !hardBlock && tagDenied;
  const warnKey = `${entityType}:${sectionKey}:${entityId ?? "new"}`;

  const warningMessage = tagSoftWarning
    ? `You are not assigned to the "${tagLabel}" tag for this section. You can still edit — the system will log it and notify the assigned team.`
    : null;

  const showWarning = () => {
    if (locked || !warningMessage) return;
    if (warnedKeys.has(warnKey)) return;
    warnedKeys.add(warnKey);
    toast(warningMessage, { duration: 7000, id: warnKey, icon: "⚠️" });
  };

  const passToNext = async () => {
    if (!entityId || !tagId) return;
    setHandoffBusy(true);
    try {
      const res = await workflowService.handoff({
        tagId,
        entityType,
        entityId,
        sectionKey,
      });
      if (res?.handedOffTo) {
        toast.success("Task passed to the next person in your team.");
        await refetchAccess();
      } else {
        toast.error("No one else is available in the tag hierarchy.");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Handoff failed.");
    } finally {
      setHandoffBusy(false);
    }
  };

  const interactionBlocked = locked || (hardBlock && tagDenied);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {locked && (
        <div className="absolute inset-0 bg-white/90 backdrop-blur-[1px] z-20 rounded-[24px] flex items-center justify-center p-6">
          <div className="text-center max-w-md">
            <Lock className="w-8 h-8 text-amber-500 mx-auto mb-3" />
            <p className="text-sm font-semibold text-gray-800">
              {lockReason || "Complete the previous sections to unlock this area."}
            </p>
            <p className="text-xs text-gray-500 mt-2">
              This section opens automatically once all prior workflow steps are complete.
            </p>
          </div>
        </div>
      )}

      {!locked && hardBlock && tagDenied && (
        <div className="absolute inset-0 bg-white/92 backdrop-blur-[1px] z-20 rounded-[24px] flex items-center justify-center p-6">
          <div className="text-center max-w-md">
            <Tags className="w-8 h-8 text-amber-600 mx-auto mb-3" />
            <p className="text-sm font-semibold text-gray-800">
              You need the &ldquo;{tagLabel}&rdquo; tag to edit this section
            </p>
            <p className="text-xs text-gray-500 mt-2">
              Ask a tagged team member to pass the task to you, or contact an administrator to assign the tag.
            </p>
          </div>
        </div>
      )}

      {!locked && tagSoftWarning && (
        <div className="absolute -top-2 right-0 text-xs bg-amber-50 text-amber-800 px-2 py-1 rounded-full border border-amber-200 z-10 pointer-events-none flex items-center gap-1 max-w-[min(100%,420px)]">
          <Tags className="w-3 h-3 shrink-0" />
          <span className="truncate">Not in {tagLabel} — edit will be logged</span>
        </div>
      )}

      {!locked && !settled && canHandoff && entityId && tagId ? (
        <div className="absolute top-2 right-2 z-10">
          <button
            type="button"
            disabled={handoffBusy || accessLoading}
            onClick={() => void passToNext()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-white border border-[#A00000]/30 text-[#A00000] hover:bg-[#A00000]/5 shadow-sm"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {handoffBusy ? "Passing…" : "Pass to next"}
          </button>
        </div>
      ) : null}

      <div
        className={
          interactionBlocked
            ? "pointer-events-none opacity-50 select-none"
            : tagSoftWarning
              ? "ring-1 ring-amber-200/80 rounded-[24px]"
              : ""
        }
        onFocusCapture={showWarning}
        onPointerDownCapture={(e) => {
          if (locked || hardBlock) {
            if (locked) {
              e.preventDefault();
              e.stopPropagation();
              if (lockReason) toast.error(lockReason, { id: `lock-${warnKey}`, duration: 5000 });
            }
            return;
          }
          const target = e.target as HTMLElement;
          if (target.closest("[data-tag-gate-ignore]")) return;
          showWarning();
        }}
        onKeyDownCapture={(e) => {
          if (locked || hardBlock || !tagSoftWarning) return;
          if (e.key.length === 1 || e.key === "Backspace" || e.key === "Delete") {
            showWarning();
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
