import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, Loader2, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import toast from "react-hot-toast";
import machineSetupIcon from "../../assets/setup/machine-setup.svg";
import {
  machineWorkCategoryService,
  type MachineWorkCategory,
  type MachineWorkCategoryMachine,
} from "../../api/machineWorkCategoryService";
import { EntityAvatar } from "../../components/shared/EntityAvatar";
import { getColorForEntity } from "../../lib/entityColor";

function MachineSetupCard({
  machine,
  categories,
  selectedCategoryId,
  onAssign,
  busy,
}: {
  machine: MachineWorkCategoryMachine;
  categories: MachineWorkCategory[];
  selectedCategoryId: number | "none";
  onAssign: (machineId: number, categoryId: number | null) => void;
  busy: boolean;
}) {
  const accent = getColorForEntity(machine.id);
  const hourly = Number(machine.hourlyCost || 0);

  return (
    <article className="flex min-h-[232px] flex-col justify-between gap-4 rounded-[12px] border border-[#E2E8F0] bg-white p-5">
      <div className="flex gap-3 items-start">
        <EntityAvatar
          name={machine.name}
          imageUrl={machine.imageUrl || undefined}
          size="sm"
          shape="rounded-square"
          accentColor={accent}
          className="shrink-0"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h4 className="font-[Poppins,Inter,sans-serif] text-[16px] font-bold leading-5 text-[#0F172A] truncate">
                {machine.name}
              </h4>
              <p className="font-[Poppins,Inter,sans-serif] text-xs text-[#64748B] truncate mt-0.5">{machine.code}</p>
            </div>
            <div className="text-right shrink-0 leading-none">
              <p
                className="font-[Poppins,Inter,sans-serif] text-sm font-bold tabular-nums"
                style={{ color: accent }}
              >
                £{hourly.toFixed(2)}
              </p>
              <p className="font-[Poppins,Inter,sans-serif] text-[10px] text-[#94a3b8] mt-1">/hr</p>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-[6px] border border-[#F1F5F9] bg-[#F8FAFC]/70 p-[10px] min-h-[61px]">
        {machine.description ? (
          <p className="font-[Poppins,Inter,sans-serif] text-[12px] font-normal italic leading-[19.5px] text-[#475569] line-clamp-2">
            {machine.description}
          </p>
        ) : (
          <p className="font-[Poppins,Inter,sans-serif] text-[12px] font-normal italic leading-[19.5px] text-[#94a3b8]">
            No description
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor={`machine-category-${machine.id}`}
          className="block font-[Poppins,Inter,sans-serif] text-[11px] font-semibold uppercase leading-[16.5px] tracking-[0.55px] text-[#64748B] mb-1.5"
        >
          Assigned category
        </label>
        <div className="relative">
          <select
            id={`machine-category-${machine.id}`}
            className="h-[34px] w-full appearance-none rounded-lg border border-[#CBD5E1] bg-white py-2 pl-3 pr-8 font-[Poppins,Inter,sans-serif] text-[12px] font-medium leading-4 text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#A00000]/15 focus:border-[#A00000]/30 disabled:opacity-60"
            disabled={busy}
            value={selectedCategoryId === "none" ? "" : String(selectedCategoryId)}
            onChange={(e) => {
              const v = e.target.value;
              onAssign(machine.id, v ? Number(v) : null);
            }}
          >
            <option value="">No Work Category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94a3b8]"
            aria-hidden
          />
        </div>
      </div>
    </article>
  );
}

export const MachineSetupPanel: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<MachineWorkCategory[]>([]);
  const [unassigned, setUnassigned] = useState<MachineWorkCategoryMachine[]>([]);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [assignBusyId, setAssignBusyId] = useState<number | null>(null);
  const [machineSearch, setMachineSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [expandedCategories, setExpandedCategories] = useState<Set<number>>(new Set());

  const toggleCategoryExpanded = (categoryId: number) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) next.delete(categoryId);
      else next.add(categoryId);
      return next;
    });
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await machineWorkCategoryService.list();
      setCategories(data.categories || []);
      setUnassigned(data.unassignedMachines || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load machine categories");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const allMachines = useMemo(() => {
    const merged = [...unassigned, ...categories.flatMap((c) => c.machines)];
    const byId = new Map<number, MachineWorkCategoryMachine>();
    for (const m of merged) {
      if (!byId.has(m.id)) byId.set(m.id, m);
    }
    return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [unassigned, categories]);

  const filteredMachines = useMemo(() => {
    const q = machineSearch.trim().toLowerCase();
    return allMachines.filter((m) => {
      if (categoryFilter === "none") {
        if (m.workCategoryId != null) return false;
      } else if (categoryFilter !== "all") {
        if (String(m.workCategoryId ?? "") !== categoryFilter) return false;
      }
      if (!q) return true;
      const hay = `${m.name} ${m.code} ${m.description ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [allMachines, machineSearch, categoryFilter]);

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    try {
      await machineWorkCategoryService.create(name);
      setNewName("");
      toast.success("Category created");
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not create category");
    } finally {
      setCreating(false);
    }
  };

  const handleRename = async (id: number) => {
    const name = renameValue.trim();
    if (!name) return;
    try {
      await machineWorkCategoryService.rename(id, name);
      setRenamingId(null);
      toast.success("Category renamed");
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not rename");
    }
  };

  const handleDelete = async (cat: MachineWorkCategory) => {
    if (cat.routingOperationCount > 0) {
      toast.error(
        `Cannot delete — ${cat.routingOperationCount} routing operation(s) use "${cat.name}".`
      );
      return;
    }
    if (!window.confirm(`Delete category "${cat.name}"? Machines will be unassigned from it.`)) return;
    try {
      await machineWorkCategoryService.remove(cat.id);
      toast.success("Category deleted");
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not delete category");
    }
  };

  const handleAssign = async (machineId: number, categoryId: number | null) => {
    setAssignBusyId(machineId);
    try {
      const res = await machineWorkCategoryService.assignMachine(machineId, categoryId);
      if (res.warnings?.length) {
        for (const w of res.warnings) toast(w, { icon: "⚠️", duration: 6000 });
      } else {
        toast.success("Machine updated");
      }
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not update machine");
    } finally {
      setAssignBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-[#A00000]" />
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#e2e8f0] bg-white shadow-sm overflow-hidden">
      <div className="p-6 lg:p-7 space-y-6">
        {/* Machine work categories — header + divider */}
        <div className="pb-6 border-b border-[#E2E8F0]">
          <h2 className="font-[Poppins,Inter,sans-serif] text-[18px] font-bold leading-7 tracking-[-0.45px] text-[#0F172A] flex items-center gap-2">
            <img src={machineSetupIcon} alt="" className="w-5 h-5 shrink-0" aria-hidden />
            Machine work categories
          </h2>
          <p className="font-[Poppins,Inter,sans-serif] text-[14px] font-normal leading-5 text-[#64748B] mt-2 max-w-4xl">
            Group shop machines (e.g. sliding-head lathes) for automatic assignment. Categories are never
            created automatically — add them here and assign machines manually.
          </p>
        </div>

        {/* New category — full width input + button */}
        <div>
          <label
            htmlFor="new-machine-category"
            className="block font-[Poppins,Inter,sans-serif] text-[12px] font-bold uppercase leading-4 tracking-[0.6px] text-[#2B2B2B] mb-2"
          >
            New category
          </label>
          <div className="flex flex-col sm:flex-row gap-2 w-full">
            <input
              id="new-machine-category"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Sliding Head"
              className="h-[42px] flex-1 min-w-0 rounded-lg border border-[#CBD5E1] bg-white px-[14px] py-[11px] font-[Poppins,Inter,sans-serif] text-[14px] text-[#0F172A] placeholder:text-[#94a3b8] focus:outline-none focus:ring-2 focus:ring-[#A00000]/15"
              onKeyDown={(e) => e.key === "Enter" && void handleCreate()}
            />
            <button
              type="button"
              disabled={creating || !newName.trim()}
              onClick={() => void handleCreate()}
              className="inline-flex h-[42px] min-w-[161px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#A00000] px-5 text-white shadow-[0_1px_2px_0_rgba(0,0,0,0.05)] hover:bg-[#800000] disabled:opacity-50 font-[Poppins,Inter,sans-serif] text-[14px] font-semibold leading-5"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Add category
            </button>
          </div>
        </div>

        {/* Active shop categories */}
        <div>
          <p className="font-[Inter,Poppins,sans-serif] text-[12px] font-semibold uppercase leading-4 tracking-[0.6px] text-[#64748B] mb-2">
            Active shop categories
          </p>
          <div className="min-h-[109px] rounded-2xl border border-[#D5DDE7] bg-[#FBFCFD] p-4">
            {categories.length === 0 ? (
              <div className="flex min-h-[77px] items-center justify-center text-center px-4">
                <p className="font-[Inter,Poppins,sans-serif] text-xs font-medium uppercase tracking-wide text-[#94a3b8] max-w-md">
                  No categories yet. Create one above, then assign machines from the list below.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#E2E8F0]">
                {categories.map((cat) => {
                  const expanded = expandedCategories.has(cat.id);
                  return (
                    <li key={cat.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-start gap-1">
                          <button
                            type="button"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-white hover:text-[#0F172A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A00000]/25"
                            onClick={() => toggleCategoryExpanded(cat.id)}
                            aria-expanded={expanded}
                            aria-label={`${expanded ? "Collapse" : "Expand"} ${cat.name}`}
                          >
                            <ChevronDown
                              className={`h-5 w-5 transition-transform duration-200 ${
                                expanded ? "rotate-0" : "-rotate-90"
                              }`}
                              aria-hidden
                            />
                          </button>
                          <button
                            type="button"
                            className="min-w-0 flex-1 rounded-lg py-1 pl-0.5 pr-2 text-left hover:bg-white/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A00000]/25"
                            onClick={() => toggleCategoryExpanded(cat.id)}
                            aria-expanded={expanded}
                          >
                            {renamingId === cat.id ? (
                              <span className="block text-sm font-semibold text-[#0F172A]">{cat.name}</span>
                            ) : (
                              <>
                                <p className="font-[Poppins,Inter,sans-serif] text-sm font-semibold text-[#0F172A] truncate">
                                  {cat.name}
                                </p>
                                <p className="font-[Inter,Poppins,sans-serif] text-[11px] text-[#64748B]">
                                  {cat.machineCount} machine{cat.machineCount === 1 ? "" : "s"}
                                  {cat.routingOperationCount > 0
                                    ? ` · ${cat.routingOperationCount} routing op(s)`
                                    : ""}
                                </p>
                              </>
                            )}
                          </button>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {renamingId === cat.id ? (
                            <button
                              type="button"
                              className="text-xs font-semibold text-[#A00000] px-2 py-1"
                              onClick={() => void handleRename(cat.id)}
                            >
                              Save
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="p-2 rounded-lg hover:bg-white text-[#64748b]"
                              title="Rename"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRenamingId(cat.id);
                                setRenameValue(cat.name);
                              }}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            className="p-2 rounded-lg hover:bg-white text-red-600 disabled:opacity-40"
                            title="Delete category"
                            disabled={cat.routingOperationCount > 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDelete(cat);
                            }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {renamingId === cat.id && (
                        <div className="mt-2 ml-[2.25rem] pl-1" onClick={(e) => e.stopPropagation()}>
                          <input
                            className="w-full max-w-md border border-[#CBD5E1] rounded-lg px-2 py-1.5 text-sm font-semibold"
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void handleRename(cat.id);
                              if (e.key === "Escape") setRenamingId(null);
                            }}
                            autoFocus
                          />
                        </div>
                      )}

                      {cat.routingOperationCount > 0 && cat.machineCount === 0 && (
                        <p className="text-[10px] text-amber-800 mt-2 ml-[2.25rem] flex items-start gap-1">
                          <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                          No machines assigned — routing ops may stay unassigned.
                        </p>
                      )}

                      {expanded && (
                        <div className="mt-3 ml-[2.25rem] border-l-2 border-[#E2E8F0] pl-4">
                          {cat.machines.length === 0 ? (
                            <p className="font-[Inter,Poppins,sans-serif] text-xs text-[#94a3b8] italic py-1">
                              No machines in this category yet. Assign machines in the shop list below.
                            </p>
                          ) : (
                            <ul className="space-y-2">
                              {cat.machines.map((m) => {
                                const accent = getColorForEntity(m.id);
                                return (
                                  <li
                                    key={m.id}
                                    className="flex items-center gap-2.5 rounded-lg bg-white/90 border border-[#E2E8F0] px-2.5 py-2"
                                  >
                                    <EntityAvatar
                                      name={m.name}
                                      imageUrl={m.imageUrl || undefined}
                                      size="xs"
                                      shape="rounded-square"
                                      accentColor={accent}
                                    />
                                    <div className="min-w-0 flex-1">
                                      <p className="font-[Poppins,Inter,sans-serif] text-[13px] font-semibold text-[#0F172A] truncate">
                                        {m.name}
                                      </p>
                                      <p className="font-[Inter,Poppins,sans-serif] text-[11px] text-[#64748B] truncate">
                                        {m.code}
                                      </p>
                                    </div>
                                    <span
                                      className="font-[Poppins,Inter,sans-serif] text-xs font-bold tabular-nums shrink-0 hidden sm:inline"
                                      style={{ color: accent }}
                                    >
                                      £{Number(m.hourlyCost || 0).toFixed(2)}/hr
                                    </span>
                                    <button
                                      type="button"
                                      title="Remove from this category"
                                      aria-label={`Remove ${m.name} from ${cat.name}`}
                                      disabled={assignBusyId === m.id}
                                      onClick={() => void handleAssign(m.id, null)}
                                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-red-50 hover:text-[#A00000] disabled:opacity-50"
                                    >
                                      {assignBusyId === m.id ? (
                                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
                                      ) : (
                                        <X className="w-4 h-4" aria-hidden />
                                      )}
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Shop machines */}
        <div className="pt-2">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between rounded-[12px] border border-[#E5EAF1] bg-[#FCFCFC] py-[13px] px-[26px] mb-5">
            <div className="min-w-0 flex-1 pr-0 lg:pr-6">
              <h3 className="font-[Poppins,Inter,sans-serif] text-[20px] font-bold leading-7 tracking-[-0.5px] text-[#0F172A]">
                SHOP MACHINES ({allMachines.length})
              </h3>
              <p className="font-[Inter,Poppins,sans-serif] text-[14px] font-normal leading-5 text-[#64748B] mt-1">
                Only machines with scheduling type &quot;machine&quot; appear here. Process and subcontractor
                resources are excluded.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 sm:items-center w-full lg:w-auto lg:max-w-2xl shrink-0">
              <div className="relative flex-1 min-w-[200px] sm:max-w-[320px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94a3b8]" aria-hidden />
                <input
                  type="search"
                  value={machineSearch}
                  onChange={(e) => setMachineSearch(e.target.value)}
                  placeholder="Search machine, code, spec…"
                  className="h-[34px] w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 font-[Poppins,Inter,sans-serif] text-[12px] font-medium leading-4 text-[#1E293B] placeholder:text-[#94a3b8] focus:outline-none focus:ring-2 focus:ring-[#A00000]/15"
                />
              </div>
              <div className="relative sm:w-[220px] shrink-0">
                <label htmlFor="shop-category-filter" className="sr-only">
                  Filter by category
                </label>
                <select
                  id="shop-category-filter"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="h-[34px] w-full appearance-none rounded-lg border border-[#CBD5E1] bg-white py-2 pl-3 pr-8 font-[Poppins,Inter,sans-serif] text-[12px] font-medium leading-4 text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#A00000]/15"
                >
                  <option value="all">Category: All Categories</option>
                  <option value="none">Category: Unassigned</option>
                  {categories.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      Category: {c.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94a3b8]"
                  aria-hidden
                />
              </div>
            </div>
          </div>

          {filteredMachines.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#cbd5e1] bg-[#f8fafc] py-12 text-center text-sm text-[#64748b]">
              No machines match your search or filter.
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filteredMachines.map((m) => (
                <MachineSetupCard
                  key={m.id}
                  machine={m}
                  categories={categories}
                  selectedCategoryId={m.workCategoryId ?? "none"}
                  onAssign={handleAssign}
                  busy={assignBusyId === m.id}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
