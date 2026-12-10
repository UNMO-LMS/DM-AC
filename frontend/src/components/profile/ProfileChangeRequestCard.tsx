import React, { useMemo, useState } from "react";
import { ArrowRight, Check, ChevronDown, ChevronUp, X } from "lucide-react";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { parseSkills } from "./SelfProfileEditModal";

export type ProfileChangeValues = Record<string, unknown>;

export interface ProfileChangeRequestCardProps {
  employeeName: string;
  submittedAt?: string | Date | null;
  profileImage?: string | null;
  avatarPresetId?: string | null;
  currentValues?: ProfileChangeValues | null;
  proposedChanges: ProfileChangeValues;
  onApprove: () => void | Promise<void>;
  onReject: () => void | Promise<void>;
  busy?: boolean;
  defaultExpanded?: boolean;
  className?: string;
}

const FIELD_LABELS: Record<string, string> = {
  fullName: "Full Name",
  phone: "Phone",
  email: "Email",
  gender: "Gender",
  country: "Country",
  designation: "Designation",
  department: "Department",
  team: "Team",
  managerName: "Manager",
  location: "Location",
  shiftLabel: "Shift",
  skills: "Skills",
  avatarPresetId: "Avatar",
  profileImage: "Avatar",
};

function formatSubmittedOn(value?: string | Date | null): string {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    const asText = String(value).trim();
    return asText ? `Submitted on ${asText}` : "";
  }
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `Submitted on ${dd}/${mm}/${yyyy}`;
}

function formatSkillsValue(raw: unknown): string {
  if (raw == null || raw === "") return "—";
  if (typeof raw === "string") {
    const rows = parseSkills(raw);
    if (rows.length) return rows.map((s) => s.name).filter(Boolean).join(", ") || "—";
    return raw.trim() || "—";
  }
  if (Array.isArray(raw)) {
    return raw
      .map((s: any) => (typeof s === "string" ? s : s?.name))
      .filter(Boolean)
      .join(", ") || "—";
  }
  return String(raw);
}

function formatFieldValue(key: string, raw: unknown): string {
  if (key === "skills") return formatSkillsValue(raw);
  if (raw == null || raw === "") return "—";
  return String(raw);
}

function isAvatarField(key: string): boolean {
  return key === "avatarPresetId" || key === "profileImage";
}

type DiffRow = {
  key: string;
  label: string;
  from: unknown;
  to: unknown;
  isAvatar: boolean;
};

export function ProfileChangeRequestCard({
  employeeName,
  submittedAt,
  profileImage,
  avatarPresetId,
  currentValues,
  proposedChanges,
  onApprove,
  onReject,
  busy = false,
  defaultExpanded = false,
  className = "",
}: ProfileChangeRequestCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const rows = useMemo(() => {
    const diffs: DiffRow[] = [];
    const seenAvatar = { done: false };

    for (const [key, toVal] of Object.entries(proposedChanges || {})) {
      if (toVal === undefined || toVal === null || toVal === "") continue;

      if (isAvatarField(key)) {
        if (seenAvatar.done) continue;
        seenAvatar.done = true;
        diffs.push({
          key: "avatar",
          label: "Avatar",
          from: {
            profileImage: currentValues?.profileImage ?? profileImage ?? null,
            avatarPresetId: currentValues?.avatarPresetId ?? avatarPresetId ?? null,
          },
          to: {
            profileImage:
              proposedChanges.profileImage !== undefined
                ? proposedChanges.profileImage
                : currentValues?.profileImage ?? profileImage ?? null,
            avatarPresetId:
              proposedChanges.avatarPresetId !== undefined
                ? proposedChanges.avatarPresetId
                : currentValues?.avatarPresetId ?? avatarPresetId ?? null,
          },
          isAvatar: true,
        });
        continue;
      }

      diffs.push({
        key,
        label: FIELD_LABELS[key] || key,
        from: currentValues?.[key],
        to: toVal,
        isAvatar: false,
      });
    }
    return diffs;
  }, [proposedChanges, currentValues, profileImage, avatarPresetId]);

  const submittedLabel = formatSubmittedOn(submittedAt);

  return (
    <div
      className={`rounded-xl border border-[#E8DFD4] bg-[#FBF7F2] px-4 py-3.5 sm:px-5 sm:py-4 ${className}`}
    >
      <div className="flex items-start gap-3 sm:gap-4">
        <EmployeeAvatar
          name={employeeName}
          avatarUrl={profileImage}
          avatarPresetId={avatarPresetId}
          size="md"
          className="shrink-0 mt-0.5"
        />

        <div className="flex-1 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="min-w-0">
              {submittedLabel ? (
                <p className="text-[11px] text-gray-400 leading-tight">{submittedLabel}</p>
              ) : null}
              <p className="text-[15px] font-bold text-gray-900 truncate mt-0.5">{employeeName}</p>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="mt-1 inline-flex items-center gap-1 text-[13px] font-semibold text-[#C4783A] hover:text-[#A8632E] transition-colors"
              >
                {expanded ? "Hide Update" : "Show Update"}
                {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void onApprove()}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors shadow-sm disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                Approve
              </button>
              <button
                type="button"
                onClick={() => void onReject()}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors shadow-sm disabled:opacity-60"
              >
                <X className="w-4 h-4" />
                Reject
              </button>
            </div>
          </div>

          {expanded ? (
            <div className="mt-4 pt-1 overflow-x-auto">
              <div className="min-w-[320px]">
                <div className="grid grid-cols-[minmax(88px,0.85fr)_minmax(100px,1.1fr)_auto_minmax(100px,1.1fr)] gap-x-3 gap-y-3 text-[12px] items-center">
                  <div className="font-bold text-[#A00000]">Changes</div>
                  <div className="font-bold text-[#A00000]">From</div>
                  <div aria-hidden className="w-4" />
                  <div className="font-bold text-[#A00000]">To</div>

                  {rows.length === 0 ? (
                    <div className="col-span-4 text-sm text-gray-500 py-2">No field details available.</div>
                  ) : (
                    rows.map((row) => (
                      <React.Fragment key={row.key}>
                        <div className="font-semibold text-gray-900 self-center">{row.label}</div>
                        {row.isAvatar ? (
                          <>
                            <div className="flex items-center self-center">
                              <EmployeeAvatar
                                name={employeeName}
                                avatarUrl={(row.from as any)?.profileImage}
                                avatarPresetId={(row.from as any)?.avatarPresetId}
                                size="sm"
                              />
                            </div>
                            <ArrowRight className="w-3.5 h-3.5 text-gray-400 shrink-0 justify-self-center" />
                            <div className="flex items-center self-center">
                              <EmployeeAvatar
                                name={employeeName}
                                avatarUrl={(row.to as any)?.profileImage}
                                avatarPresetId={(row.to as any)?.avatarPresetId}
                                size="sm"
                              />
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="text-[#8B7E74] break-words self-center">
                              {formatFieldValue(row.key, row.from)}
                            </div>
                            <ArrowRight className="w-3.5 h-3.5 text-gray-400 shrink-0 justify-self-center" />
                            <div className="text-gray-800 break-words self-center">
                              {formatFieldValue(row.key, row.to)}
                            </div>
                          </>
                        )}
                      </React.Fragment>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
