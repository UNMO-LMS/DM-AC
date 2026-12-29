import React, { useEffect, useState } from "react";
import { TagGatedSection } from "../../components/shared/TagGatedSection";

export const VisitorLogbook: React.FC = () => {
  const [records, setRecords] = useState<any[]>([]);
  const [visitorName, setVisitorName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [hostName, setHostName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    fetchTodayRecords();
  }, []);

  const fetchTodayRecords = () => {
    fetch("/api/visitor-logbook/today")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.ok) {
          setRecords(data.entries || []);
        }
      })
      .catch(() => {});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch("/api/visitor-logbook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visitor_name: visitorName,
          reason_for_visit: purpose,
          meeting_with: hostName,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setSuccess("Signed in successfully!");
        setVisitorName("");
        setPurpose("");
        setHostName("");
        fetchTodayRecords();
      } else {
        throw new Error(data.message || "Failed to sign in.");
      }
    } catch (err: any) {
      setError(err.message || "Server not reachable.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans">
      <header className="bg-slate-900 text-white py-4 px-6 shadow-md flex justify-between items-center">
        <h1 className="text-xl font-bold tracking-tight">Visitor Logbook Kiosk</h1>
        <span className="bg-[#9F111E] text-xs px-2 py-1 rounded font-semibold uppercase">Reception</span>
      </header>

      <main className="flex-1 p-6 max-w-7xl mx-auto w-full grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
        <TagGatedSection entityType="logbook" sectionKey="visitor_entries" className="contents">
        {/* Sign In Form */}
        <div className="bg-white p-8 rounded-2xl border border-gray-200 shadow-sm space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Guest Sign-In</h2>
            <p className="text-sm text-gray-500 mt-1">Please enter your details below to log your visit</p>
          </div>

          {error && (
            <div className="p-4 rounded-lg bg-red-50 text-red-700 text-sm font-semibold">
              {error}
            </div>
          )}
          {success && (
            <div className="p-4 rounded-lg bg-green-50 text-green-700 text-sm font-semibold">
              {success}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">Visitor Name</label>
              <input
                type="text"
                required
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2.5 text-sm focus:border-red-500 focus:outline-none"
                placeholder="Your Full Name"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Host / Contact Person</label>
              <input
                type="text"
                required
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2.5 text-sm focus:border-red-500 focus:outline-none"
                placeholder="Who are you meeting?"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Purpose of Visit</label>
              <textarea
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2.5 text-sm focus:border-red-500 focus:outline-none"
                rows={4}
                placeholder="e.g. Delivery, Interview, Meeting, Maintenance"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-[#9F111E] hover:bg-red-800 text-white rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 shadow"
            >
              {loading ? "Registering visit..." : "Sign In"}
            </button>
          </form>
        </div>

        {/* Visitors Log List */}
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Today's Visits</h2>
            <p className="text-sm text-gray-500 mt-1">Logged visitors on site</p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            {records.length === 0 ? (
              <div className="text-center py-12 text-gray-400 text-sm">No visitors signed in yet today.</div>
            ) : (
              <div className="divide-y divide-gray-100 max-h-[460px] overflow-y-auto">
                {records.map((record) => (
                  <div key={record.id} className="p-4 flex items-center justify-between gap-3 hover:bg-gray-50 transition-colors">
                    <div className="min-w-0 flex-1">
                      <h4 className="font-bold text-sm text-gray-900">{record.visitor_name}</h4>
                      <p className="text-xs text-gray-500 mt-0.5">Meeting: {record.meeting_with}</p>
                      <p className="text-xs text-gray-400 mt-1 italic">"{record.reason_for_visit}"</p>
                    </div>
                    <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-medium">
                      {record.time_in_display || (record.time_in ? new Date(record.time_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        </TagGatedSection>
      </main>
    </div>
  );
};
