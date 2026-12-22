import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  Clock,
  Coins,
  Hammer,
  Loader2,
  MapPin,
  Camera,
  ImagePlus,
  Pencil,
  Save,
  Trash2,
  UserPlus,
  Users,
  Wrench,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { machineService, type MachineDetail, type CostVariable, type Shift, type MaintenanceRecord, type MachineAssignedUser } from "../../api/machineService";
import { employeeService } from "../../api/employeeService";
import type { Employee } from "../../types/employee.types";
import { getColorForEntity } from "../../lib/entityColor";
import { EntityAvatar } from "../../components/shared/EntityAvatar";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { showConfirmModal } from "../../components/ui/ConfirmModal";

type TabId = "notes" | "specifications" | "characteristics" | "cost-calculator" | "shifts" | "maintenance";

/** Normalize shift times to HH:MM (drop seconds from API / time inputs). */
function formatShiftTime(value?: string | null): string {
  const raw = String(value || "").trim();
  if (!raw) return "—";
  const match = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?/);
  if (!match) return raw.slice(0, 5);
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

const getFlatItems = (field: any): Array<{ label: string; value: string }> => {
  if (!field) return [];
  if (typeof field === "string") {
    return field
      .split(/\n|;/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const sep = line.includes(":") ? ":" : line.includes("=") ? "=" : null;
        if (!sep) return { label: line, value: "" };
        const [label, ...rest] = line.split(sep);
        return { label: label.trim(), value: rest.join(sep).trim() };
      });
  }
  if (!Array.isArray(field)) return [];
  if (field[0] && Array.isArray(field[0].items)) {
    return field.flatMap((block: any) => block.items || []);
  }
  return field;
};

const TABS: { id: TabId; label: string }[] = [
  { id: "notes", label: "Notes & Remarks" },
  { id: "specifications", label: "Specifications" },
  { id: "characteristics", label: "Characteristics" },
  { id: "cost-calculator", label: "Cost Calculator" },
  { id: "shifts", label: "Shifts" },
  { id: "maintenance", label: "Maintenance Log" },
];

