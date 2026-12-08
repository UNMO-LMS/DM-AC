import { useMemo, useRef, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { EmployeeHoverCard } from "../employees/EmployeeHoverCard";
import type { Employee } from "../../types/employee.types";

type Props = {
  employees: Employee[];
  selectedIds: number[];
  onToggle: (employeeId: number) => void;
  placeholder?: string;
};

export function EmployeeSearchPicker({
  employees,
  selectedIds,
  onToggle,
  placeholder = "Search and type person",
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.fullName.toLowerCase().includes(q) ||
        (e.role || "").toLowerCase().includes(q) ||
        (e.email || "").toLowerCase().includes(q)
    );
  }, [employees, query]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full h-[43px] px-4 pr-10 rounded-[6px] border border-dashed border-[#A00000]/50 text-left text-[16px] text-[#A00000] font-medium bg-white hover:bg-red-50/30 transition-colors"
      >
        + Add Employee
      </button>
      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-white border border-black/15 rounded-[8px] shadow-xl overflow-hidden">
            <div className="flex items-center gap-2 px-3 py-2 border-b border-gray-100">
              <Search className="w-4 h-4 text-gray-400 shrink-0" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={placeholder}
                className="flex-1 text-sm outline-none"
              />
            </div>
            <div className="max-h-[220px] overflow-y-auto">
              {filtered.length === 0 ? (
                <p className="px-4 py-6 text-sm text-gray-400 text-center">No employees found</p>
              ) : (
                filtered.map((e) => {
                  const checked = selectedIds.includes(e.id);
                  return (
                    <label
                      key={e.id}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 cursor-pointer border-b border-gray-50 last:border-0"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggle(e.id)}
                        className="w-4 h-4 accent-[#A00000]"
                      />
                      <EmployeeAvatar
                        name={e.fullName}
                        avatarUrl={e.profileImage}
                        avatarPresetId={e.avatarPresetId}
                        size="sm"
                      />
                      <span className="text-sm text-gray-900 flex-1 truncate">{e.fullName}</span>
                      <span className="text-xs text-gray-400">{e.role}</span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function MemberChip({
  name,
  avatarUrl,
  avatarPresetId,
  onRemove,
}: {
  name: string;
  avatarUrl?: string | null;
  avatarPresetId?: string | null;
  onRemove?: () => void;
}) {
  return (
    <EmployeeHoverCard employee={{ name, avatarUrl, avatarPresetId }}>
      <span className="inline-flex items-center gap-2 h-[40px] pl-1.5 pr-3 rounded-full border border-black/15 bg-white shadow-sm cursor-pointer">
        <EmployeeAvatar name={name} avatarUrl={avatarUrl} avatarPresetId={avatarPresetId} size="sm" />
        <span className="text-[15px] font-medium text-gray-900">{name}</span>
        {onRemove && (
          <button type="button" onClick={(e) => { e.stopPropagation(); onRemove(); }} className="p-0.5 text-gray-400 hover:text-red-600">
            <X className="w-4 h-4" />
          </button>
        )}
      </span>
    </EmployeeHoverCard>
  );
}
