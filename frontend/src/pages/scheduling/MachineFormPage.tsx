import React, { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Loader2, Save, AlertCircle } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { machineService } from "../../api/machineService";
import { showSuccessToast } from "../../components/ui/CustomToast";

export const MachineFormPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isEdit = !!id;
  const categoryFromQuery = searchParams.get("category");
  const initialCategory =
    categoryFromQuery === "process" || categoryFromQuery === "subcontractor" || categoryFromQuery === "machine"
      ? categoryFromQuery
      : "machine";

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form states
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [machineType, setMachineType] = useState("");
  const [category, setCategory] = useState(initialCategory);
  const [status, setStatus] = useState("active");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [capacityPerHour, setCapacityPerHour] = useState("");
  const [setupTimeMinutes, setSetupTimeMinutes] = useState("");
  const [isActive, setIsActive] = useState(true);

  // Specifications list state
  const [specInput, setSpecInput] = useState<{ label: string; value: string }[]>([]);
  const [newSpecLabel, setNewSpecLabel] = useState("");
  const [newSpecValue, setNewSpecValue] = useState("");

  // Characteristics list state
  const [charInput, setCharInput] = useState<{ label: string; value: string }[]>([]);
  const [newCharLabel, setNewCharLabel] = useState("");
  const [newCharValue, setNewCharValue] = useState("");

  useEffect(() => {
    if (!isEdit) return;
    const loadMachine = async () => {
      setLoading(true);
      try {
        const m = await machineService.getById(id);
        setName(m.name || "");
        setCode(m.code || "");
        setMachineType(m.machineType || "");
        setCategory(m.category || "machine");
        setStatus(m.status || "active");
        setLocation(m.location || "");
        setDescription(m.description || "");
        setCapacityPerHour(m.capacityPerHour ? String(m.capacityPerHour) : "");
        setSetupTimeMinutes(m.setupTimeMinutes ? String(m.setupTimeMinutes) : "");
        setIsActive(m.isActive !== false);

        if (m.specifications && Array.isArray(m.specifications)) {
          // Normalize legacy sections structure or key-value items
          const specsList: { label: string; value: string }[] = [];
          m.specifications.forEach((sec: any) => {
            if (Array.isArray(sec.items)) {
              specsList.push(...sec.items);
            } else if (sec.label) {
              specsList.push(sec);
            }
          });
          setSpecInput(specsList);
        }

        if (m.characteristics && Array.isArray(m.characteristics)) {
          const charList: { label: string; value: string }[] = [];
          m.characteristics.forEach((sec: any) => {
            if (Array.isArray(sec.items)) {
              charList.push(...sec.items);
            } else if (sec.label) {
              charList.push(sec);
            }
          });
          setCharInput(charList);
        }
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to load machine data");
        navigate("/scheduling");
      } finally {
        setLoading(false);
      }
    };
    loadMachine();
  }, [id, isEdit]);

  const handleAddSpec = () => {
    if (!newSpecLabel.trim() || !newSpecValue.trim()) return;
    setSpecInput([...specInput, { label: newSpecLabel.trim(), value: newSpecValue.trim() }]);
    setNewSpecLabel("");
    setNewSpecValue("");
  };

  const handleRemoveSpec = (idx: number) => {
    setSpecInput(specInput.filter((_, i) => i !== idx));
  };

  const handleAddChar = () => {
    if (!newCharLabel.trim() || !newCharValue.trim()) return;
    setCharInput([...charInput, { label: newCharLabel.trim(), value: newCharValue.trim() }]);
    setNewCharLabel("");
    setNewCharValue("");
  };

  const handleRemoveChar = (idx: number) => {
    setCharInput(charInput.filter((_, i) => i !== idx));
  };

  const isCapacityInvalid = capacityPerHour !== "" && (isNaN(Number(capacityPerHour)) || Number(capacityPerHour) <= 0);
  const isSetupTimeInvalid = setupTimeMinutes !== "" && (isNaN(Number(setupTimeMinutes)) || Number(setupTimeMinutes) < 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) {
      toast.error("Name and Code are required");
      return;
    }
    if (isCapacityInvalid) {
      toast.error("Capacity must be a positive number (greater than 0)");
      return;
    }
    if (isSetupTimeInvalid) {
      toast.error("Setup time cannot be negative");
      return;
    }
    setSaving(true);
    try {
      // Build normalized payload format expected by backend (blocks/items array structure)
      const specificationsPayload = specInput.length ? [{ title: "Specs", layout: "single", items: specInput }] : null;
      const characteristicsPayload = charInput.length ? [{ title: "Characteristics", layout: "single", items: charInput }] : null;

      const payload = {
        name,
        code,
        machineType,
        category,
        status,
        location,
        description,
        capacityPerHour: capacityPerHour ? Number(capacityPerHour) : null,
        setupTimeMinutes: setupTimeMinutes ? Number(setupTimeMinutes) : 0,
        // Shop-floor resources must stay requestable when Active/Maintenance
        isActive:
          category === "machine" || category === "process"
            ? status === "retired"
              ? false
              : true
            : isActive,
        specifications: specificationsPayload,
        characteristics: characteristicsPayload,
      };

      if (isEdit) {
        await machineService.update(id, payload);
        showSuccessToast("Machine updated successfully");
        navigate(`/scheduling/machines/${id}`);
      } else {
        const created = await machineService.create(payload);
        showSuccessToast("Machine created successfully");
        navigate(`/scheduling/machines/${created.id}`);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save machine");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex items-center justify-center h-full p-12">
          <Loader2 className="w-10 h-10 text-[#A00000] animate-spin" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout hideHeader>
      <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1000px] mx-auto space-y-6 pb-10">
        {/* Navigation back */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate(isEdit ? `/scheduling/machines/${id}` : "/scheduling")}
            className="flex items-center gap-2 text-sm font-semibold text-[#A00000] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to {isEdit ? "Machine detail" : "Scheduling"}
          </button>
        </div>

        <TagGatedSection entityType="machine" sectionKey="machine_setup" entityId={id ? Number(id) : null}>
        <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6 md:p-8 space-y-6">
          <h1 className="text-xl font-bold text-[#1F192F]">
            {isEdit
              ? "Edit Machine"
              : category === "process"
                ? "Add Process"
                : category === "subcontractor"
                  ? "Add Subcontractor"
                  : "Add Machine"}
          </h1>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                  {category === "subcontractor" ? "Vendor Name" : category === "process" ? "Process Name" : "Machine Name"}
                </label>
                <input
                  type="text"
                  required
                  placeholder={category === "subcontractor" ? "e.g. Acme Machining" : "e.g. GA-43SAL EDM Machine"}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000]"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                  {category === "subcontractor" ? "Vendor Code" : category === "process" ? "Process Code" : "Machine Code"}
                </label>
                <input
                  type="text"
                  required
                  placeholder={category === "subcontractor" ? "e.g. VEND001" : "e.g. GA43SAL"}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000]"
                />
              </div>

              {category !== "subcontractor" && (
                <div>
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                    Machine Type / Model
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. EDM Machine"
                    value={machineType}
                    onChange={(e) => setMachineType(e.target.value)}
                    className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000]"
                  />
                </div>
              )}

              <div>
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000] bg-white"
                >
                  <option value="machine">Machine</option>
                  <option value="process">Process</option>
                  <option value="subcontractor">Subcontractor</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000] bg-white"
                >
                  <option value="active">Active</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="retired">Retired</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                  Location
                </label>
                <select
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000] bg-white"
                >
                  <option value="">-- Select Location --</option>
                  {location && !["Ground Floor", "First Floor", "Second Floor", "Assembly Area", "Warehouse", "Toolroom", "Maintenance Shop", "Testing Lab"].includes(location) && (
                    <option value={location}>{location}</option>
                  )}
                  <option value="Ground Floor">Ground Floor</option>
                  <option value="First Floor">First Floor</option>
                  <option value="Second Floor">Second Floor</option>
                  <option value="Assembly Area">Assembly Area</option>
                  <option value="Warehouse">Warehouse</option>
                  <option value="Toolroom">Toolroom</option>
                  <option value="Maintenance Shop">Maintenance Shop</option>
                  <option value="Testing Lab">Testing Lab</option>
                </select>
              </div>

              {category !== "subcontractor" && (
                <>
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                      Capacity (Units per hour)
                    </label>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      placeholder="e.g. 12.00"
                      value={capacityPerHour}
                      onChange={(e) => setCapacityPerHour(e.target.value)}
                      className={`w-full text-xs font-semibold rounded-xl border px-3.5 py-2.5 outline-none transition-colors ${
                        isCapacityInvalid
                          ? "border-red-500 bg-red-50/20 text-red-900 focus:border-red-600"
                          : "border-[#E8E8EA] focus:border-[#A00000]"
                      }`}
                    />
                    {isCapacityInvalid && (
                      <p className="text-[11px] font-semibold text-red-600 mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        Capacity must be a positive number (greater than 0)
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                      Setup Time (minutes)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="e.g. 10"
                      value={setupTimeMinutes}
                      onChange={(e) => setSetupTimeMinutes(e.target.value)}
                      className={`w-full text-xs font-semibold rounded-xl border px-3.5 py-2.5 outline-none transition-colors ${
                        isSetupTimeInvalid
                          ? "border-red-500 bg-red-50/20 text-red-900 focus:border-red-600"
                          : "border-[#E8E8EA] focus:border-[#A00000]"
                      }`}
                    />
                    {isSetupTimeInvalid && (
                      <p className="text-[11px] font-semibold text-red-600 mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        Setup time cannot be negative
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>

            <div>
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                Description / Notes
              </label>
              <textarea
                placeholder="Technical notes, manufacturer details or remarks..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000] min-h-[100px]"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="isActive"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 text-[#A00000] focus:ring-[#A00000] border-gray-300 rounded"
              />
              <label htmlFor="isActive" className="text-xs font-bold text-gray-700">
                {category === "subcontractor" ? "Available for Scheduling" : "Machine Available for Scheduling"}
              </label>
            </div>

            {/* Specifications entry section */}
            <div className="border-t border-gray-100 pt-6 space-y-4">
              <h3 className="text-sm font-bold text-[#1F192F]">Technical Specifications</h3>
              <div className="space-y-3">
                {specInput.map((spec, idx) => (
                  <div key={idx} className="flex items-center justify-between bg-gray-50 border border-gray-100 px-3.5 py-2 rounded-xl text-xs">
                    <span className="font-semibold text-gray-500">{spec.label}</span>
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-[#1F192F]">{spec.value}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSpec(idx)}
                        className="text-gray-400 hover:text-red-600 font-bold"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 items-center">
                <input
                  type="text"
                  placeholder="Spec name (e.g. Voltage)"
                  value={newSpecLabel}
                  onChange={(e) => setNewSpecLabel(e.target.value)}
                  className="flex-1 text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000]"
                />
                <input
                  type="text"
                  placeholder="Spec value (e.g. 240V)"
                  value={newSpecValue}
                  onChange={(e) => setNewSpecValue(e.target.value)}
                  className="flex-1 text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000]"
                />
                <button
                  type="button"
                  onClick={handleAddSpec}
                  className="bg-[#A00000] text-white px-4 py-2.5 rounded-xl text-xs font-bold"
                >
                  Add
                </button>
              </div>
            </div>

            {/* Characteristics entry section */}
            <div className="border-t border-gray-100 pt-6 space-y-4">
              <h3 className="text-sm font-bold text-[#1F192F]">Operational Characteristics</h3>
              <div className="space-y-3">
                {charInput.map((char, idx) => (
                  <div key={idx} className="flex items-center justify-between bg-gray-50 border border-gray-100 px-3.5 py-2 rounded-xl text-xs">
                    <span className="font-semibold text-gray-500">{char.label}</span>
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-[#1F192F]">{char.value}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveChar(idx)}
                        className="text-gray-400 hover:text-red-600 font-bold"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 items-center">
                <input
                  type="text"
                  placeholder="Characteristic name (e.g. Max speed)"
                  value={newCharLabel}
                  onChange={(e) => setNewCharLabel(e.target.value)}
                  className="flex-1 text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000]"
                />
                <input
                  type="text"
                  placeholder="Characteristic value (e.g. 5000rpm)"
                  value={newCharValue}
                  onChange={(e) => setNewCharValue(e.target.value)}
                  className="flex-1 text-xs font-semibold rounded-xl border border-[#E8E8EA] px-3.5 py-2.5 outline-none focus:border-[#A00000]"
                />
                <button
                  type="button"
                  onClick={handleAddChar}
                  className="bg-[#A00000] text-white px-4 py-2.5 rounded-xl text-xs font-bold"
                >
                  Add
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full flex items-center justify-center gap-2 bg-[#A00000] hover:bg-[#8A0000] text-white text-xs font-bold py-3.5 rounded-xl transition-colors disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving Changes…" : "Save Machine Profile"}
            </button>
          </form>
        </div>
        </TagGatedSection>
      </div>
    </DashboardLayout>
  );
};
