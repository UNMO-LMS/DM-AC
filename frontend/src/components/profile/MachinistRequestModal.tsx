import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { profileService } from "../../api/profileService";
import { machineService } from "../../api/machineService";
import type { ScheduleMachine } from "../../types/scheduling.types";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const MachinistRequestModal: React.FC<Props> = ({ isOpen, onClose, onSuccess }) => {
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [machines, setMachines] = useState<ScheduleMachine[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    machineService
      .getAll()
      .then((all) => {
        const filtered = (all || []).filter((m) => {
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
        setMachines(filtered);
      })
      .catch(() => setMachines([]));
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleMachine = (id: number) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async () => {
    if (!password.trim()) {
      toast.error("Password is required");
      return;
    }
    if (!/^\d{4,6}$/.test(pin)) {
      toast.error("Enter a 4–6 digit PIN");
      return;
    }
    if (selected.length === 0) {
      toast.error("Select at least one machine");
      return;
    }
    setSubmitting(true);
    try {
      await profileService.requestMachinistAccess({ password, pin, machineIds: selected });
      toast.success("Machinist access request submitted");
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err instanceof Error ? err.message : "Request failed");
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-[24px] p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <h3 className="text-lg font-semibold mb-2">Request Machinist Access</h3>
        <p className="text-sm text-gray-500 mb-4">
          Confirm your password, choose a shop-floor PIN, and select machines you work on.
        </p>

        <div className="space-y-3">
          <input
            type="password"
            placeholder="Your account password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-4 py-2.5 rounded-full border border-gray-200"
          />
          <input
            type="password"
            inputMode="numeric"
            placeholder="4–6 digit PIN for clock-in / portal"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="w-full px-4 py-2.5 rounded-full border border-gray-200 tracking-widest text-center"
          />
          <div className="border border-gray-100 rounded-[16px] p-3 max-h-48 overflow-y-auto space-y-2">
            {machines.map((m) => (
              <label key={m.id} className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={selected.includes(m.id)}
                  onChange={() => toggleMachine(m.id)}
                />
                {m.name}
              </label>
            ))}
            {machines.length === 0 && (
              <p className="text-sm text-gray-400 text-center py-2">No machines available</p>
            )}
          </div>
        </div>

        <div className="flex gap-3 justify-end mt-6">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-full border">
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="px-4 py-2 rounded-full bg-[#A00000] text-white disabled:opacity-50"
          >
            {submitting ? "Submitting…" : "Submit Request"}
          </button>
        </div>
      </div>
    </div>
  );
};
