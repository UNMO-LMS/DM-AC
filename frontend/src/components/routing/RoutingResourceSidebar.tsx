import React, { useMemo, useState } from "react";
import { Clock, Hourglass, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { formatItemCurrency, machineDetailUrl } from "../../lib/itemDetailUtils";
import { EntityAvatar } from "../shared/EntityAvatar";
import { VendorAvatar } from "../shared/VendorAvatar";
import { SlowBorderBeam } from "../ui/slow-border-beam";

export type RoutingSidebarTab = "Machines" | "Processes" | "Subcontractors";

export type RoutingDragPayload =
  | {
      kind: "machine" | "process";
      id: number;
      name: string;
      setupTimeMinutes: number;
      runtimePerUnitMinutes: number;
      hourlyCost?: number;
    }
  | {
      kind: "category";
      id: number;
      name: string;
    }
  | {
      kind: "subcontractor";
      id: number;
      name: string;
      vendorId?: number;
      machineType?: string;
    };

interface MachineLike {
  id: number;
  name?: string;
  category?: string | null;
  setupTimeMinutes?: number | null;
  hourlyCost?: number | null;
  imageUrl?: string | null;
}

interface VendorLike {
  id: number;
  vendorName?: string;
  name?: string;
  profilePicture?: string | null;
  vendorTags?: { id: number; label: string; color: string }[];
}

interface Props {
  machines: MachineLike[];
  vendors: VendorLike[];
  onPick?: (payload: RoutingDragPayload) => void;
  className?: string;
}

const TABS: RoutingSidebarTab[] = ["Machines", "Processes", "Subcontractors"];

export const ROUTING_DND_MIME = "application/x-mrp-routing-resource";

export function setRoutingDragData(e: React.DragEvent, payload: RoutingDragPayload) {
  e.dataTransfer.setData(ROUTING_DND_MIME, JSON.stringify(payload));
  e.dataTransfer.effectAllowed = "copy";
}

export function readRoutingDragData(e: React.DragEvent): RoutingDragPayload | null {
  try {
    const raw = e.dataTransfer.getData(ROUTING_DND_MIME);
    if (!raw) return null;
    return JSON.parse(raw) as RoutingDragPayload;
  } catch {
    return null;
  }
}

export const RoutingResourceSidebar: React.FC<Props> = ({
  machines,
  vendors,
  onPick,
  className = "",
}) => {
  const [tab, setTab] = useState<RoutingSidebarTab>("Machines");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const filteredMachines = useMemo(
    () =>
      machines.filter(
        (m) =>
          m.category !== "process" &&
          m.category !== "subcontractor" &&
          (!q || (m.name || "").toLowerCase().includes(q))
      ),
    [machines, q]
  );

  const filteredProcesses = useMemo(
    () =>
      machines.filter(
        (m) => m.category === "process" && (!q || (m.name || "").toLowerCase().includes(q))
      ),
    [machines, q]
  );

  const filteredVendors = useMemo(
    () =>
      vendors.filter((v) => {
        const name = v.vendorName || v.name || "";
        const tagMatch = v.vendorTags?.some(t => t.label.toLowerCase().includes(q));
        return !q || name.toLowerCase().includes(q) || tagMatch;
      }),
    [vendors, q]
  );

  const filteredSubcontractorMachines = useMemo(
    () =>
      machines.filter(
        (m) =>
          m.category === "subcontractor" &&
          (!q || (m.name || "").toLowerCase().includes(q))
      ),
    [machines, q]
  );

  return (
    <div
      className={`w-full lg:w-[300px] shrink-0 bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex flex-col gap-4 ${className}`}
    >
      <div className="flex rounded-xl bg-gray-100 p-1 gap-1">
        {TABS.map((t) => {
          const active = tab === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`flex-1 px-2 py-2 text-[11px] font-semibold rounded-lg transition-colors ${
                active
                  ? "bg-[#A00000] text-white shadow-sm"
                  : "bg-transparent text-gray-600 hover:text-gray-900"
              }`}
            >
              {t}
            </button>
          );
        })}
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Search..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full h-10 pl-9 pr-3 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]/20 outline-none"
        />
      </div>

      <p className="text-[11px] text-gray-500 leading-snug">
        Drag into the operations list, or click to add.
      </p>

      <div className="flex flex-col gap-2.5 overflow-y-auto max-h-[560px] pr-0.5">
        {tab === "Machines" &&
          (filteredMachines.length ? (
            filteredMachines.map((m) => {
              const payload: RoutingDragPayload = {
                kind: "machine",
                id: m.id,
                name: m.name || "Machine",
                setupTimeMinutes: Number(m.setupTimeMinutes ?? 0),
                runtimePerUnitMinutes: 0,
                hourlyCost: Number(m.hourlyCost ?? 0),
              };
              return (
                <div key={m.id} className="flex items-stretch gap-1.5">
                  <button
                    type="button"
                    draggable
                    onDragStart={(e) => setRoutingDragData(e, payload)}
                    onClick={() => onPick?.(payload)}
                    className="relative flex flex-1 items-center gap-3 p-3 bg-white border border-gray-200 rounded-xl hover:border-[#A00000]/50 hover:shadow-sm transition-all text-left cursor-grab active:cursor-grabbing min-w-0"
                  >
                    <SlowBorderBeam name={m.name || ""} compact />
                    <EntityAvatar
                      imageUrl={m.imageUrl}
                      name={m.name || "Machine"}
                      size="sm"
                      shape="rounded-square"
                      accentColor="#475569"
                    />
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-[#1F192F] truncate">{m.name}</h4>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-gray-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          Setup: {Number(m.setupTimeMinutes ?? 0)}m
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Hourglass className="w-3 h-3" />
                          Runtime: 0m/unit
                        </span>
                      </div>
                    </div>
                  </button>
                  <Link
                    to={machineDetailUrl(m.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open machine Cost Calculator"
                    className="shrink-0 w-10 self-stretch flex items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-500 hover:text-[#A00000] hover:border-[#A00000] transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </Link>
                </div>
              );
            })
          ) : (
            <p className="text-sm text-gray-500 text-center py-6">No machines found</p>
          ))}

        {tab === "Processes" &&
          (filteredProcesses.length ? (
            filteredProcesses.map((m) => {
              const payload: RoutingDragPayload = {
                kind: "process",
                id: m.id,
                name: m.name || "Process",
                setupTimeMinutes: Number(m.setupTimeMinutes ?? 0),
                runtimePerUnitMinutes: 0,
                hourlyCost: Number(m.hourlyCost ?? 0),
              };
              return (
                <button
                  key={m.id}
                  type="button"
                  draggable
                  onDragStart={(e) => setRoutingDragData(e, payload)}
                  onClick={() => onPick?.(payload)}
                  className="relative flex items-center gap-3 p-3 bg-white border border-gray-200 rounded-xl hover:border-[#A00000]/50 hover:shadow-sm transition-all text-left cursor-grab active:cursor-grabbing"
                >
                  <SlowBorderBeam name={m.name || ""} compact />
                  <EntityAvatar
                    imageUrl={m.imageUrl}
                    name={m.name || "Process"}
                    size="sm"
                    shape="rounded-square"
                    accentColor="#475569"
                  />
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-[#1F192F] truncate">{m.name}</h4>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-gray-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        Setup: {Number(m.setupTimeMinutes ?? 0)}m
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Hourglass className="w-3 h-3" />
                        Runtime: 0m/unit
                      </span>
                    </div>
                  </div>
                </button>
              );
            })
          ) : (
            <p className="text-sm text-gray-500 text-center py-6">No processes found</p>
          ))}

        {tab === "Subcontractors" &&
          (filteredVendors.length || filteredSubcontractorMachines.length ? (
            <>
              {filteredSubcontractorMachines.map((m) => {
                const payload: RoutingDragPayload = {
                  kind: "subcontractor",
                  id: m.id,
                  name: m.name || "Subcontractor",
                  machineType: m.name,
                };
                return (
                  <button
                    key={`mac-${m.id}`}
                    type="button"
                    draggable
                    onDragStart={(e) => setRoutingDragData(e, payload)}
                    onClick={() => onPick?.(payload)}
                    className="relative flex items-center gap-3 p-3 bg-white border border-gray-200 rounded-xl hover:border-[#A00000]/50 hover:shadow-sm transition-all text-left cursor-grab active:cursor-grabbing min-w-0"
                  >
                    <SlowBorderBeam name={m.name || ""} compact />
                    <EntityAvatar
                      imageUrl={m.imageUrl}
                      name={m.name || "Machine"}
                      size="sm"
                      shape="rounded-square"
                      accentColor="#475569"
                    />
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-[#1F192F] truncate">{m.name}</h4>
                      <p className="text-[11px] text-gray-500 mt-1">Subcontractor Machine</p>
                    </div>
                  </button>
                );
              })}
              {filteredVendors.map((v) => {
                const name = v.vendorName || v.name || `Vendor #${v.id}`;
                const payload: RoutingDragPayload = {
                  kind: "subcontractor",
                  id: v.id,
                  name,
                  vendorId: v.id,
                };
                return (
                  <button
                    key={`ven-${v.id}`}
                    type="button"
                    draggable
                    onDragStart={(e) => setRoutingDragData(e, payload)}
                    onClick={() => onPick?.(payload)}
                    className="relative flex items-center gap-3 p-3 bg-white border border-gray-200 rounded-xl hover:border-[#A00000]/50 hover:shadow-sm transition-all text-left cursor-grab active:cursor-grabbing min-w-0"
                  >
                    <SlowBorderBeam name={name} compact />
                    <VendorAvatar logoUrl={v.profilePicture} name={name} size="sm" />
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-[#1F192F] truncate">{name}</h4>
                      <p className="text-[11px] text-gray-500 mt-1">Subcontractor Vendor</p>
                      {v.vendorTags && v.vendorTags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {v.vendorTags.map((tag) => (
                            <span
                              key={tag.id}
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold text-white shadow-sm"
                              style={{ backgroundColor: tag.color || "#A00000" }}
                            >
                              {tag.label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </>
          ) : (
            <p className="text-sm text-gray-500 text-center py-6">No subcontractors found</p>
          ))}
      </div>

      {tab === "Machines" && filteredMachines.some((m) => Number(m.hourlyCost ?? 0) > 0) && (
        <p className="text-[10px] text-gray-400 leading-snug">
          Rates from Cost Calculator · {formatItemCurrency(
            Math.max(...filteredMachines.map((m) => Number(m.hourlyCost ?? 0)))
          )}
          /hr peak shown machines
        </p>
      )}
    </div>
  );
};
