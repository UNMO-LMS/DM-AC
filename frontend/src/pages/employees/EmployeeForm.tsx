import React, { useEffect, useMemo, useRef, useState } from "react";
import { UserCircle, X, ChevronDown, ChevronUp, Search } from "lucide-react";
import toast from "react-hot-toast";
import { FormSection } from "../../components/forms/FormSection";
import { TextField } from "../../components/reviews/ReviewFields";
import { employeeService } from "../../api/employeeService";
import { employeeDetailService } from "../../api/employeeDetailService";
import type { EmployeeRole } from "../../types/employee.types";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { ResetPasswordModal } from "../../components/employees/ResetPasswordModal";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { api } from "../../lib/api";
import { machineService } from "../../api/machineService";
import { EmployeeAvatar } from "../../components/shared/EmployeeAvatar";
import { AVATAR_PRESETS, INITIALS_AVATAR_ID, isInitialsAvatar, withEmployeeInitialsColor } from "../../lib/avatarPresets";
import { notifyProfileUpdated } from "../../lib/profileSync";
import {
  formatSystemAccessRole,
  jobTitlesGrouped,
  resolveOrgJobTitle,
  systemRoleForJobTitle,
  type OrgJobTitle,
} from "../../lib/orgHierarchy";

const JOB_TITLE_GROUPS = jobTitlesGrouped();

type EmployeeFormProps = {
  isOpen: boolean;
  onClose: () => void;
  employeeId?: number | null;
  onSuccess?: () => void;
};

