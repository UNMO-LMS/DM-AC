import React, { useState } from "react";
import { X, AlertTriangle, Loader2, Info, AlertCircle } from "lucide-react";
import toast from "react-hot-toast";
import { machinistPortalService } from "../../api/machinistPortalService";

type IssueSeverity = "warning" | "critical" | "quality";

interface Props {
  assignmentId: number;
  isFreeIssue?: boolean;
  assignment?: any;
  onClose: () => void;
  onSuccess: () => void;
}

export const ReportMachineIssueModal: React.FC<Props> = ({
  assignmentId,
  isFreeIssue = false,
  assignment,
  onClose,
  onSuccess,
}) => {
  const [issueTitle, setIssueTitle] = useState("");
  const [issueSeverity, setIssueSeverity] = useState<IssueSeverity>("critical");
  const [issueDescription, setIssueDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [stopDecisionPromptOpen, setStopDecisionPromptOpen] = useState(false);

  const freeIssueJob = Boolean(
    isFreeIssue ||
      assignment?.job?.item?.free_issue ||
      assignment?.job?.sourceType === "free_issue" ||
      assignment?.free_issue
  );

  const submitIssue = async (stopOperation: boolean) => {
    const title = issueTitle.trim();
    if (!title) {
      toast.error("Please enter an issue title");
      return;
    }
    setSubmitting(true);
    try {
      await machinistPortalService.reportIssue(assignmentId, {
        title,
        severity: issueSeverity,
        description: [
          issueDescription.trim(),
          freeIssueJob ? "[Free Issue Job]" : "[In-House Job]",
        ]
          .filter(Boolean)
          .join("\n"),
        stopOperation,
      });
      if (issueSeverity === "critical" && stopOperation) {
        toast.success("Machine Down reported. Operation halted.");
      } else if (issueSeverity === "critical") {
        toast.success("Machine Down reported. Operation continues — admins alerted.");
      } else if (issueSeverity === "quality") {
        toast.success("Quality alert logged for review.");
      } else {
        toast.success("Warning logged. Operation continues.");
      }
      setStopDecisionPromptOpen(false);
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to report machine issue");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportIssue = () => {
    if (!issueTitle.trim()) {
      toast.error("Please enter an issue title");
      return;
    }
    // Only Machine Down asks Halt / Continue. Warning + Quality Alert never halt.
    if (issueSeverity === "critical") {
      setStopDecisionPromptOpen(true);
      return;
    }
    void submitIssue(false);
  };

  const inputClass =
    "w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500 bg-white text-gray-900 placeholder:text-gray-400";

  const severityHint =
    issueSeverity === "critical"
      ? {
          box: "bg-[#FDF2F2] border-[#F5C2C2] text-[#8A0000]",
          icon: "text-[#A00000]",
          text: "Machine Down — shown on the machine. You will choose whether to halt all ops or keep running.",
        }
      : issueSeverity === "quality"
        ? {
            box: "bg-blue-50 border-blue-200 text-blue-900",
            icon: "text-blue-700",
            text: "Quality Alert — shown on the machine for review. Operation keeps running.",
          }
        : {
            box: "bg-yellow-50 border-yellow-300 text-yellow-900",
            icon: "text-yellow-700",
            text: "Warning — shown on the machine for review. Operation keeps running.",
          };

  if (stopDecisionPromptOpen) {
    return (
      <div className="fixed inset-0 z-[9990] bg-black/50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-gray-200 flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#A00000] text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">Machine Down — Halt?</h3>
              <p className="text-xs text-gray-500">
                {freeIssueJob ? "Free-issue job" : "In-house job"} · Halted shows red on the board
              </p>
            </div>
          </div>
          <p className="text-sm text-gray-700">
            <span className="font-semibold">{issueTitle.trim()}</span>
            {issueDescription.trim() ? ` — ${issueDescription.trim()}` : ""}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submitIssue(true)}
              className="py-3 px-3 rounded-xl border-2 border-red-300 bg-red-50 hover:bg-red-100 text-red-900 text-sm font-bold disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Halt Operation"}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submitIssue(false)}
              className="py-3 px-3 rounded-xl border-2 border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-sm font-bold disabled:opacity-50"
            >
              Continue Running
            </button>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => setStopDecisionPromptOpen(false)}
            className="text-xs font-semibold text-gray-500 hover:text-gray-800 self-end"
          >
            Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[9990] bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-gray-100 flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#A00000] text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-gray-900">Report Machine Issue</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-gray-500 hover:text-gray-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-gray-900 mb-1.5">Issue Title</label>
            <input
              type="text"
              value={issueTitle}
              onChange={(e) => setIssueTitle(e.target.value)}
              placeholder="e.g. Spindle vibration, Error E-402"
              className={inputClass}
              autoFocus
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-900 mb-1.5">Severity Level</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setIssueSeverity("warning")}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg border text-sm font-semibold transition-all ${
                  issueSeverity === "warning"
                    ? "border-yellow-500 text-yellow-800 bg-yellow-50 ring-1 ring-yellow-400"
                    : "border-gray-300 text-gray-800 bg-white hover:bg-gray-50"
                }`}
              >
                <AlertTriangle className="w-4 h-4 text-yellow-500 shrink-0" />
                Warning
              </button>
              <button
                type="button"
                onClick={() => setIssueSeverity("critical")}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg border text-sm font-semibold transition-all ${
                  issueSeverity === "critical"
                    ? "border-red-500 text-red-700 bg-red-50 ring-1 ring-red-400"
                    : "border-gray-300 text-gray-800 bg-white hover:bg-gray-50"
                }`}
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                Machine Down
              </button>
              <button
                type="button"
                onClick={() => setIssueSeverity("quality")}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg border text-sm font-semibold transition-all ${
                  issueSeverity === "quality"
                    ? "border-blue-500 text-blue-700 bg-blue-50 ring-1 ring-blue-400"
                    : "border-gray-300 text-gray-800 bg-white hover:bg-gray-50"
                }`}
              >
                <Info className="w-4 h-4 text-blue-600 shrink-0" />
                Quality Alert
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-900 mb-1.5">Problem Description</label>
            <textarea
              rows={3}
              value={issueDescription}
              onChange={(e) => setIssueDescription(e.target.value)}
              placeholder="e.g. Unusual noise from spindle during cycle..."
              className={`${inputClass} resize-none`}
            />
          </div>

          <div
            className={`flex items-start gap-2.5 px-3.5 py-3 rounded-xl border text-sm ${severityHint.box}`}
          >
            <Info className={`w-4 h-4 shrink-0 mt-0.5 ${severityHint.icon}`} />
            <span>{severityHint.text}</span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-5 py-2.5 rounded-lg border border-gray-300 text-sm font-semibold text-gray-800 bg-white hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleReportIssue}
            disabled={submitting}
            className="px-5 py-2.5 rounded-lg bg-[#A00000] hover:bg-[#8A0000] text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-1.5"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Submit Report
          </button>
        </div>
      </div>
    </div>
  );
};
