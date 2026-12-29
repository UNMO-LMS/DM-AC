import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  BadgeCheck,
  Boxes,
  Calendar,
  FileSignature,
  LayoutTemplate,
  Loader2,
  Map as MapIcon,
  MessageSquare,
  Package,
  PlugZap,
  Search,
  ShoppingCart,
  User,
  type LucideIcon,
} from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { ToggleSwitch } from "../../components/shared/ToggleSwitch";
import { orgTreeService, type OrgRoleDto } from "../../api/orgTreeService";
import { useCurrentUser } from "../../hooks/useCurrentUser";

type ScreenDto = { key: string; label: string; path: string; module?: string };

const MODULE_META: Record<string, { icon: LucideIcon; order: number }> = {
  Dashboard: { icon: LayoutTemplate, order: 1 },
  Sales: { icon: ShoppingCart, order: 2 },
  Supply: { icon: Package, order: 3 },
  Contract: { icon: FileSignature, order: 4 },
  Jobs: { icon: User, order: 5 },
  Calendar: { icon: Calendar, order: 6 },
  "Quality Control": { icon: BadgeCheck, order: 7 },
  "Items & Inventory": { icon: Boxes, order: 8 },
  People: { icon: User, order: 9 },
  Systems: { icon: PlugZap, order: 10 },
};

