import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Ban, Check, Eye, Search, Trash2, X, MoreHorizontal } from "lucide-react";
import type { Employee } from "../../types/employee.types";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { EmployeeHoverCard } from "./EmployeeHoverCard";
import { EmployeeStatusPill } from "./EmployeeStatusPill";
import { EmployeeRolePills } from "./EmployeeRolePills";
import { AssignedMachinesList } from "../shared/AssignedMachinesList";

function formatRelativeTime(iso?: string | null) {
  if (!iso) return "Never logged in";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "Never logged in";
  const diff = Math.max(0, Date.now() - t);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

interface EmployeeDirectoryTableProps {
  employees: Employee[];
  onBlock: (id: number) => void;
  onUnblock: (id: number) => void;
  onApprove?: (id: number) => void;
  onReject?: (id: number) => void;
  onDelete?: (id: number) => void;
  canManageAccounts?: boolean;
  viewerRole?: string;
}

export const EmployeeDirectoryTable: React.FC<EmployeeDirectoryTableProps> = ({
  employees,
  onBlock,
  onUnblock,
  onApprove,
  onReject,
  onDelete,
  canManageAccounts = true,
  viewerRole,
}) => {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "blocked" | "rejected">(
    "all"
  );
  const [openDropdownId, setOpenDropdownId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const s = search.toLowerCase();
    return employees.filter((e) => {
      if (statusFilter !== "all" && e.approvalStatus !== statusFilter) return false;
      if (!s) return true;
      return [e.fullName, e.email, e.designation, e.role].some((f) => f?.toLowerCase().includes(s));
    });
  }, [employees, search, statusFilter]);

  const pendingCount = employees.filter((e) => e.approvalStatus === "pending").length;
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageItems = filtered.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm">
      <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-gray-100 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-gray-900">Staff accounts</h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">Manage roles, permissions and account status</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex flex-wrap rounded-full border border-gray-200 bg-gray-50 p-0.5 text-xs font-semibold">
            {(
              [
                ["all", "All"],
                ["pending", `Pending${pendingCount ? ` (${pendingCount})` : ""}`],
                ["approved", "Active"],
                ["blocked", "Blocked"],
                ["rejected", "Rejected"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 rounded-full ${statusFilter === key ? "bg-[#A00000] text-white" : "text-gray-600 hover:bg-white"
                  }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Employee ..."
              className="w-full pl-10 pr-4 py-2.5 rounded-full border border-gray-200 bg-gray-50 text-sm focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
            />
          </div>
        </div>
      </div>

      <div className="overflow-x-auto custom-scrollbar">
        <table className="min-w-full">
          <thead>
            <tr className="bg-gray-50 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
              <th className="px-6 py-3">Name</th>
              <th className="px-6 py-3">Email</th>
              <th className="px-6 py-3">Designation</th>
              <th className="px-6 py-3">Role</th>
              <th className="px-6 py-3">Machines</th>
              <th className="px-6 py-3">Status</th>
              <th className="px-6 py-3">Last Active</th>
              <th className="px-6 py-3 w-40">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-6 py-12 text-center text-gray-500">
                  No employees found.
                </td>
              </tr>
            ) : (
              pageItems.map((emp) => (
                <tr key={emp.id} className="hover:bg-gray-50/80">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <EmployeeHoverCard
                        employee={{
                          id: emp.id,
                          name: emp.fullName,
                          jobTitle: emp.designation,
                          department: undefined,
                          status: emp.approvalStatus === "blocked" ? "inactive" : "active",
                          avatarUrl: (emp as any).avatarUrl ?? emp.profileImage,
                          avatarPresetId: (emp as any).avatarPresetId,
                        }}
                      >
                        {(display) => (
                          <div className="flex items-center gap-3">
                            <EmployeeAvatar
                              name={display.name || emp.fullName}
                              avatarUrl={display.avatarUrl}
                              avatarPresetId={display.avatarPresetId}
                              size="sm"
                            />
                            <span className="text-sm font-semibold text-gray-900">{display.name || emp.fullName}</span>
                          </div>
                        )}
                      </EmployeeHoverCard>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">{emp.email}</td>
                  <td className="px-6 py-4 text-sm text-gray-600">{emp.designation || "—"}</td>
                  <td className="px-6 py-4">
                    <EmployeeRolePills
                      role={emp.role}
                      alsoMachinistApprovedAt={emp.alsoMachinistApprovedAt}
                    />
                  </td>
                  <td className="px-6 py-4 max-w-[220px]">
                    {(emp.assignedMachines?.length ?? 0) > 0 ? (
                      <AssignedMachinesList machines={emp.assignedMachines!} compact />
                    ) : emp.role === "machinist" || emp.alsoMachinistApprovedAt ? (
                      <span className="text-sm text-gray-400">None</span>
                    ) : (
                      <span className="text-sm text-gray-300">—</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <EmployeeStatusPill status={emp.approvalStatus} />
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600 whitespace-nowrap">
                    {formatRelativeTime(emp.lastActivityAt)}
                  </td>
                  <td className="px-6 py-4">
                    {(() => {
                      const isEmpDirector = emp.role === "director";
                      const canManageThisEmp = canManageAccounts && (!isEmpDirector || viewerRole === "director");
                      return (
                        <div className="flex items-center gap-2 justify-center relative">
                          <button
                            type="button"
                            title="View / Edit"
                            onClick={() => navigate(`/employees/${emp.id}`)}
                            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canManageThisEmp && (
                            <div className="relative">
                              <button
                                type="button"
                                title="More actions"
                                onClick={() => setOpenDropdownId(openDropdownId === emp.id ? null : emp.id)}
                                onBlur={() => setTimeout(() => setOpenDropdownId(null), 150)}
                                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>
                              {openDropdownId === emp.id && (
                                <div className="absolute right-0 top-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-50 p-1 min-w-[120px] flex flex-col items-stretch">
                                  {emp.approvalStatus === "pending" && onApprove && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => onApprove(emp.id)}
                                        className="flex items-center gap-2 px-3 py-2 text-sm text-emerald-600 hover:bg-emerald-50 rounded-md text-left"
                                      >
                                        <Check className="w-4 h-4" /> Approve
                                      </button>
                                      {onReject && (
                                        <button
                                          type="button"
                                          onClick={() => onReject(emp.id)}
                                          className="flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-md text-left"
                                        >
                                          <X className="w-4 h-4" /> Reject
                                        </button>
                                      )}
                                    </>
                                  )}
                                  {emp.approvalStatus !== "pending" && (
                                    <>
                                      {emp.approvalStatus === "blocked" ? (
                                        <button
                                          type="button"
                                          onClick={() => onUnblock(emp.id)}
                                          className="flex items-center gap-2 px-3 py-2 text-sm text-green-600 hover:bg-green-50 rounded-md text-left"
                                        >
                                          <Ban className="w-4 h-4" /> Unblock
                                        </button>
                                      ) : emp.approvalStatus === "approved" ? (
                                        <button
                                          type="button"
                                          onClick={() => onBlock(emp.id)}
                                          className="flex items-center gap-2 px-3 py-2 text-sm text-[#A00000] hover:bg-red-50 rounded-md text-left"
                                        >
                                          <Ban className="w-4 h-4" /> Block
                                        </button>
                                      ) : emp.approvalStatus === "rejected" && onApprove ? (
                                        <button
                                          type="button"
                                          onClick={() => onApprove(emp.id)}
                                          className="flex items-center gap-2 px-3 py-2 text-sm text-emerald-600 hover:bg-emerald-50 rounded-md text-left"
                                        >
                                          <Check className="w-4 h-4" /> Approve
                                        </button>
                                      ) : null}
                                    </>
                                  )}
                                  {onDelete && (
                                    <button
                                      type="button"
                                      onClick={() => onDelete(emp.id)}
                                      className="flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-md text-left"
                                    >
                                      <Trash2 className="w-4 h-4" /> Delete
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="border-t border-gray-100 px-6 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-sm text-gray-600">
        <span>
          Showing {pageItems.length} of {filtered.length} employee{filtered.length === 1 ? "" : "s"}
        </span>
        <div className="inline-flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPage((prev) => Math.max(prev - 1, 1))}
            disabled={page === 1}
            className="rounded-full border border-gray-200 px-3 py-1 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 hover:bg-gray-50"
          >
            Previous
          </button>
          <span>
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setPage((prev) => Math.min(prev + 1, totalPages))}
            disabled={page === totalPages}
            className="rounded-full border border-gray-200 px-3 py-1 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 hover:bg-gray-50"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
};
