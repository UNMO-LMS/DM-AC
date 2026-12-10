import { useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Tags, X } from "lucide-react";
import toast from "react-hot-toast";
import {
  workflowService,
  type DocumentWorkflowTagAttachment,
  type WorkflowTag,
  type WorkflowTagType,
} from "../../api/workflowService";
import { useWorkflowTags } from "../../hooks/useWorkflowTags";
import { EmployeeAvatar } from "./EmployeeAvatar";
import { EmployeeHoverCard } from "../employees/EmployeeHoverCard";

const TYPE_LABEL: Record<WorkflowTagType, string> = {
  machine: "Machine",
  process: "Process",
  other: "Other",
};

export function DocumentWorkflowTagsPanel({
  entityType,
  entityId,
  editable = true,
}: {
  entityType: "quotation" | "contract" | "sales_order" | "sales_invoice";
  entityId?: number | null;
  editable?: boolean;
}) {
  const { tags: allTags } = useWorkflowTags();
  const [attached, setAttached] = useState<DocumentWorkflowTagAttachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pickId, setPickId] = useState<number | "">("");

  const load = async () => {
    if (!entityId) {
      setAttached([]);
      return;
    }
    setLoading(true);
    try {
      setAttached(await workflowService.listDocumentTags(entityType, entityId));
    } catch {
      setAttached([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [entityType, entityId]);

  const attachedIds = useMemo(() => new Set(attached.map((t) => t.tagId)), [attached]);
  const available = useMemo(
    () => allTags.filter((t) => !attachedIds.has(t.id)),
    [allTags, attachedIds]
  );

  const attach = async () => {
    if (!entityId || pickId === "") return;
    setBusy(true);
    try {
      await workflowService.attachDocumentTag(entityType, entityId, Number(pickId));
      setPickId("");
      toast.success("Tag attached");
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to attach tag");
    } finally {
      setBusy(false);
    }
  };

  const detach = async (tagId: number) => {
    if (!entityId) return;
    setBusy(true);
    try {
      await workflowService.detachDocumentTag(entityType, entityId, tagId);
      toast.success("Tag removed");
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to remove tag");
    } finally {
      setBusy(false);
    }
  };

  if (!entityId) return null;

  return (
    <div className="mb-4 rounded-[8px] border border-black/10 bg-white px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-700">
          <Tags className="w-4 h-4 text-[#A00000]" />
          Document tags
        </span>
        {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-gray-400" /> : null}
      </div>

      {attached.length === 0 && !loading ? (
        <p className="text-xs text-gray-400 mb-2">No typed tags attached yet.</p>
      ) : (
        <div className="flex flex-wrap gap-2 mb-2">
          {attached.map((t) => (
            <span
              key={t.tagId}
              className="inline-flex items-center gap-2 h-8 pl-3 pr-2 rounded-full bg-gray-100 border border-gray-200 text-xs font-semibold text-gray-800"
            >
              {t.name}
              <span className="text-[10px] font-bold uppercase text-[#A00000]/80">
                {TYPE_LABEL[(t.tagType as WorkflowTagType) || "other"]}
              </span>
              {t.resource?.name ? (
                <span className="text-[10px] text-gray-500 font-medium">{t.resource.name}</span>
              ) : null}
              {(t.members || []).slice(0, 3).map((m) => (
                <EmployeeHoverCard
                  key={m.employeeId}
                  employee={{
                    id: m.employeeId,
                    name: m.name,
                    avatarUrl: m.avatarUrl,
                    avatarPresetId: m.avatarPresetId,
                  }}
                  className="inline-block"
                >
                  <EmployeeAvatar
                    name={m.name}
                    avatarUrl={m.avatarUrl}
                    avatarPresetId={m.avatarPresetId}
                    size="sm"
                    className="ring-1 ring-white cursor-pointer hover:scale-110 transition-transform"
                  />
                </EmployeeHoverCard>
              ))}
              {editable ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void detach(t.tagId)}
                  className="text-gray-400 hover:text-red-600"
                  title="Remove tag"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </span>
          ))}
        </div>
      )}

      {editable ? (
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={pickId}
            onChange={(e) => setPickId(e.target.value ? Number(e.target.value) : "")}
            className="h-8 min-w-[180px] px-2 rounded-lg border border-gray-200 text-xs bg-white"
          >
            <option value="">Attach a workflow tag…</option>
            {available.map((t: WorkflowTag) => (
              <option key={t.id} value={t.id}>
                {t.name} ({TYPE_LABEL[t.tagType || "other"]}
                {t.resource?.name ? ` · ${t.resource.name}` : ""})
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy || pickId === ""}
            onClick={() => void attach()}
            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#A00000] text-white text-xs font-semibold disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Attach
          </button>
        </div>
      ) : null}
    </div>
  );
}
