import React from "react";
import { X, Trash2, CheckCircle, XCircle } from "lucide-react";

export interface PendingDeletionUser {
    id: number;
    fullName: string;
    email: string;
    deletionRequestedByName: string;
    deletionRequestedAt: string;
}

interface EmployeePendingDeletionsModalProps {
    open: boolean;
    onClose: () => void;
    records: PendingDeletionUser[];
    loading?: boolean;
    onApprove: (id: number) => void;
    onReject: (id: number) => void;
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

export const EmployeePendingDeletionsModal: React.FC<EmployeePendingDeletionsModalProps> = ({
    open,
    onClose,
    records,
    loading = false,
    onApprove,
    onReject,
}) => {
    if (!open) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/35 p-4">
            <div className="w-full max-w-3xl max-h-[80vh] overflow-hidden rounded-2xl bg-white shadow-2xl border border-gray-200">
                <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
                    <div className="flex items-center gap-2">
                        <div className="h-9 w-9 rounded-full bg-[#FDF4F6] flex items-center justify-center text-[#A00000]">
                            <Trash2 className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-gray-900">Pending Deletions</h3>
                            <p className="text-xs text-gray-500">Employees pending director approval for permanent deletion</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 rounded-full hover:bg-gray-100 text-gray-500"
                        aria-label="Close pending deletions"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="max-h-[calc(80vh-80px)] overflow-y-auto p-5">
                    {loading ? (
                        <div className="flex items-center justify-center py-12 text-sm text-gray-500">Loading pending deletions…</div>
                    ) : records.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500">
                            No employees are currently pending deletion.
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {records.map((entry) => (
                                <div key={entry.id} className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                                    <div>
                                        <div className="text-sm font-bold text-gray-900">{entry.fullName}</div>
                                        <div className="text-xs text-gray-500 mb-2">{entry.email}</div>
                                        <div className="text-xs text-gray-600">
                                            Deletion requested by <span className="font-semibold text-gray-900">{entry.deletionRequestedByName}</span>
                                            {" "}on {formatHistoryTimestamp(entry.deletionRequestedAt)}
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => onReject(entry.id)}
                                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
                                        >
                                            <XCircle className="w-3.5 h-3.5" /> Reject (Restore)
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => onApprove(entry.id)}
                                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#A00000] border border-[#A00000] rounded-lg hover:bg-[#8A0E1A]"
                                        >
                                            <CheckCircle className="w-3.5 h-3.5" /> Approve Deletion
                                        </button>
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