export const RoadmapPage: React.FC = () => {
  const { user, loading: userLoading } = useCurrentUser();
  const isDirector = user?.role === "director";

  const [roles, setRoles] = useState<OrgRoleDto[]>([]);
  const [screens, setScreens] = useState<ScreenDto[]>([]);
  const [rules, setRules] = useState<Record<string, number[]>>({});
  const [loading, setLoading] = useState(true);
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [roleList, access] = await Promise.all([
        orgTreeService.listRoles(),
        orgTreeService.getScreenAccess(),
      ]);
      const editable = (roleList || []).filter((r) => !r.isDirectorTier);
      setRoles(editable);
      setScreens(access.screens || []);
      const map: Record<string, number[]> = {};
      for (const r of access.rules || []) map[r.screenKey] = r.allowedRoleIds;
      setRules(map);
      setSelectedRoleId((prev) => {
        if (prev && editable.some((r) => r.id === prev)) return prev;
        return editable[0]?.id ?? null;
      });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load roadmap");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isDirector) void load();
  }, [isDirector, load]);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) || null,
    [roles, selectedRoleId]
  );

  const filteredScreens = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return screens;
    return screens.filter(
      (s) =>
        s.label.toLowerCase().includes(q) ||
        s.path.toLowerCase().includes(q) ||
        (s.module || "").toLowerCase().includes(q) ||
        s.key.toLowerCase().includes(q)
    );
  }, [screens, search]);

  const moduleGroups = useMemo(() => {
    const byModule = new Map<string, ScreenDto[]>();
    for (const s of filteredScreens) {
      const mod = s.module || "Other";
      const list = byModule.get(mod) || [];
      list.push(s);
      byModule.set(mod, list);
    }
    return [...byModule.entries()]
      .map(([label, items]) => ({
        label,
        items,
        icon: MODULE_META[label]?.icon || MessageSquare,
        order: MODULE_META[label]?.order ?? 99,
      }))
      .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
  }, [filteredScreens]);

  const roleHasAccess = (screenKey: string, roleId: number) =>
    (rules[screenKey] || []).includes(roleId);

  const screenHasAnyAccess = (screenKey: string) => (rules[screenKey] || []).length > 0;

  const persistScreen = async (screenKey: string, nextIds: number[]) => {
    setRules((prev) => ({ ...prev, [screenKey]: nextIds }));
    setSavingKey(screenKey);
    try {
      await orgTreeService.updateScreenAccess(screenKey, nextIds);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save");
      await load();
    } finally {
      setSavingKey(null);
    }
  };

  const toggleScreen = async (screenKey: string) => {
    if (!selectedRoleId) return;
    const current = new Set(rules[screenKey] || []);
    if (current.has(selectedRoleId)) current.delete(selectedRoleId);
    else current.add(selectedRoleId);
    await persistScreen(screenKey, [...current]);
    toast.success("Access updated");
  };

  const toggleModule = async (moduleScreens: ScreenDto[], grant: boolean) => {
    if (!selectedRoleId) return;
    setSavingKey(`module:${moduleScreens[0]?.module || "x"}`);
    try {
      await Promise.all(
        moduleScreens.map(async (s) => {
          const set = new Set(rules[s.key] || []);
          if (grant) set.add(selectedRoleId);
          else set.delete(selectedRoleId);
          const next = [...set];
          setRules((prev) => ({ ...prev, [s.key]: next }));
          await orgTreeService.updateScreenAccess(s.key, next);
        })
      );
      toast.success(grant ? "Module granted" : "Module revoked");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update module");
      await load();
    } finally {
      setSavingKey(null);
    }
  };

  if (userLoading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-[#A00000]" />
        </div>
      </DashboardLayout>
    );
  }

  if (!isDirector) {
    return <Navigate to="/" replace />;
  }

  return (
    <DashboardLayout hideHeader>
      <div className="p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto space-y-5">
        <TagGatedSection entityType="director_roadmap" sectionKey="roadmap_items">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <MapIcon className="w-6 h-6 text-[#A00000]" />
            Director Roadmap
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Pick a role, then choose which screens it can open. Screens with no roles stay denied
            (fail closed). This page is always available to Directors.
          </p>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-[#A00000]" />
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row gap-6">
            {/* Left: role list — scales to any number of roles */}
            <aside className="w-full lg:w-64 shrink-0">
              <h3 className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-3">
                Roles ({roles.length})
              </h3>
              <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-2 space-y-1 max-h-[70vh] overflow-y-auto">
                {roles.length === 0 ? (
                  <p className="text-sm text-gray-500 px-3 py-4">No editable roles yet.</p>
                ) : (
                  roles.map((role) => {
                    const active = selectedRoleId === role.id;
                    const grantedCount = screens.filter((s) => roleHasAccess(s.key, role.id)).length;
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => setSelectedRoleId(role.id)}
                        className={`w-full text-left px-3 py-2.5 rounded-[10px] text-sm transition-colors ${
                          active
                            ? "bg-[#A00000] text-white"
                            : "text-gray-800 hover:bg-gray-50"
                        }`}
                      >
                        <span className="font-semibold block truncate">{role.name}</span>
                        <span className={`text-[11px] ${active ? "text-white/80" : "text-gray-400"}`}>
                          {grantedCount} of {screens.length} screens
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Right: screens for selected role */}
            <div className="flex-1 min-w-0 space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-[12px] px-4 py-3 text-sm text-amber-800">
                <p className="font-semibold mb-0.5">Fail closed · Machinist Portal excluded</p>
                <p className="text-amber-700/90">
                  Screens with no rule stay denied by default. The Machinist Portal is a separate
                  authentication flow (own token and routes) and is not managed here — grant or
                  revoke machinist access from an employee&apos;s profile /{" "}
                  <Link to="/employees" className="underline font-semibold hover:text-amber-900">
                    Employees
                  </Link>
                  .
                </p>
              </div>

              {selectedRole ? (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-gray-900">{selectedRole.name}</h2>
                      <p className="text-xs text-gray-500">
                        Toggle screens this job title can open in the main app.
                      </p>
                    </div>
                    <div className="relative w-full sm:w-72">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search screens…"
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#A00000]/30 focus:border-[#A00000]"
                      />
                    </div>
                  </div>

                  {moduleGroups.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-dashed border-gray-200 px-5 py-10 text-center text-sm text-gray-500">
                      No screens match “{search}”.
                    </div>
                  ) : (
                    moduleGroups.map((group) => {
                      const Icon = group.icon;
                      const allOn = group.items.every((s) =>
                        roleHasAccess(s.key, selectedRole.id)
                      );
                      const someOn = group.items.some((s) =>
                        roleHasAccess(s.key, selectedRole.id)
                      );
                      const isCollapsed = collapsed[group.label];
                      const moduleSaving = savingKey === `module:${group.label}`;

                      return (
                        <section key={group.label} className="space-y-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() =>
                                setCollapsed((prev) => ({
                                  ...prev,
                                  [group.label]: !prev[group.label],
                                }))
                              }
                              className="flex items-center gap-2 text-left min-w-0"
                            >
                              <Icon size={16} className="text-gray-400 shrink-0" />
                              <h4 className="font-semibold text-sm text-gray-800">{group.label}</h4>
                              <span className="text-[11px] text-gray-400">
                                ({group.items.length})
                              </span>
                            </button>
                            <div className="ml-auto flex items-center gap-2">
                              <span className="text-[11px] text-gray-500 hidden sm:inline">
                                {allOn ? "All on" : someOn ? "Partial" : "All off"}
                              </span>
                              <button
                                type="button"
                                disabled={moduleSaving || !selectedRoleId}
                                onClick={() => void toggleModule(group.items, !allOn)}
                                className="text-[11px] font-semibold text-[#A00000] hover:underline disabled:opacity-50"
                              >
                                {allOn ? "Revoke module" : "Grant all in module"}
                              </button>
                            </div>
                          </div>

                          {!isCollapsed ? (
                            <div className="bg-white rounded-[16px] border border-gray-200 divide-y divide-gray-100 shadow-sm overflow-hidden">
                              {group.items.map((screen) => {
                                const allowed = roleHasAccess(screen.key, selectedRole.id);
                                const orphan = !screenHasAnyAccess(screen.key);
                                const busy = savingKey === screen.key;
                                return (
                                  <div
                                    key={screen.key}
                                    className={`flex justify-between items-center gap-3 px-4 py-3 ${
                                      busy ? "bg-amber-50/50" : ""
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <p className="text-sm font-medium text-gray-900">
                                          {screen.label}
                                        </p>
                                        {orphan ? (
                                          <span
                                            className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-red-700 bg-red-50 border border-red-100 px-1.5 py-0.5 rounded"
                                            title="No roles currently have access (fail closed)"
                                          >
                                            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                            No access configured
                                          </span>
                                        ) : null}
                                      </div>
                                      <p className="text-xs text-gray-400 truncate">{screen.path}</p>
                                    </div>
                                    <ToggleSwitch
                                      checked={allowed}
                                      disabled={busy || moduleSaving}
                                      label={`${allowed ? "Revoke" : "Grant"} ${screen.label} for ${selectedRole.name}`}
                                      onChange={() => void toggleScreen(screen.key)}
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          ) : null}
                        </section>
                      );
                    })
                  )}
                </>
              ) : (
                <div className="bg-white rounded-2xl border border-gray-200 px-5 py-10 text-center text-sm text-gray-500">
                  Select a role on the left to manage its screens.
                </div>
              )}
            </div>
          </div>
        )}
        </TagGatedSection>
      </div>
    </DashboardLayout>
  );
};
