import React from "react";
import { X, History } from "lucide-react";
import { formatAccessRoles } from "../../types/employee.types";

export interface EmployeeRoleHistoryRow {
    id: number;
    userId: number;
    userName: string;
    oldRole?: string | null;
    newRole: string;
    changedByUserId?: number | null;
    changedByName?: string | null;
    changedAt?: string | null;
}

interface EmployeeRoleHistoryModalProps {
    open: boolean;
    onClose: () => void;
    records: EmployeeRoleHistoryRow[];
    loading?: boolean;
}

function formatHistoryTimestamp(value?: string | null): string {
    if (!value) return "Unknown time";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Unknown time";

    return date.toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

export const EmployeeRoleHistoryModal: React.FC<EmployeeRoleHistoryModalProps> = ({
    open,
    onClose,
    records,
    loading = false,
}) => {
    if (!open) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/35 p-4">
            <div className="w-full max-w-3xl max-h-[80vh] overflow-hidden rounded-2xl bg-white shadow-2xl border border-gray-200">
                <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
                    <div className="flex items-center gap-2">
                        <div className="h-9 w-9 rounded-full bg-[#FDF4F6] flex items-center justify-center text-[#A00000]">
                            <History className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-gray-900">Role History</h3>
                            <p className="text-xs text-gray-500">All recorded role changes across employees</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 rounded-full hover:bg-gray-100 text-gray-500"
                        aria-label="Close role history"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="max-h-[calc(80vh-80px)] overflow-y-auto p-5">
                    {loading ? (
                        <div className="flex items-center justify-center py-12 text-sm text-gray-500">Loading role history…</div>
                    ) : records.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500">
                            No role changes have been recorded yet.
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {records.map((entry) => (
                                <div key={entry.id} className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                                    <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                                        <div>
                                            <div className="text-sm font-semibold text-gray-900">{entry.userName}</div>
                                            <div className="text-xs text-gray-500">
                                                {formatAccessRoles(entry.oldRole, null)} → {formatAccessRoles(entry.newRole, null)}
                                            </div>
                                        </div>
                                        <div className="text-xs text-gray-500">{formatHistoryTimestamp(entry.changedAt)}</div>
                                    </div>
                                    <div className="mt-2 text-xs text-gray-600">
                                        Changed by <span className="font-semibold text-gray-900">{entry.changedByName || "System"}</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
