import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { UnsavedChangesGuard } from "../../components/ui/UnsavedChangesGuard";

// NOTE: Jobs in this system are created automatically from Sales Orders via the
// "Convert to Production" flow. This form is for editing existing job properties.
// For new job scheduling, use the Scheduling module.

export const JobForm: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [isDirty, setIsDirty] = useState(false);
  const [quantity, setQuantity] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (id) {
      fetch(`/api/jobs/${id}`)
        .then((res) => {
          if (!res.ok) throw new Error("Failed to fetch job");
          return res.json();
        })
        .then((data) => {
          const job = data.job || data;
          setQuantity(job.quantity || "");
          setNotes(job.notes || "");
        })
        .catch((err) => setMessage(`Error: ${err.message}`));
    }
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) {
      setMessage("Error: Jobs must be created via the Sales Order → Convert to Production flow.");
      return;
    }
    setLoading(true);
    setMessage(null);

    try {
      const res = await fetch(`/api/jobs/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity: Number(quantity), notes }),
      });
      const data = await res.json();
      if (res.ok) {
        setIsDirty(false);
        setMessage("Job updated successfully!");
        setTimeout(() => navigate("/jobs"), 1500);
      } else {
        throw new Error(data.message || "Failed to update job");
      }
    } catch (err: any) {
      setMessage(`Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout>
      <UnsavedChangesGuard isDirty={isDirty} />
      <div className="p-6 max-w-2xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{id ? "Edit Job" : "Manufacturing Jobs"}</h1>
          <p className="text-sm text-gray-500 mt-1">
            {id
              ? "Update job quantity and routing notes"
              : "Jobs are created automatically when a Sales Order is converted to production."}
          </p>
        </div>

        {!id ? (
          <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm text-center space-y-4">
            <div className="text-gray-500 text-sm">
              To create a new manufacturing job, go to a Sales Order and use the "Convert to Production" button.
            </div>
            <button
              onClick={() => navigate("/sales-orders")}
              className="px-4 py-2 bg-red-700 hover:bg-red-800 text-white rounded-lg text-sm font-semibold transition-colors"
            >
              Go to Sales Orders
            </button>
          </div>
        ) : (
          <form 
            onSubmit={handleSubmit} 
            className="space-y-6 bg-white p-6 rounded-xl border border-gray-200 shadow-sm"
            onChangeCapture={() => setIsDirty(true)}
          >
            {message && (
              <div className={`p-4 rounded-lg text-sm font-semibold ${message.startsWith("Error") ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}>
                {message}
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-gray-700">Quantity to Manufacture</label>
              <input
                type="number"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                placeholder="0"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700">Job Notes</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                rows={4}
                placeholder="Provide manufacturing specs or special notes"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate("/jobs")}
                className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 bg-red-700 hover:bg-red-800 text-white rounded-lg text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {loading ? "Saving..." : "Update Job"}
              </button>
            </div>
          </form>
        )}
      </div>
    </DashboardLayout>
  );
};
