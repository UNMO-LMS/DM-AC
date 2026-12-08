import { Link } from "react-router-dom";
import { Tags } from "lucide-react";
import { EmployeeAvatar } from "./EmployeeAvatar";
import { EmployeeHoverCard } from "../employees/EmployeeHoverCard";
import { useWorkflowPageTags, type WorkflowPageTag } from "../../hooks/useWorkflowPageTags";

const ENTITY_LABELS: Record<string, string> = {
  customer: "Customer",
  quotation: "Quotation",
  vendor: "Vendor",
  contract: "Contract Review",
  sales_order: "Sales Order",
  purchase_order: "Purchase Order",
  sales_invoice: "Sales Invoice",
};

function TagChip({ tag, fullPage }: { tag: WorkflowPageTag; fullPage?: boolean }) {
  const members = [...(tag.members || [])].sort((a, b) => a.priorityOrder - b.priorityOrder);
  const visible = members.slice(0, 4);
  const extra = members.length - visible.length;

  return (
    <div className="inline-flex items-center gap-2 h-[42px] pl-3 pr-2 rounded-[20px] bg-[rgba(217,217,217,0.35)] border border-black/15">
      <Link
        to="/settings/tags"
        className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-black/85 hover:text-[#A00000]"
      >
        <Tags className="w-4 h-4 text-[#A00000]" strokeWidth={2} />
        {tag.name}
      </Link>
      {fullPage ? (
        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#A00000]/10 text-[#A00000]">
          Full page
        </span>
      ) : null}
      {visible.length > 0 ? (
        <div className="flex items-center -space-x-2 ml-1">
          {visible.map((m) => (
            <EmployeeHoverCard
              key={m.employeeId}
              employee={{
                id: m.employeeId,
                name: m.name,
                avatarUrl: m.avatarUrl,
                avatarPresetId: m.avatarPresetId,
              }}
            >
              {(display) => (
                <button type="button" className="rounded-full ring-2 ring-white">
                  <EmployeeAvatar
                    name={display.name || m.name}
                    avatarUrl={display.avatarUrl}
                    avatarPresetId={display.avatarPresetId}
                    size="sm"
                  />
                </button>
              )}
            </EmployeeHoverCard>
          ))}
          {extra > 0 ? (
            <span className="ml-2 text-xs font-semibold text-gray-500">+{extra}</span>
          ) : null}
        </div>
      ) : (
        <span className="text-xs text-gray-400 italic pr-2">No members</span>
      )}
    </div>
  );
}

export function WorkflowPageTagsBanner({ entityType }: { entityType: string }) {
  const { fullPageTags, allTags, displayTags, loading } = useWorkflowPageTags(entityType);

  if (loading) {
    return (
      <div className="mb-4 rounded-[8px] border border-black/10 bg-[#fbfafb] px-4 py-3 animate-pulse">
        <div className="h-4 w-40 bg-gray-200 rounded mb-2" />
        <div className="h-10 w-64 bg-gray-200 rounded-full" />
      </div>
    );
  }

  if (displayTags.length === 0) return null;

  const label = ENTITY_LABELS[entityType] || entityType;
  const sectionOnlyTags = allTags.filter(
    (t) => !fullPageTags.some((fp) => fp.id === t.id)
  );

  return (
    <div className="mb-4 rounded-[8px] border border-black/10 bg-[#fbfafb] px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="text-sm font-semibold text-gray-700">{label} workflow access:</span>
        {fullPageTags.length > 0 ? (
          fullPageTags.map((t) => <TagChip key={t.id} tag={t} fullPage />)
        ) : (
          displayTags.map((t) => <TagChip key={t.id} tag={t} />)
        )}
        {sectionOnlyTags.length > 0 && fullPageTags.length > 0 ? (
          <>
            <span className="text-xs text-gray-400">Section tags:</span>
            {sectionOnlyTags.map((t) => (
              <TagChip key={`sec-${t.id}`} tag={t} />
            ))}
          </>
        ) : null}
      </div>
      <p className="text-xs text-gray-500 mt-2">
        Sections stay editable for everyone. If you edit outside your assigned tag, the system logs it
        and notifies the team. Hover avatars to see assigned people.
      </p>
    </div>
  );
}
