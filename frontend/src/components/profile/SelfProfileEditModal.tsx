import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { profileService } from "../../api/profileService";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { AVATAR_PRESETS, INITIALS_AVATAR_ID, isInitialsAvatar, withEmployeeInitialsColor } from "../../lib/avatarPresets";
import { notifyProfileUpdated } from "../../lib/profileSync";
import { jobTitlesGrouped, resolveOrgJobTitle } from "../../lib/orgHierarchy";

type SkillRow = { name: string; percent: number };

const JOB_TITLE_GROUPS = jobTitlesGrouped();

function parseSkills(raw?: string | null): SkillRow[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list
      .map((s) => ({
        name: String(s?.name || "").trim(),
        percent: Math.max(0, Math.min(100, Number(s?.percent) || 0)),
      }))
      .filter((s) => s.name);
  } catch {
    return [];
  }
}

export function SelfProfileEditModal({
  isOpen,
  onClose,
  initial,
  onSaved,
}: {
  isOpen: boolean;
  onClose: () => void;
  initial: {
    userId?: number | string | null;
    fullName: string;
    designation?: string | null;
    department?: string | null;
    team?: string | null;
    managerName?: string | null;
    joinedDate?: string | null;
    location?: string | null;
    shiftLabel?: string | null;
    clockStatus?: string | null;
    skills?: SkillRow[];
    avatarUrl?: string | null;
    avatarPresetId?: string | null;
  };
  onSaved: (updated?: any) => void;
}) {
  const [fullName, setFullName] = useState(initial.fullName);
  const [designation, setDesignation] = useState(initial.designation || "");
  const [team, setTeam] = useState(initial.team || "");
  const [managerName, setManagerName] = useState(initial.managerName || "");
  const [skills, setSkills] = useState<SkillRow[]>(initial.skills || []);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initial.avatarUrl || null);
  const [avatarPresetId, setAvatarPresetId] = useState<string | null>(initial.avatarPresetId || null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const presets = useMemo(() => AVATAR_PRESETS, []);

  useEffect(() => {
    if (!isOpen) return;
    setFullName(initial.fullName);
    setDesignation(initial.designation || "");
    setTeam(initial.team || "");
    setManagerName(initial.managerName || "");
    setSkills(initial.skills || []);
    setAvatarUrl(initial.avatarUrl || null);
    setAvatarPresetId(withEmployeeInitialsColor(initial.avatarPresetId, initial.userId));
    setAvatarFile(null);
  }, [isOpen, initial]);

  if (!isOpen) return null;

  const pickFile = (file: File) => {
    setAvatarFile(file);
    setAvatarUrl(URL.createObjectURL(file));
    setAvatarPresetId(null);
  };

  const pickPreset = (presetId: string) => {
    setAvatarPresetId(withEmployeeInitialsColor(presetId, initial.userId));
    setAvatarFile(null);
    setAvatarUrl(null);
  };

  const addSkill = () => setSkills((rows) => [...rows, { name: "", percent: 80 }]);
  const updateSkill = (index: number, patch: Partial<SkillRow>) => {
    setSkills((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };
  const removeSkill = (index: number) => {
    setSkills((rows) => rows.filter((_, i) => i !== index));
  };

  const save = async () => {
    setSaving(true);
    try {
      const cleanedSkills = skills
        .map((s) => ({ name: s.name.trim(), percent: Math.max(0, Math.min(100, s.percent)) }))
        .filter((s) => s.name);

      const updated = await profileService.updateProfile(
        {
          fullName,
          designation,
          department: designation || undefined,
          skills: JSON.stringify(cleanedSkills),
          avatarPresetId,
        },
        avatarFile
      );
      notifyProfileUpdated({
        userId: updated.id || initial.userId,
        fullName: updated.fullName,
        avatarUrl: updated.avatarUrl ?? undefined,
        avatarPresetId: updated.avatarPresetId ?? undefined,
      });
      if (updated.pendingApproval) {
        toast.success(updated.message || "Profile changes submitted to Line Manager for approval");
      } else {
        toast.success("Profile updated");
      }
      onSaved(updated);
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  const isClockedIn = initial.clockStatus?.toLowerCase().includes("clocked in") &&
    !initial.clockStatus?.toLowerCase().includes("not clocked");

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-[16px] p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h3 className="text-lg font-semibold">Edit Profile</h3>
          <button type="button" onClick={onClose} className="text-sm text-gray-500 hover:text-gray-800">
            Close
          </button>
        </div>

        <div className="flex items-center gap-4">
          <button type="button" onClick={() => fileRef.current?.click()} className="shrink-0">
            <EmployeeAvatar
              name={fullName || "User"}
              avatarUrl={avatarUrl}
              avatarPresetId={avatarPresetId}
              size="lg"
            />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && pickFile(e.target.files[0])}
          />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-gray-900">Avatar</div>
            <div className="text-xs text-gray-500">Upload a photo, choose a preset, or use initials</div>
          </div>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 mt-3">
          <button
            type="button"
            onClick={() => pickPreset(INITIALS_AVATAR_ID)}
            className={`rounded-full p-0.5 hover:ring-2 ring-[#A00000] ${
              isInitialsAvatar(avatarPresetId) && !avatarUrl && !avatarFile ? "ring-2" : ""
            }`}
            title="No avatar — show name initials"
            aria-label="No avatar"
          >
            <svg viewBox="0 0 36 36" className="w-9 h-9" aria-hidden>
              <circle cx="18" cy="18" r="14" fill="#fff" stroke="#E10600" strokeWidth="2.6" />
              <line x1="10" y1="26" x2="26" y2="10" stroke="#E10600" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
          </button>
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => pickPreset(p.id)}
              className={`rounded-full p-0.5 hover:ring-2 ring-[#A00000] ${avatarPresetId === p.id ? "ring-2" : ""}`}
              title={p.id}
            >
              <img src={p.src} alt={p.id} className="w-9 h-9 rounded-full" />
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Full name</label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-[6px] border border-black/20 px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Job Title / Role</label>
            <select
              value={resolveOrgJobTitle(designation)?.title || designation || ""}
              onChange={(e) => setDesignation(e.target.value)}
              className="w-full rounded-[6px] border border-black/20 px-3 py-2.5 text-sm bg-white"
            >
              {!resolveOrgJobTitle(designation) && designation ? (
                <option value={designation}>{designation} (custom)</option>
              ) : null}
              <option value="">Select job title…</option>
              {JOB_TITLE_GROUPS.map((g) => (
                <optgroup key={g.groupLabel} label={g.groupLabel}>
                  {g.options.map((o) => (
                    <option key={o.title} value={o.title}>
                      {o.title}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-gray-500">
              Access follows job title. Management titles → Admin; machine engineer titles → Machinist.
            </p>
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Department</label>
            <input
              value={designation || "—"}
              readOnly
              className="w-full rounded-[6px] border border-black/20 bg-gray-50 px-3 py-2.5 text-sm text-gray-600"
            />
            <p className="mt-1 text-xs text-gray-500">Same as job title.</p>
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Team</label>
            <input
              value={team || (managerName ? `${managerName}'s team` : "—")}
              readOnly
              className="w-full rounded-[6px] border border-black/20 bg-gray-50 px-3 py-2.5 text-sm text-gray-600"
            />
            <p className="mt-1 text-xs text-gray-500">From hierarchy (your manager’s team or the team you lead).</p>
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Reporting manager name</label>
            <input
              value={managerName || "—"}
              readOnly
              className="w-full rounded-[6px] border border-black/20 bg-gray-50 px-3 py-2.5 text-sm text-gray-600"
            />
            <p className="mt-1 text-xs text-gray-500">
              Set on the Hierarchy page (drag under a manager). Not edited here.
            </p>
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Joined</label>
            <input
              value={initial.joinedDate || "—"}
              readOnly
              className="w-full rounded-[6px] border border-black/20 bg-gray-50 px-3 py-2.5 text-sm text-gray-600"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Clock status</label>
            <div className="mt-2 flex items-center gap-2">
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${isClockedIn
                    ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                    : "bg-gray-100 text-gray-600 border-gray-200"
                  }`}
              >
                {isClockedIn ? "Clocked in" : "Not clocked in"}
              </span>
              {initial.clockStatus ? (
                <span className="text-xs text-gray-500">{initial.clockStatus}</span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="mt-5 border-t border-gray-100 pt-5">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h4 className="text-sm font-semibold text-gray-900">Skills & Capabilities</h4>
            <button
              type="button"
              onClick={addSkill}
              className="text-sm font-semibold text-[#A00000] hover:underline"
            >
              + Add skill
            </button>
          </div>
          {skills.length === 0 ? (
            <p className="text-sm text-gray-400">No skills yet. Add your capabilities below.</p>
          ) : (
            <div className="space-y-3">
              {skills.map((skill, index) => (
                <div key={index} className="grid grid-cols-[1fr_100px_auto] gap-2 items-center">
                  <input
                    value={skill.name}
                    onChange={(e) => updateSkill(index, { name: e.target.value })}
                    placeholder="Skill name"
                    className="rounded-[6px] border border-black/20 px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={skill.percent}
                    onChange={(e) => updateSkill(index, { percent: Number(e.target.value) })}
                    className="rounded-[6px] border border-black/20 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => removeSkill(index)}
                    className="text-sm text-gray-500 hover:text-red-600 px-2"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 mt-6">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-[6px] border border-gray-200 text-sm font-semibold">
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="px-4 py-2 rounded-[6px] bg-[#A00000] text-white text-sm font-semibold disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

export { parseSkills };