export const MachineDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [machine, setMachine] = useState<MachineDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>((searchParams.get("tab") as TabId) || "cost-calculator");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const mainPhotoInputRef = useRef<HTMLInputElement>(null);
  const galleryPhotoInputRef = useRef<HTMLInputElement>(null);

  // Notes states
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [notesText, setNotesText] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  // Cost Calculator states
  const [costVars, setCostVars] = useState<CostVariable[]>([]);
  const [newVarLabel, setNewVarLabel] = useState("");
  const [newVarPrice, setNewVarPrice] = useState("");
  const [editingVarId, setEditingVarId] = useState<number | null>(null);
  const [editVarLabel, setEditVarLabel] = useState("");
  const [editVarPrice, setEditVarPrice] = useState("");

  // Shift states
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [newShiftDay, setNewShiftDay] = useState("monday");
  const [newShiftStart, setNewShiftStart] = useState("08:00");
  const [newShiftEnd, setNewShiftEnd] = useState("17:00");
  const [editingShiftId, setEditingShiftId] = useState<number | null>(null);
  const [editShiftDay, setEditShiftDay] = useState("monday");
  const [editShiftStart, setEditShiftStart] = useState("08:00");
  const [editShiftEnd, setEditShiftEnd] = useState("17:00");

  // Maintenance states
  const [maintenance, setMaintenance] = useState<MaintenanceRecord[]>([]);
  const [maintType, setMaintType] = useState("preventive");
  const [maintDesc, setMaintDesc] = useState("");
  const [maintCost, setMaintCost] = useState("");
  const [maintDate, setMaintDate] = useState(new Date().toISOString().split("T")[0]);
  const [editingMaintId, setEditingMaintId] = useState<number | null>(null);
  const [editMaintType, setEditMaintType] = useState("preventive");
  const [editMaintDesc, setEditMaintDesc] = useState("");
  const [editMaintCost, setEditMaintCost] = useState("");
  const [editMaintDate, setEditMaintDate] = useState("");
  const [editMaintStatus, setEditMaintStatus] = useState("scheduled");

  // Assigned operators (UserMachine — used when no workflow tags)
  const [assignedUsers, setAssignedUsers] = useState<MachineAssignedUser[]>([]);
  const [selectedOperatorIds, setSelectedOperatorIds] = useState<number[]>([]);
  const [eligibleOperators, setEligibleOperators] = useState<Employee[]>([]);
  const [isEditingOperators, setIsEditingOperators] = useState(false);
  const [savingOperators, setSavingOperators] = useState(false);

  useEffect(() => {
    if (activeTab) {
      const next = new URLSearchParams(searchParams);
      next.set("tab", activeTab);
      setSearchParams(next, { replace: true });
    }
  }, [activeTab]);

  const loadAll = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [m, vars, s, maintRecords, operators, employees] = await Promise.all([
        machineService.getById(id),
        machineService.getCostVariables(id),
        machineService.getShifts(id),
        machineService.getMaintenance(id),
        machineService.getAssignedUsers(id),
        employeeService.getAll(),
      ]);
      setMachine(m);
      setNotesText(m?.description || "");
      setCostVars(vars);
      setShifts(s);
      setMaintenance(maintRecords);
      setAssignedUsers(operators);
      setSelectedOperatorIds(operators.map((u) => u.id));
      const eligible = employees.filter(
        (emp) =>
          emp.role === "machinist" ||
          ((emp.role === "admin" || emp.role === "director") && !!emp.alsoMachinistApprovedAt)
      );
      setEligibleOperators(eligible);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load machine detail page");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [id]);

  const applyMachineFromUpload = (updated?: MachineDetail | null, filePath?: string) => {
    if (updated) {
      setMachine(updated);
      return;
    }
    if (filePath) {
      setMachine((prev) => (prev ? { ...prev, imageUrl: filePath } : prev));
    }
  };

  const handleMainPhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !machine) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file (JPG, PNG, or WebP)");
      e.target.value = "";
      return;
    }
    setUploadingPhoto(true);
    try {
      const res = await machineService.uploadImage(machine.id, file, "main");
      applyMachineFromUpload(res.machine as MachineDetail | undefined, res.filePath);
      showSuccessToast("Machine photo updated — shows on Scheduling and Machinist login");
      void loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to upload photo");
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  };

  const handleGalleryPhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !machine) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file (JPG, PNG, or WebP)");
      e.target.value = "";
      return;
    }
    setUploadingGallery(true);
    try {
      const res = await machineService.uploadImage(machine.id, file, "gallery");
      applyMachineFromUpload(res.machine as MachineDetail | undefined, res.filePath);
      showSuccessToast("Gallery image added");
      void loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to upload image");
    } finally {
      setUploadingGallery(false);
      e.target.value = "";
    }
  };

  const handleSaveNotes = async () => {
    if (!id || !machine) return;
    setSavingNotes(true);
    try {
      const updated = await machineService.update(id, { description: notesText });
      setMachine((prev) => (prev ? { ...prev, description: updated.description } : null));
      setIsEditingNotes(false);
      showSuccessToast("Machine notes updated");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update machine notes");
    } finally {
      setSavingNotes(false);
    }
  };

  // Cost Calculator Handlers
  const handleAddCostVar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !newVarLabel.trim() || !newVarPrice.trim()) return;
    try {
      const added = await machineService.addCostVariable(id, {
        label: newVarLabel,
        price: Number(newVarPrice),
      });
      setCostVars([...costVars, added]);
      setNewVarLabel("");
      setNewVarPrice("");
      showSuccessToast("Cost variable added");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to add cost variable");
    }
  };

  const handleUpdateCostVar = async (varId: number) => {
    if (!id || !editVarLabel.trim() || !editVarPrice.trim()) return;
    try {
      const updated = await machineService.updateCostVariable(id, varId, {
        label: editVarLabel,
        price: Number(editVarPrice),
      });
      setCostVars(costVars.map((v) => (v.id === varId ? updated : v)));
      setEditingVarId(null);
      showSuccessToast("Cost variable updated");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update cost variable");
    }
  };

  const handleDeleteCostVar = (varId: number) => {
    showConfirmModal({
      title: "Remove Cost Variable?",
      message: "Are you sure you want to remove this cost calculation factor?",
      confirmText: "Delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        if (!id) return;
        try {
          await machineService.deleteCostVariable(id, varId);
          setCostVars(costVars.filter((v) => v.id !== varId));
          showSuccessToast("Cost variable removed");
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to delete cost variable");
        }
      },
    });
  };

  // Shift Handlers
  const handleAddShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      const added = await machineService.createShift(id, {
        dayOfWeek: newShiftDay,
        startTime: formatShiftTime(newShiftStart),
        endTime: formatShiftTime(newShiftEnd),
        isActive: true,
      });
      setShifts([...shifts, added]);
      showSuccessToast("Shift added");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to add shift schedule");
    }
  };

  const handleUpdateShift = async (shiftId: number) => {
    if (!id) return;
    try {
      const updated = await machineService.updateShift(id, shiftId, {
        dayOfWeek: editShiftDay,
        startTime: formatShiftTime(editShiftStart),
        endTime: formatShiftTime(editShiftEnd),
        isActive: true,
      });
      setShifts(shifts.map((s) => (s.id === shiftId ? updated : s)));
      setEditingShiftId(null);
      showSuccessToast("Shift updated");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update shift");
    }
  };

  const handleDeleteShift = (shiftId: number) => {
    showConfirmModal({
      title: "Remove Shift?",
      message: "Are you sure you want to delete this shift schedule for this machine?",
      confirmText: "Delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        if (!id) return;
        try {
          await machineService.deleteShift(id, shiftId);
          setShifts(shifts.filter((s) => s.id !== shiftId));
          showSuccessToast("Shift deleted");
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to delete shift");
        }
      },
    });
  };

  // Maintenance Handlers
  const handleAddMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !maintDesc.trim()) return;
    try {
      const added = await machineService.createMaintenance(id, {
        type: maintType,
        description: maintDesc,
        cost: Number(maintCost) || 0,
        scheduledAt: maintDate,
        status: "scheduled",
      });
      setMaintenance([added, ...maintenance]);
      setMaintDesc("");
      setMaintCost("");
      showSuccessToast("Maintenance scheduled");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save maintenance record");
    }
  };

  const handleUpdateMaintenance = async (recordId: number) => {
    if (!id || !editMaintDesc.trim()) return;
    try {
      const updated = await machineService.updateMaintenance(id, recordId, {
        type: editMaintType,
        description: editMaintDesc,
        cost: Number(editMaintCost) || 0,
        scheduledAt: editMaintDate,
        status: editMaintStatus,
      });
      setMaintenance(maintenance.map((m) => (m.id === recordId ? updated : m)));
      setEditingMaintId(null);
      showSuccessToast("Maintenance log updated");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update maintenance log");
    }
  };

  const handleMarkMaintenanceComplete = async (record: MaintenanceRecord) => {
    if (!id) return;
    try {
      const updated = await machineService.updateMaintenance(id, record.id, {
        type: record.type,
        description: record.description,
        cost: record.cost,
        scheduledAt: String(record.scheduledAt).slice(0, 10),
        status: "completed",
      });
      setMaintenance(maintenance.map((m) => (m.id === record.id ? updated : m)));
      showSuccessToast("Maintenance marked as completed");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to complete maintenance log");
    }
  };

  const handleDeleteMaintenance = (recordId: number) => {
    showConfirmModal({
      title: "Delete Maintenance Log?",
      message: "This action cannot be undone. Remove this maintenance entry?",
      confirmText: "Delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        if (!id) return;
        try {
          await machineService.deleteMaintenance(id, recordId);
          setMaintenance(maintenance.filter((m) => m.id !== recordId));
          showSuccessToast("Maintenance record deleted");
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to delete maintenance log");
        }
      },
    });
  };

  const handleSaveOperators = async () => {
    if (!id) return;
    setSavingOperators(true);
    try {
      const result = await machineService.setAssignedUsers(id, selectedOperatorIds);
      setAssignedUsers(result.users);
      setSelectedOperatorIds(result.users.map((u) => u.id));
      setIsEditingOperators(false);
      if (result.message?.includes("skipped")) {
        toast(result.message, { icon: "⚠️" });
      } else {
        showSuccessToast("Machine operators updated");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update machine operators");
    } finally {
      setSavingOperators(false);
    }
  };

  const handleDeleteMachine = () => {
    if (!id || !machine) return;
    showConfirmModal({
      title: `Delete Machine "${machine.name}"?`,
      message: "Are you sure you want to permanently delete this machine? This action cannot be undone.",
      confirmText: "Delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        try {
          await machineService.delete(id);
          showSuccessToast("Machine deleted successfully");
          navigate("/scheduling");
        } catch (err: any) {
          toast.error(
            err?.response?.data?.message ||
              "This machine is currently assigned to a job and cannot be deleted."
          );
        }
      },
    });
  };

  const totalHourlyCost = useMemo(() => {
    return costVars.reduce((sum, v) => sum + Number(v.price || 0), 0);
  }, [costVars]);

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex items-center justify-center h-full p-12">
          <Loader2 className="w-10 h-10 text-[#A00000] animate-spin" />
        </div>
      </DashboardLayout>
    );
  }

  if (!machine) {
    return (
      <DashboardLayout hideHeader>
        <div className="p-12 text-center text-gray-500">Machine profile not found.</div>
      </DashboardLayout>
    );
  }

  const accentColor = getColorForEntity(machine.id);

  return (
    <DashboardLayout hideHeader>
      <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1600px] mx-auto space-y-6 pb-10">
        {/* Navigation row */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate("/scheduling")}
            className="flex items-center gap-2 text-sm font-semibold text-[#A00000] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Scheduling
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(`/scheduling/machines/edit/${machine.id}`)}
              className="flex items-center gap-1.5 px-4 py-2 border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-bold rounded-xl transition-colors bg-white shadow-sm"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Machine
            </button>
            <button
              type="button"
              onClick={handleDeleteMachine}
              className="flex items-center gap-1.5 px-4 py-2 border border-red-200 hover:bg-red-50 text-red-700 text-xs font-bold rounded-xl transition-colors bg-white shadow-sm"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Machine
            </button>
          </div>
        </div>

        {/* Machine Header Profile Panel */}
        <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6 md:p-8 flex flex-col md:flex-row gap-6 items-start md:items-center">
          <div className="flex flex-col items-center gap-3 shrink-0">
            <div className="relative group">
              <EntityAvatar
                imageUrl={machine.imageUrl || machine.galleryImages?.[0] || null}
                name={machine.name}
                size="xl"
                accentColor={accentColor}
              />
              {uploadingPhoto && (
                <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40">
                  <Loader2 className="w-8 h-8 text-white animate-spin" />
                </div>
              )}
            </div>
            <input
              ref={mainPhotoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(e) => void handleMainPhotoSelected(e)}
            />
            <input
              ref={galleryPhotoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(e) => void handleGalleryPhotoSelected(e)}
            />
            <div className="flex flex-col gap-1.5 w-full min-w-[9rem]">
              <button
                type="button"
                disabled={uploadingPhoto || uploadingGallery}
                onClick={() => mainPhotoInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
              >
                <Camera className="w-3.5 h-3.5 text-[#A00000]" />
                {uploadingPhoto ? "Uploading…" : "Upload main photo"}
              </button>
              <button
                type="button"
                disabled={uploadingPhoto || uploadingGallery}
                onClick={() => galleryPhotoInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-gray-300 bg-gray-50 px-3 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 disabled:opacity-60"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                {uploadingGallery ? "Uploading…" : "Add gallery image"}
              </button>
            </div>
            <p className="text-[10px] text-gray-400 text-center max-w-[11rem] leading-snug">
              Main photo is used on Scheduling and the Machinist shop-floor login cards.
            </p>
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-[#1F192F]">{machine.name}</h1>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                machine.isActive ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
              }`}>
                {machine.isActive ? "Active" : "Inactive"}
              </span>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-gray-500 font-semibold">
              <div className="flex items-center gap-1">
                <Hammer className="w-4 h-4 text-gray-400" />
                <span>{machine.machineType || "Machinery"}</span>
              </div>
              <div className="flex items-center gap-1">
                <MapPin className="w-4 h-4 text-gray-400" />
                <span>{machine.location || "Default Location"}</span>
              </div>
              <div className="flex items-center gap-1">
                <Coins className="w-4 h-4 text-gray-400" />
                <span>Total Cost: £{totalHourlyCost.toFixed(2)}/hr</span>
              </div>
            </div>
          </div>
        </div>

        {/* Assigned Operators — direct machine assignment when workflow tags are not used */}
        <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6 md:p-8 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-[#A00000]" />
                <h2 className="text-lg font-bold text-[#1F192F]">Assigned Operators</h2>
              </div>
              <p className="text-xs text-gray-500 mt-1 max-w-2xl">
                Assign machinists directly to this machine when you are not using workflow tags.
                Only assigned operators can start setup and runtime; once started, only that operator
                can pause or complete it. With no assignees, any machinist can run the machine.
                First-Off can be approved by anyone except the person who ran setup.
              </p>
            </div>
            {!isEditingOperators ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedOperatorIds(assignedUsers.map((u) => u.id));
                  setIsEditingOperators(true);
                }}
                className="flex items-center gap-1.5 px-4 py-2 border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-bold rounded-xl transition-colors bg-white shadow-sm"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {assignedUsers.length ? "Edit Operators" : "Assign Operators"}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOperatorIds(assignedUsers.map((u) => u.id));
                    setIsEditingOperators(false);
                  }}
                  className="px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50 rounded-xl border border-gray-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveOperators}
                  disabled={savingOperators}
                  className="flex items-center gap-1.5 px-4 py-2 bg-[#A00000] text-white text-xs font-bold rounded-xl hover:bg-[#8A0000] disabled:opacity-60"
                >
                  {savingOperators ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save
                </button>
              </div>
            )}
          </div>

          {isEditingOperators ? (
            <div className="max-h-52 overflow-y-auto rounded-2xl border border-gray-200 p-3 bg-gray-50">
              {eligibleOperators.length === 0 ? (
                <p className="text-xs text-gray-400">No eligible machinists found. Add machinists in Employees first.</p>
              ) : (
                eligibleOperators.map((emp) => (
                  <label
                    key={emp.id}
                    className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer py-1.5"
                  >
                    <input
                      type="checkbox"
                      checked={selectedOperatorIds.includes(emp.id)}
                      onChange={() => {
                        setSelectedOperatorIds((prev) =>
                          prev.includes(emp.id) ? prev.filter((uid) => uid !== emp.id) : [...prev, emp.id]
                        );
                      }}
                      className="rounded border-gray-300 text-[#A00000] focus:ring-[#A00000]"
                    />
                    <span className="font-medium">{emp.fullName}</span>
                    <span className="text-[10px] text-gray-400 uppercase">
                      {emp.role === "machinist"
                        ? "Machinist"
                        : emp.alsoMachinistApprovedAt
                          ? `${emp.role} & Machinist`
                          : emp.role}
                    </span>
                  </label>
                ))
              )}
            </div>
          ) : assignedUsers.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {assignedUsers.map((u) => (
                <span
                  key={u.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-50 border border-sky-200 text-xs font-semibold text-sky-900"
                >
                  {u.fullName}
                  <span className="text-[10px] font-normal text-sky-700 uppercase">
                    {u.role === "machinist" ? "Machinist" : u.alsoMachinistApproved ? `${u.role} & Machinist` : u.role}
                  </span>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-400 italic">No operators assigned yet.</p>
          )}
        </div>


        {/* Navigation Tabs */}
        <div className="flex border-b border-gray-100 overflow-x-auto gap-2 scrollbar-none">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-5 py-3 border-b-2 font-bold text-sm whitespace-nowrap transition-all ${
                activeTab === t.id
                  ? "border-[#A00000] text-[#A00000]"
                  : "border-transparent text-gray-400 hover:text-gray-600"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Contents */}
        <div className="min-h-[400px]">
          {activeTab === "notes" && (
            <div className="bg-white rounded-[24px] border border-gray-100 p-6 md:p-8 space-y-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-[#1F192F]">Notes & Remarks</h2>
                  <p className="text-xs text-gray-400">Manage technical details and documentation for {machine.name}</p>
                </div>
                {!isEditingNotes && (
                  <button
                    type="button"
                    onClick={() => {
                      setNotesText(machine.description || "");
                      setIsEditingNotes(true);
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 bg-[#A00000] text-white text-xs font-bold rounded-xl transition-colors hover:bg-[#8A0000]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    {machine.description ? "Edit Notes" : "Add Notes"}
                  </button>
                )}
              </div>

              {isEditingNotes ? (
                <div className="space-y-4">
                  <textarea
                    value={notesText}
                    onChange={(e) => setNotesText(e.target.value)}
                    placeholder="Technical notes, manufacturer details or remarks..."
                    className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] p-4 outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] min-h-[160px] bg-gray-50/50"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setNotesText(machine.description || "");
                        setIsEditingNotes(false);
                      }}
                      disabled={savingNotes}
                      className="px-4 py-2 border border-gray-200 hover:bg-gray-50 text-gray-600 text-xs font-bold rounded-xl transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveNotes}
                      disabled={savingNotes}
                      className="flex items-center gap-1.5 px-4 py-2 bg-[#A00000] hover:bg-[#8A0000] text-white text-xs font-bold rounded-xl transition-colors disabled:opacity-50"
                    >
                      {savingNotes ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      Save Notes
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-5 rounded-2xl bg-gray-50/60 border border-gray-100 text-sm font-medium text-gray-700 leading-relaxed whitespace-pre-wrap min-h-[80px]">
                  {machine.description ? (
                    <span>{machine.description}</span>
                  ) : (
                    <span className="text-gray-400 italic">No notes or description provided for this machine yet. Click "Add Notes" above to add details.</span>
                  )}
                </div>
              )}
            </div>
          )}
          {activeTab === "specifications" && (
            <div className="bg-white rounded-[24px] border border-gray-100 p-6 md:p-8 space-y-6 shadow-sm">
              <h2 className="text-lg font-bold text-[#1F192F]">Technical Specifications</h2>
              {machine.specifications && getFlatItems(machine.specifications).length > 0 ? (
                <div className="flex flex-col gap-3">
                  {getFlatItems(machine.specifications).map((s: any, idx: number) => (
                    <div
                      key={idx}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 border border-gray-100 rounded-xl px-4 py-3 bg-gray-50/50"
                    >
                      <span className="text-sm font-semibold text-gray-500">{s.label || s.title || "Spec"}</span>
                      <span className="text-sm font-bold text-[#1F192F]">{s.value || "—"}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-400">No specifications defined.</p>
              )}
            </div>
          )}

          {activeTab === "characteristics" && (
            <div className="bg-white rounded-[24px] border border-gray-100 p-6 md:p-8 space-y-6 shadow-sm">
              <h2 className="text-lg font-bold text-[#1F192F]">Operational Characteristics</h2>
              {machine.characteristics && getFlatItems(machine.characteristics).length > 0 ? (
                <div className="flex flex-col gap-3">
                  {getFlatItems(machine.characteristics).map((c: any, idx: number) => (
                    <div
                      key={idx}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 border border-gray-100 rounded-xl px-4 py-3 bg-gray-50/50"
                    >
                      <span className="text-sm font-semibold text-gray-500">
                        {c.label || c.title || "Characteristic"}
                      </span>
                      <span className="text-sm font-bold text-[#1F192F]">{c.value || "—"}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-400">No operational characteristics defined.</p>
              )}
            </div>
          )}

          {activeTab === "cost-calculator" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Cost Factors list */}
              <div className="lg:col-span-2 bg-white rounded-[24px] border border-gray-100 p-6 md:p-8 space-y-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-[#1F192F]">Cost Variables</h2>
                  <span className="text-sm font-bold text-gray-500 bg-gray-50 px-3 py-1 rounded-lg">
                    Hourly rate: £{totalHourlyCost.toFixed(2)}/hr
                  </span>
                </div>

                <div className="divide-y divide-gray-55">
                  {costVars.length === 0 ? (
                    <p className="text-sm text-gray-400 py-6">No cost variables added yet.</p>
                  ) : (
                    costVars.map((v) => (
                      <div key={v.id} className="py-4 flex items-center justify-between gap-4">
                        {editingVarId === v.id ? (
                          <div className="flex-1 flex gap-2 items-center">
                            <input
                              type="text"
                              value={editVarLabel}
                              onChange={(e) => setEditVarLabel(e.target.value)}
                              className="text-xs font-bold border border-gray-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-[#A00000]"
                            />
                            <input
                              type="number"
                              value={editVarPrice}
                              onChange={(e) => setEditVarPrice(e.target.value)}
                              className="text-xs font-bold border border-gray-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-[#A00000] w-20"
                            />
                            <button
                              type="button"
                              onClick={() => handleUpdateCostVar(v.id)}
                              className="px-3 py-1.5 bg-[#A00000] text-white text-xs font-bold rounded-lg"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingVarId(null)}
                              className="px-3 py-1.5 border border-gray-200 text-gray-600 text-xs font-bold rounded-lg"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-gray-900">{v.label}</p>
                              <p className="text-xs text-gray-500 mt-1">Factor ID: #{v.id} (Cost Factor: {v.label})</p>
                            </div>
                            <div className="flex items-center gap-4">
                              <span className="text-sm font-bold text-gray-800">£{Number(v.price).toFixed(2)}/hr</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingVarId(v.id);
                                  setEditVarLabel(v.label);
                                  setEditVarPrice(String(v.price));
                                }}
                                className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-50 rounded-lg transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCostVar(v.id)}
                                className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Add factor form */}
              <div className="bg-white rounded-[24px] border border-gray-100 p-6 md:p-8 space-y-6 shadow-sm h-fit">
                <h3 className="text-md font-bold text-[#1F192F]">Add Cost Factor</h3>
                <form onSubmit={handleAddCostVar} className="space-y-4">
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                      Factor Label / Name
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Operator Wages, Power Supply"
                      value={newVarLabel}
                      onChange={(e) => setNewVarLabel(e.target.value)}
                      className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                      Hourly Rate (£/hr)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="0.00"
                      value={newVarPrice}
                      onChange={(e) => setNewVarPrice(e.target.value)}
                      className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full bg-[#A00000] hover:bg-[#8A0000] text-white text-xs font-bold py-3 rounded-xl transition-colors"
                  >
                    Add Factor
                  </button>
                </form>
              </div>
            </div>
          )}

          {activeTab === "shifts" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Active Shifts */}
              <div className="lg:col-span-2 bg-white rounded-[24px] border border-gray-100 p-6 md:p-8 space-y-6 shadow-sm">
                <h2 className="text-lg font-bold text-[#1F192F]">Weekly Shifts</h2>
                <div className="divide-y divide-gray-100">
                  {shifts.length === 0 ? (
                    <p className="text-sm text-gray-400 py-6">No custom shifts assigned. Default is 24/7 coverage.</p>
                  ) : (
                    shifts.map((s) => (
                      <div key={s.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        {editingShiftId === s.id ? (
                          <div className="flex-1 flex flex-wrap gap-2 items-end">
                            <div>
                              <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Day</label>
                              <select
                                value={editShiftDay}
                                onChange={(e) => setEditShiftDay(e.target.value)}
                                className="text-xs font-semibold border border-gray-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-[#A00000] bg-white capitalize"
                              >
                                {["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((d) => (
                                  <option key={d} value={d}>{d}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Start</label>
                              <input
                                type="time"
                                step={60}
                                value={formatShiftTime(editShiftStart)}
                                onChange={(e) => setEditShiftStart(formatShiftTime(e.target.value))}
                                className="text-xs font-semibold border border-gray-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-[#A00000]"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">End</label>
                              <input
                                type="time"
                                step={60}
                                value={formatShiftTime(editShiftEnd)}
                                onChange={(e) => setEditShiftEnd(formatShiftTime(e.target.value))}
                                className="text-xs font-semibold border border-gray-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-[#A00000]"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleUpdateShift(s.id)}
                              className="px-3 py-1.5 bg-[#A00000] text-white text-xs font-bold rounded-lg"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingShiftId(null)}
                              className="px-3 py-1.5 border border-gray-200 text-gray-600 text-xs font-bold rounded-lg"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-3 min-w-0">
                              <Calendar className="w-5 h-5 text-gray-400 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-gray-900 capitalize">{s.dayOfWeek}</p>
                                <p className="text-sm font-semibold text-[#1F192F] mt-0.5 tracking-wide">
                                  Shift ID: #{s.id}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 sm:gap-3">
                              <span className="text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-100 px-3 py-1 rounded-lg flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-gray-400" />
                                {formatShiftTime(s.startTime)} - {formatShiftTime(s.endTime)}
                              </span>
                              <button
                                type="button"
                                title="Edit shift"
                                onClick={() => {
                                  setEditingShiftId(s.id);
                                  setEditShiftDay(s.dayOfWeek);
                                  setEditShiftStart(formatShiftTime(s.startTime));
                                  setEditShiftEnd(formatShiftTime(s.endTime));
                                }}
                                className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-50 rounded-lg transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteShift(s.id)}
                                className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Add Shift form */}
              <div className="bg-white rounded-[24px] border border-gray-100 p-6 md:p-8 space-y-6 shadow-sm h-fit">
                <h3 className="text-md font-bold text-[#1F192F]">Add Shift Schedule</h3>
                <form onSubmit={handleAddShift} className="space-y-4">
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                      Day of Week
                    </label>
                    <select
                      value={newShiftDay}
                      onChange={(e) => setNewShiftDay(e.target.value)}
                      className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000] bg-white"
                    >
                      <option value="monday">Monday</option>
                      <option value="tuesday">Tuesday</option>
                      <option value="wednesday">Wednesday</option>
                      <option value="thursday">Thursday</option>
                      <option value="friday">Friday</option>
                      <option value="saturday">Saturday</option>
                      <option value="sunday">Sunday</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                        Start Time
                      </label>
                      <input
                        type="time"
                        required
                        step={60}
                        value={formatShiftTime(newShiftStart)}
                        onChange={(e) => setNewShiftStart(formatShiftTime(e.target.value))}
                        className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                        End Time
                      </label>
                      <input
                        type="time"
                        required
                        step={60}
                        value={formatShiftTime(newShiftEnd)}
                        onChange={(e) => setNewShiftEnd(formatShiftTime(e.target.value))}
                        className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full bg-[#A00000] hover:bg-[#8A0000] text-white text-xs font-bold py-3 rounded-xl transition-colors"
                  >
                    Save Shift
                  </button>
                </form>
              </div>
            </div>
          )}

          {activeTab === "maintenance" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Maintenance Log */}
              <div className="lg:col-span-2 bg-white rounded-[24px] border border-gray-100 p-6 md:p-8 space-y-6 shadow-sm">
                <h2 className="text-lg font-bold text-[#1F192F]">Maintenance History</h2>
                <div className="space-y-4">
                  {maintenance.length === 0 ? (
                    <p className="text-sm text-gray-400 py-6">No maintenance logs found.</p>
                  ) : (
                    maintenance.map((m) => {
                      const isCompleted = (m.status || "").toLowerCase() === "completed";
                      const dateValue = m.scheduledAt
                        ? String(m.scheduledAt).slice(0, 10)
                        : new Date().toISOString().slice(0, 10);
                      return (
                      <div key={m.id} className="p-4 border border-gray-100 rounded-2xl space-y-3">
                        {editingMaintId === m.id ? (
                          <div className="space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Type</label>
                                <select
                                  value={editMaintType}
                                  onChange={(e) => setEditMaintType(e.target.value)}
                                  className="w-full text-xs font-semibold rounded-lg border border-gray-200 px-2.5 py-1.5 bg-white"
                                >
                                  <option value="preventive">Preventive</option>
                                  <option value="repair">Repair</option>
                                  <option value="inspection">Inspection</option>
                                </select>
                              </div>
                              <div>
                                <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Status</label>
                                <select
                                  value={editMaintStatus}
                                  onChange={(e) => setEditMaintStatus(e.target.value)}
                                  className="w-full text-xs font-semibold rounded-lg border border-gray-200 px-2.5 py-1.5 bg-white"
                                >
                                  <option value="scheduled">Scheduled</option>
                                  <option value="completed">Completed</option>
                                </select>
                              </div>
                              <div>
                                <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Date</label>
                                <input
                                  type="date"
                                  value={editMaintDate}
                                  onChange={(e) => setEditMaintDate(e.target.value)}
                                  className="w-full text-xs font-semibold rounded-lg border border-gray-200 px-2.5 py-1.5"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Cost (£)</label>
                                <input
                                  type="number"
                                  value={editMaintCost}
                                  onChange={(e) => setEditMaintCost(e.target.value)}
                                  className="w-full text-xs font-semibold rounded-lg border border-gray-200 px-2.5 py-1.5"
                                />
                              </div>
                            </div>
                            <textarea
                              value={editMaintDesc}
                              onChange={(e) => setEditMaintDesc(e.target.value)}
                              className="w-full text-xs font-semibold rounded-lg border border-gray-200 px-2.5 py-1.5 min-h-[70px]"
                            />
                            <div className="flex gap-2 justify-end">
                              <button
                                type="button"
                                onClick={() => setEditingMaintId(null)}
                                className="px-3 py-1.5 border border-gray-200 text-gray-600 text-xs font-bold rounded-lg"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateMaintenance(m.id)}
                                className="px-3 py-1.5 bg-[#A00000] text-white text-xs font-bold rounded-lg"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex gap-3 min-w-0">
                              <Wrench className="w-5 h-5 text-gray-400 shrink-0 mt-0.5" />
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-bold text-gray-900 capitalize">{m.type}</span>
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                                      isCompleted
                                        ? "text-green-700 bg-green-50"
                                        : "text-amber-700 bg-amber-50"
                                    }`}
                                  >
                                    {m.status || "scheduled"}
                                  </span>
                                </div>
                                <p className="text-xs text-gray-600">{m.description}</p>
                                <p className="text-[10px] text-gray-400">
                                  Scheduled: {new Date(m.scheduledAt).toLocaleDateString("en-GB")}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-xs font-bold text-gray-800">£{Number(m.cost).toFixed(2)}</span>
                              {!isCompleted && (
                                <button
                                  type="button"
                                  title="Mark completed"
                                  onClick={() => handleMarkMaintenanceComplete(m)}
                                  className="px-2 py-1 text-[10px] font-bold rounded-lg bg-green-50 text-green-700 hover:bg-green-100"
                                >
                                  Complete
                                </button>
                              )}
                              <button
                                type="button"
                                title="Edit log"
                                onClick={() => {
                                  setEditingMaintId(m.id);
                                  setEditMaintType(m.type);
                                  setEditMaintDesc(m.description);
                                  setEditMaintCost(String(m.cost ?? 0));
                                  setEditMaintDate(dateValue);
                                  setEditMaintStatus(isCompleted ? "completed" : "scheduled");
                                }}
                                className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-50 rounded-lg transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteMaintenance(m.id)}
                                className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Log Entry form */}
              <div className="bg-white rounded-[24px] border border-gray-100 p-6 md:p-8 space-y-6 shadow-sm h-fit">
                <h3 className="text-md font-bold text-[#1F192F]">Log Maintenance Activity</h3>
                <form onSubmit={handleAddMaintenance} className="space-y-4">
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                      Type
                    </label>
                    <select
                      value={maintType}
                      onChange={(e) => setMaintType(e.target.value)}
                      className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000] bg-white"
                    >
                      <option value="preventive">Preventive</option>
                      <option value="repair">Repair</option>
                      <option value="inspection">Inspection</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                      Description
                    </label>
                    <textarea
                      required
                      placeholder="Describe what was repaired or checked..."
                      value={maintDesc}
                      onChange={(e) => setMaintDesc(e.target.value)}
                      className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000] min-h-[80px]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                        Cost (£)
                      </label>
                      <input
                        type="number"
                        placeholder="0"
                        value={maintCost}
                        onChange={(e) => setMaintCost(e.target.value)}
                        className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                        Date
                      </label>
                      <input
                        type="date"
                        required
                        value={maintDate}
                        onChange={(e) => setMaintDate(e.target.value)}
                        className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full bg-[#A00000] hover:bg-[#8A0000] text-white text-xs font-bold py-3 rounded-xl transition-colors"
                  >
                    Schedule Maintenance
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
};