export const EmployeeForm: React.FC<EmployeeFormProps> = ({
  isOpen,
  onClose,
  employeeId,
  onSuccess,
}) => {
  const isEdit = Boolean(employeeId);
  const id = employeeId ? String(employeeId) : undefined;

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [selectedMachines, setSelectedMachines] = useState<number[]>([]);
  const [availableMachines, setAvailableMachines] = useState<Array<{ id: number; name: string; machineType?: string | null; category?: string | null }>>([]);
  const [designation, setDesignation] = useState("");
  const [role, setRole] = useState<EmployeeRole>("admin");
  const [alsoMachinistApproved, setAlsoMachinistApproved] = useState(false);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [currentUserRole, setCurrentUserRole] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarPresetId, setAvatarPresetId] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Profile fields
  const [team, setTeam] = useState("");
  const [managerName, setManagerName] = useState("");
  const [managerNotes, setManagerNotes] = useState("");
  const [breakMinutes, setBreakMinutes] = useState("");
  const [skillsText, setSkillsText] = useState("");
  const [clockStatus, setClockStatus] = useState("");
  const [machineSearch, setMachineSearch] = useState("");
  const [machineDropdownOpen, setMachineDropdownOpen] = useState(false);
  const [machineTab, setMachineTab] = useState<"Machine" | "Process">("Machine");

  const PRESETS = useMemo(() => AVATAR_PRESETS, []);

  useEffect(() => {
    if (!isOpen) return;
    api.get("/api/auth/me").then((res) => {
      if (res.data?.ok && res.data.user) {
        setCurrentUserRole(res.data.user.role);
        setCurrentUserId(Number(res.data.user.id));
      }
    });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (!id) {
      // Reset form states for Add mode
      setFullName("");
      setEmail("");
      setPassword("");
      setPin("");
      setSelectedMachines([]);
      setAvailableMachines([]);
      setDesignation("");
      setRole("admin");
      setAlsoMachinistApproved(false);
      setAvatarUrl(null);
      setAvatarPresetId(null);
      setAvatarFile(null);
      setTeam("");
      setManagerName("");
      setManagerNotes("");
      setBreakMinutes("0");
      setSkillsText("");
      setClockStatus("");
      setLoading(false);
      return;
    }

    setLoading(true);
    employeeService
      .getAdminProfile(id)
      .then((res) => {
        const emp = res.user;
        if (emp) {
          setFullName(emp.fullName || "");
          setEmail(emp.email || "");
          setDesignation(emp.designation || "");
          setRole(emp.role || "admin");
          setAlsoMachinistApproved(Boolean((emp as any).alsoMachinistApprovedAt));
          setAvatarUrl(emp.profileImage || null);
          setAvatarPresetId(withEmployeeInitialsColor(emp.avatarPresetId, id));
          setAvatarFile(null);

          // Populate fields
          setTeam((emp as any).team || "");
          setManagerName((emp as any).managerName || "");
          setManagerNotes((emp as any).managerNotes || "");
          setBreakMinutes(String((emp as any).breakMinutes ?? 0));

          let skillsVal = "";
          if ((emp as any).skills) {
            try {
              const list = JSON.parse((emp as any).skills);
              skillsVal = list.map((s: any) => `${s.name}:${s.percent}`).join(", ");
            } catch { }
          }
          setSkillsText(skillsVal);
        }
        employeeDetailService
          .getDetail(id)
          .then((d) => {
            setClockStatus(d.liveStatus?.attendanceToday || "Not clocked in today");
            if (d.managerName) setManagerName(d.managerName);
            if (d.team) setTeam(d.team);
            if (d.assignedMachines && Array.isArray(d.assignedMachines)) {
              setSelectedMachines(d.assignedMachines.map((m: any) => m.id));
            }
          })
          .catch(() => setClockStatus(""));
      })
      .catch((err) => toast.error(err?.response?.data?.message || "Failed to load employee"))
      .finally(() => setLoading(false));
    if (isOpen) {
      machineService
        .getAll()
        .then((machines) => {
          const assignable = machines.filter((m) => {
            const status = String(m.status || "active").toLowerCase();
            const category = String(m.category || "machine").toLowerCase();
            const type = String(m.machineType || "").toLowerCase();
            const name = String(m.name || "").toLowerCase();
            return (
              status !== "retired" &&
              m.isActive !== false &&
              category !== "subcontractor" &&
              !type.includes("subcontractor") &&
              !name.includes("subcontractor")
            );
          });
          setAvailableMachines(
            assignable.map((m) => ({
              id: m.id,
              name: m.name,
              machineType: m.machineType,
              category: m.category || "Machine",
            }))
          );
        })
        .catch(() => {
          api
            .get("/api/machines/list-for-signup")
            .then((res) => {
              if (res.data?.ok && Array.isArray(res.data.machines)) {
                setAvailableMachines(
                  res.data.machines.filter((m: any) => {
                    const category = String(m.category || "machine").toLowerCase();
                    const type = String(m.machineType || "").toLowerCase();
                    const name = String(m.name || "").toLowerCase();
                    return (
                      category !== "subcontractor" &&
                      !type.includes("subcontractor") &&
                      !name.includes("subcontractor")
                    );
                  })
                );
              }
            })
            .catch(() => setAvailableMachines([]));
        });
    }
  }, [id, isOpen]);

  const handleAvatarPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarFile(file);
    setAvatarUrl(URL.createObjectURL(file));
    setAvatarPresetId(null);
  };

  const handlePresetPick = (presetId: string) => {
    setAvatarPresetId(withEmployeeInitialsColor(presetId, id));
    setAvatarFile(null);
    setAvatarUrl(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedSkills = skillsText.split(",").map(s => {
        const [name, pct] = s.split(":");
        return { name: name?.trim() || "", percent: Number(pct?.trim()) || 100 };
      }).filter(s => s.name);

      if (isEdit && id) {
        const mappedRole = systemRoleForJobTitle(designation) || role;
        setRole(mappedRole);
        // Role must be saved before profile sync — otherwise syncUserOrgRoleId sees
        // designation "Director" with role still admin and forces General Manager.
        if (currentUserRole === "director" || currentUserRole === "admin") {
          await employeeService.updateRole(Number(id), mappedRole, alsoMachinistApproved, selectedMachines);
        }
        const profileResult = await employeeService
          .updateAdminProfile(
            id,
            {
              fullName,
              designation,
              avatarPresetId,
              department: designation || undefined,
              managerNotes,
              skills: JSON.stringify(parsedSkills),
              breakMinutes: Number(breakMinutes) || 0,
            },
            avatarFile
          )
          .catch(() => null);
        if (profileResult?.ok) {
          let updatedAvatarUrl = profileResult?.user?.profileImage ?? null;
          if (updatedAvatarUrl && typeof updatedAvatarUrl === "string" && updatedAvatarUrl.startsWith("/") && !updatedAvatarUrl.includes("?v=")) {
            updatedAvatarUrl = `${updatedAvatarUrl}?v=${Date.now()}`;
          }
          notifyProfileUpdated({
            userId: Number(id),
            fullName,
            avatarUrl: updatedAvatarUrl ?? undefined,
            avatarPresetId: profileResult?.user?.avatarPresetId ?? undefined,
          });
        }
        showSuccessToast("Employee updated");
        onSuccess?.();
        onClose();
      } else {
        const mappedRole = systemRoleForJobTitle(designation) || role;
        const isPinRole = mappedRole === "admin" || mappedRole === "machinist";

        if (!fullName.trim() || !email.trim() || !password.trim() || !designation.trim()) {
          toast.error("Name, email, password and job title are required");
          return;
        }

        if (isPinRole && !/^[0-9]{4,6}$/.test(pin)) {
          toast.error("Admin and machinist PIN must be 4-6 digits");
          return;
        }

        if (mappedRole === "machinist" && selectedMachines.length === 0) {
          toast.error("Machinists must be assigned at least one machine");
          return;
        }

        await employeeService.create({
          fullName,
          email,
          password,
          designation,
          role: mappedRole,
          pin: isPinRole ? pin : undefined,
          machineIds: mappedRole === "machinist" ? selectedMachines : [],
        });
        showSuccessToast("Employee registered");
        onSuccess?.();
        onClose();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save employee");
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
      <TagGatedSection entityType="employee" sectionKey="employee_profile_details" entityId={id ? Number(id) : null} className="w-full max-w-3xl">
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div>
            <h3 className="text-[18px] font-bold text-[#111827] tracking-tight">
              {isEdit ? "Edit Employee Profile" : "Register New Employee"}
            </h3>
            <p className="text-[12.5px] text-gray-500 mt-0.5">
              Configure profile information, designations and access privileges
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Form */}
        <form onSubmit={handleSubmit} autoComplete="off" className="flex-1 overflow-y-auto p-6 space-y-5">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#9E0000]" />
            </div>
          ) : (
            <FormSection
              icon={<UserCircle className="w-5 h-5 text-gray-600" />}
              title="Employee Details"
              subtitle={isEdit ? "Configure details and system permissions" : "Create employee credentials and assign system access"}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {!isEdit && (
                  <>
                    <div>
                      <label className="block text-[12.5px] font-semibold text-gray-700 mb-1.5">
                        Full Name <span className="text-[#9E0000]">*</span>
                      </label>
                      <input
                        type="text"
                        name="employee_full_name"
                        autoComplete="off"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. John Smith"
                        required
                        className="w-full h-10 px-3 rounded-lg border border-gray-200 bg-white text-[13px] text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10 transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-[12.5px] font-semibold text-gray-700 mb-1.5">
                        Email <span className="text-[#9E0000]">*</span>
                      </label>
                      <input
                        type="email"
                        name="employee_email_address"
                        autoComplete="off"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@company.co.uk"
                        required
                        className="w-full h-10 px-3 rounded-lg border border-gray-200 bg-white text-[13px] text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10 transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-[12.5px] font-semibold text-gray-700 mb-1.5">
                        Password <span className="text-[#9E0000]">*</span>
                      </label>
                      <input
                        type="password"
                        name="employee_new_password"
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter temporary password"
                        required
                        className="w-full h-10 px-3 rounded-lg border border-gray-200 bg-white text-[13px] text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10 transition-all"
                      />
                    </div>
                    {(role === "admin" || role === "machinist") && (
                      <div>
                        <label className="block text-[12.5px] font-semibold text-gray-700 mb-1.5">
                          Create PIN (4 digits) <span className="text-[#9E0000]">*</span>
                        </label>
                        <input
                          type="password"
                          name="employee_pin_code"
                          autoComplete="new-password"
                          inputMode="numeric"
                          maxLength={4}
                          value={pin}
                          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                          placeholder="••••"
                          required
                          className="w-full h-10 px-3 rounded-lg border border-gray-200 bg-white text-[13px] text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10 transition-all"
                        />
                        <p className="mt-1 text-[11px] text-gray-500">
                          Admins and machinists need a 4-digit PIN for login or secondary access.
                        </p>
                      </div>
                    )}
                    {role === "machinist" && !isEdit ? (
                      <div className="md:col-span-2 relative">
                        <label className="block text-sm font-semibold text-gray-700 mb-2">Assign machines *</label>
                        <button
                          type="button"
                          onClick={() => setMachineDropdownOpen(!machineDropdownOpen)}
                          className="w-full flex items-center justify-between border border-gray-300 rounded-lg bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] outline-none"
                        >
                          <span className="truncate">
                            {selectedMachines.length > 0
                              ? `${selectedMachines.length} item(s) selected`
                              : "Select machines..."}
                          </span>
                          {machineDropdownOpen ? (
                            <ChevronUp className="w-4 h-4 text-gray-400 shrink-0 ml-2" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-gray-400 shrink-0 ml-2" />
                          )}
                        </button>

                        {machineDropdownOpen && (
                          <div className="absolute z-10 mt-1 w-full border border-gray-300 rounded-lg bg-white shadow-xl overflow-hidden flex flex-col">
                            {/* Tabs */}
                            <div className="flex border-b border-gray-200">
                              <button
                                type="button"
                                onClick={() => setMachineTab("Machine")}
                                className={`flex-1 py-2 text-sm font-medium border-b-2 outline-none ${
                                  machineTab === "Machine"
                                    ? "border-[#A00000] text-[#A00000]"
                                    : "border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-50"
                                }`}
                              >
                                Machines
                              </button>
                              <button
                                type="button"
                                onClick={() => setMachineTab("Process")}
                                className={`flex-1 py-2 text-sm font-medium border-b-2 outline-none ${
                                  machineTab === "Process"
                                    ? "border-[#A00000] text-[#A00000]"
                                    : "border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-50"
                                }`}
                              >
                                Processes
                              </button>
                            </div>

                            {/* Search */}
                            <div className="p-2 border-b border-gray-200 relative bg-white">
                              <Search className="w-4 h-4 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                placeholder={`Search ${machineTab.toLowerCase()}s...`}
                                value={machineSearch}
                                onChange={(e) => setMachineSearch(e.target.value)}
                                className="w-full pl-8 pr-3 py-1.5 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] outline-none"
                              />
                            </div>

                            {/* List */}
                            <div className="max-h-48 overflow-y-auto p-2 bg-gray-50">
                              {availableMachines.length === 0 ? (
                                <p className="text-xs text-gray-400 p-2 text-center">No items available yet.</p>
                              ) : (() => {
                                const filtered = availableMachines.filter(
                                  (m) =>
                                    m.category === machineTab &&
                                    m.name.toLowerCase().includes(machineSearch.toLowerCase())
                                );
                                return filtered.length === 0 ? (
                                  <p className="text-xs text-gray-400 p-2 text-center">
                                    No matching {machineTab.toLowerCase()}s found.
                                  </p>
                                ) : (
                                  filtered.map((machine) => (
                                    <label
                                      key={machine.id}
                                      className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer py-1.5 px-2 hover:bg-white rounded transition-colors"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={selectedMachines.includes(machine.id)}
                                        onChange={() => {
                                          setSelectedMachines((prev) =>
                                            prev.includes(machine.id)
                                              ? prev.filter((id) => id !== machine.id)
                                              : [...prev, machine.id]
                                          );
                                        }}
                                        className="rounded border-gray-300 text-[#A00000] focus:ring-[#A00000]"
                                      />
                                      <span className="truncate">{machine.name}</span>
                                    </label>
                                  ))
                                );
                              })()}
                            </div>
                          </div>
                        )}
                        <p className="mt-2 text-xs text-gray-500">Machinists require at least one assigned machine.</p>
                      </div>
                    ) : null}
                    <div>
                      <label className="block text-[12.5px] font-semibold text-gray-700 mb-1.5">
                        Job Title <span className="text-[#9E0000]">*</span>
                      </label>
                      <select
                        value={designation}
                        onChange={(e) => {
                          const title = e.target.value as OrgJobTitle | "";
                          setDesignation(title);
                          const mapped = systemRoleForJobTitle(title);
                          if (mapped) setRole(mapped);
                        }}
                        className="w-full h-10 rounded-lg border border-gray-200 bg-white px-3 text-[13px] text-gray-800 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10 transition-all"
                        required
                      >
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
                      <p className="mt-1.5 text-[11px] text-gray-500">
                        System access:{" "}
                        <span className="font-semibold text-gray-700">
                          {formatSystemAccessRole(role)}
                        </span>
                      </p>
                    </div>
                  </>
                )}
                {isEdit && (
                  <>
                    <div className="md:col-span-2">
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => fileRef.current?.click()}
                          className="shrink-0"
                          title="Upload avatar"
                        >
                          <EmployeeAvatar
                            name={fullName || email || "Employee"}
                            avatarUrl={avatarUrl}
                            avatarPresetId={avatarPresetId}
                            size="lg"
                          />
                        </button>
                        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarPick} />
                        <div className="min-w-0">
                          <label className="block text-xs font-semibold text-gray-500">Avatar</label>
                          <div className="text-sm text-gray-700">
                            Upload a photo, choose a preset, or use initials.
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 mt-3">
                        <button
                          type="button"
                          onClick={() => handlePresetPick(INITIALS_AVATAR_ID)}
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
                        {PRESETS.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handlePresetPick(p.id)}
                            className={`rounded-full p-0.5 hover:ring-2 ring-[#A00000] ${avatarPresetId === p.id ? "ring-2" : ""
                              }`}
                            title={p.id}
                          >
                            <img src={p.src} alt={p.id} className="w-9 h-9 rounded-full" />
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700">Name</label>
                      <input
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700">Email</label>
                      <p className="mt-1 text-sm text-gray-900">{email}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700">Job Title</label>
                      <select
                        value={resolveOrgJobTitle(designation)?.title || designation || ""}
                        onChange={(e) => {
                          const title = e.target.value;
                          const mapped = systemRoleForJobTitle(title);
                          const isSelf = isEdit && currentUserId != null && Number(id) === currentUserId;
                          if (isSelf && currentUserRole !== "director" && (mapped === "machinist" || title.toLowerCase().includes("operator") || title.toLowerCase().includes("machin"))) {
                            toast.error("You cannot assign yourself a machinist job title or role. Another director or administrator must assign it.");
                            return;
                          }
                          setDesignation(title);
                          if (mapped) setRole(mapped);
                        }}
                        className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                        disabled={currentUserRole !== "director"}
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
                        Access follows job title ({formatSystemAccessRole(role)}
                        {alsoMachinistApproved && (role === "admin" || role === "director")
                          ? " + Machinist"
                          : ""}
                        ).
                      </p>
                    </div>
                    {(currentUserRole === "director" || currentUserRole === "admin") &&
                      (role === "admin" || role === "director") && (
                        <div className="md:col-span-2">
                          <label className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 cursor-pointer">
                            <input
                              type="checkbox"
                              className="mt-1 rounded border-gray-300 text-[#A00000] focus:ring-[#A00000]"
                              checked={alsoMachinistApproved}
                              onChange={(e) => setAlsoMachinistApproved(e.target.checked)}
                            />
                            <span>
                              <span className="block text-sm font-semibold text-gray-800">
                                Also grant Machinist access
                              </span>
                              <span className="block text-xs text-gray-500 mt-0.5">
                                Shows as Admin &amp; Machinist (or Director &amp; Machinist) in the employees directory and unlocks the machinist portal.
                              </span>
                            </span>
                          </label>
                        </div>
                      )}

                    {(role === "machinist" || alsoMachinistApproved) && isEdit ? (
                      <div className="md:col-span-2">
                        <label className="block text-sm font-semibold text-gray-700 mb-2">Assign machines *</label>
                        <div className="max-h-40 overflow-y-auto rounded-2xl border border-gray-200 p-3 bg-gray-50">
                          {availableMachines.length === 0 ? (
                            <p className="text-xs text-gray-400">No machines available yet.</p>
                          ) : (
                            availableMachines.map((machine) => (
                              <label
                                key={machine.id}
                                className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer py-1"
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedMachines.includes(machine.id)}
                                  onChange={() => {
                                    setSelectedMachines((prev) =>
                                      prev.includes(machine.id)
                                        ? prev.filter((id) => id !== machine.id)
                                        : [...prev, machine.id]
                                    );
                                  }}
                                  className="rounded border-gray-300 text-[#A00000] focus:ring-[#A00000]"
                                />
                                <span>{machine.name}</span>
                              </label>
                            ))
                          )}
                        </div>
                        <p className="mt-2 text-xs text-gray-500">Machinists require at least one assigned machine.</p>
                      </div>
                    ) : null}
                    <div>
                      <label className="block text-sm font-semibold text-gray-700">Department</label>
                      <input
                        value={designation || "—"}
                        readOnly
                        className="mt-1 block w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600"
                      />
                      <p className="mt-1 text-[11px] text-gray-500">Same as job title.</p>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700">Team</label>
                      <input
                        value={managerName ? `${managerName}'s team` : team || "—"}
                        readOnly
                        className="mt-1 block w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600"
                      />
                      <p className="mt-1 text-[11px] text-gray-500">
                        From hierarchy — under a manager’s team, or your own team if you lead reports.
                      </p>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700">Reporting manager name</label>
                      <input
                        value={managerName || "—"}
                        readOnly
                        className="mt-1 block w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600"
                      />
                      <p className="mt-1 text-[11px] text-gray-500">
                        Set on Hierarchy (drag under a manager). Not edited here.
                      </p>
                    </div>
                    {clockStatus ? (
                      <div>
                        <label className="block text-sm font-semibold text-gray-700">Clock status</label>
                        <p className="mt-2 text-sm text-gray-600">
                          <span
                            className={`font-semibold ${clockStatus.toLowerCase().includes("clocked in") &&
                              !clockStatus.toLowerCase().includes("not clocked")
                              ? "text-emerald-700"
                              : "text-gray-700"
                              }`}
                          >
                            {clockStatus.toLowerCase().includes("clocked in") &&
                              !clockStatus.toLowerCase().includes("not clocked")
                              ? "Clocked in"
                              : "Not clocked in"}
                          </span>
                          <span className="text-gray-400"> · {clockStatus}</span>
                        </p>
                      </div>
                    ) : null}
                    <div>
                      <label className="block text-sm font-semibold text-gray-700">Break time (minutes)</label>
                      <input
                        type="number"
                        min={0}
                        max={480}
                        value={breakMinutes}
                        onChange={(e) => setBreakMinutes(e.target.value)}
                        className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
                      />
                      <p className="mt-1 text-[11px] text-gray-500">
                        Deducted once on the first clock-out of each day from worked time.
                      </p>
                    </div>
                    <TextField
                      label="Skills (e.g., Milling:80, Turning:70)"
                      value={skillsText}
                      onChange={setSkillsText}
                      placeholder="SkillName:Percentage, SkillName2:Percentage"
                    />

                    <div className="md:col-span-2 border-t border-gray-200 my-2 pt-4">
                      <h4 className="text-sm font-bold text-gray-800 mb-2">Manager Notes</h4>
                      <textarea
                        value={managerNotes}
                        onChange={(e) => setManagerNotes(e.target.value)}
                        className="w-full h-24 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]"
                        placeholder="Enter confidential manager notes..."
                      />
                    </div>
                  </>
                )}
              </div>
            </FormSection>
          )}
        </form>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-gray-100 bg-gray-50/70 rounded-b-2xl">
          <div>
            {isEdit && id && currentUserRole === "director" && (
              <button
                type="button"
                onClick={() => setResetModalOpen(true)}
                className="h-9 px-3.5 rounded-lg border border-gray-200 text-gray-700 text-[13px] font-semibold bg-white hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Change Password
              </button>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-lg border border-gray-200 text-gray-700 text-[13px] font-semibold bg-white hover:bg-gray-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-[#9E0000] text-white text-[13px] font-semibold hover:bg-[#820000] transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.08)] disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving…" : isEdit ? "Save Employee" : "Add Employee"}
            </button>
          </div>
        </div>

      </div>
      </TagGatedSection>

      {isEdit && id && (
        <ResetPasswordModal
          employeeId={id}
          employeeName={fullName}
          isOpen={resetModalOpen}
          onClose={() => setResetModalOpen(false)}
        />
      )}
    </div>
  );
};
