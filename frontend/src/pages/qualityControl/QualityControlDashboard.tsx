import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  Edit,
  Trash2,
  FileText,
  Activity
} from "lucide-react";
import toast from "react-hot-toast";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { DataTable, type ColumnDef } from "../../components/ui/DataTable";
import { StatCard, type StatCardData } from "../../components/dashboard/StatCards";
import { useQualityInspections } from "../../hooks/useQualityInspections";
import { qualityService } from "../../api/qualityService";
import { exportToCsv } from "../../lib/exportCsv";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import type { QualityInspection } from "../../types/quality.types";
import { calculateTrendData } from "../../lib/trendUtils";

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—";

// Removed dummy static data arrays

export const QualityControlDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { loading, inspections, summary, refetch } = useQualityInspections();
  const [activeFilter, setActiveFilter] = useState("all");
  const [activeSort, setActiveSort] = useState("recent");
  const [selectedIds, setSelectedIds] = useState<(string | number)[]>([]);

  const handleDelete = (id: number) => {
    showConfirmModal({
      title: "Delete this inspection?",
      message: "This action cannot be undone.",
      confirmText: "Yes, delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        try {
          await qualityService.remove(id);
          showSuccessToast("Inspection deleted");
          refetch();
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to delete inspection");
        }
      },
    });
  };

  const handleBulkDelete = (clearSelection: () => void) => {
    showConfirmModal({
      title: `Delete ${selectedIds.length} selected inspection(s)?`,
      confirmText: "Yes, delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        try {
          await Promise.all(selectedIds.map((id) => qualityService.remove(Number(id))));
          showSuccessToast("Inspections deleted");
          clearSelection();
          refetch();
        } catch {
          toast.error("Some inspections could not be deleted");
        }
      },
    });
  };

  const handleBulkStatus = async (status: string, clearSelection: () => void) => {
    try {
      await Promise.all(selectedIds.map((id) => qualityService.update(Number(id), { status })));
      toast.success(`Moved to ${status}`);
      clearSelection();
      refetch();
    } catch {
      toast.error("Failed to update some inspections");
    }
  };

  const handleOpenAllVendors = () => navigate("/vendors");
  const handleOpenAllItems = () => navigate("/items");

  const trendData = useMemo(() => {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const data = months.map(name => ({ name, passed: 0, pending: 0, failed: 0 }));
    inspections.forEach(i => {
      const d = i.inspectionDate ? new Date(i.inspectionDate) : (i.createdAt ? new Date(i.createdAt) : new Date());
      if (d.getFullYear() === new Date().getFullYear()) {
        const monthIdx = d.getMonth();
        const st = (i.status || "").toLowerCase();
        if (st === "passed") data[monthIdx].passed++;
        else if (st === "failed") data[monthIdx].failed++;
        else data[monthIdx].pending++;
      }
    });
    return data;
  }, [inspections]);

  const typeData = useMemo(() => {
    const types: Record<string, number> = { Final: 0, Incoming: 0, "In-Process": 0, Outgoing: 0 };
    let total = 0;
    inspections.forEach(i => {
      if (i.inspectionType) {
        types[i.inspectionType] = (types[i.inspectionType] || 0) + 1;
        total++;
      }
    });
    if (total === 0) return [
      { name: "Final", value: 0, color: "#A00000" },
      { name: "Incoming", value: 0, color: "#3B82F6" },
      { name: "In Process", value: 0, color: "#8B5CF6" },
      { name: "Outgoing", value: 0, color: "#F59E0B" },
    ];
    return [
      { name: "Final", value: Math.round((types["Final"] / total) * 100), color: "#A00000" },
      { name: "Incoming", value: Math.round((types["Incoming"] / total) * 100), color: "#3B82F6" },
      { name: "In Process", value: Math.round((types["In-Process"] / total) * 100), color: "#8B5CF6" },
      { name: "Outgoing", value: Math.round((types["Outgoing"] / total) * 100), color: "#F59E0B" },
    ];
  }, [inspections]);

  const miniTrendData = useMemo(() => {
    const data = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      let count = 0;
      inspections.forEach(insp => {
        const inspD = insp.inspectionDate ? new Date(insp.inspectionDate) : (insp.createdAt ? new Date(insp.createdAt) : new Date());
        if (inspD.toDateString() === d.toDateString()) count++;
      });
      data.push({ day: d.toLocaleDateString('en-US', { weekday: 'short' }), rate: count });
    }
    return data;
  }, [inspections]);

  const vendorData = useMemo(() => {
    const map = new Map<string, any>();
    inspections.forEach(i => {
      const name = i.inspectorName || "Unknown";
      if (!map.has(name)) {
        map.set(name, { name, insp: 0, passed: 0, failed: 0 });
      }
      const rec = map.get(name);
      rec.insp++;
      const st = (i.status || "").toLowerCase();
      if (st === "passed") rec.passed++;
      if (st === "failed") rec.failed++;
    });
    return Array.from(map.values()).map(r => {
      const passRate = r.insp > 0 ? ((r.passed / r.insp) * 100).toFixed(1) + "%" : "0%";
      const defectRate = r.insp > 0 ? ((r.failed / r.insp) * 100).toFixed(1) + "%" : "0%";
      return { ...r, passRate, defectRate };
    }).slice(0, 5);
  }, [inspections]);

  const itemData = useMemo(() => {
    const map = new Map<string, any>();
    inspections.forEach(i => {
      if (!i.itemNumber) return;
      if (!map.has(i.itemNumber)) {
        map.set(i.itemNumber, { item: i.itemNumber, pn: i.itemNumber, insp: 0, passed: 0, failed: 0, date: i.inspectionDate || i.createdAt || new Date() });
      }
      const rec = map.get(i.itemNumber);
      rec.insp++;
      const st = (i.status || "").toLowerCase();
      if (st === "passed") rec.passed++;
      if (st === "failed") rec.failed++;
      const curDate = new Date(i.inspectionDate || i.createdAt || new Date());
      if (curDate > new Date(rec.date)) {
        rec.date = i.inspectionDate || i.createdAt || new Date();
      }
    });
    return Array.from(map.values()).map(r => {
      const passRate = r.insp > 0 ? ((r.passed / r.insp) * 100).toFixed(1) + "%" : "0%";
      const defectRate = r.insp > 0 ? ((r.failed / r.insp) * 100).toFixed(1) + "%" : "0%";
      return { ...r, passRate, defectRate, date: fmtDate(r.date) };
    }).slice(0, 5);
  }, [inspections]);

  const topDefects = useMemo(() => {
    const defectMap = new Map<string, any>();
    let totalFound = 0;
    inspections.forEach(i => {
      if (i.nonConformances && i.nonConformances.length > 0) {
        i.nonConformances.forEach(ncr => {
          totalFound++;
          const type = ncr.defectType || "General Defect";
          if (!defectMap.has(type)) defectMap.set(type, { name: type, count: 0, severity: "Medium" });
          defectMap.get(type).count += (ncr.quantityAffected || 1);
        });
      }
    });
    if (totalFound === 0) {
      return [
        { name: "No Defects Recorded", severity: "-", count: 0, color: "bg-gray-100 text-gray-600 border-gray-200" }
      ];
    }
    return Array.from(defectMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 4)
      .map(d => {
        let color = "bg-blue-100 text-blue-600 border-blue-200";
        if (d.count > 50) color = "bg-red-100 text-red-600 border-red-200";
        else if (d.count > 20) color = "bg-orange-100 text-orange-600 border-orange-200";
        return { ...d, color };
      });
  }, [inspections]);

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center py-16">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
        </div>
      </DashboardLayout>
    );
  }

  const s = summary || { total: 0, pending: 0, inProgress: 0, passed: 0, failed: 0 };
  const urgentInspections = inspections.filter(i => (i.status || "").toLowerCase() === "failed" || (i.status || "").toLowerCase() === "pending");

  const columns: ColumnDef<QualityInspection>[] = [
    {
      header: "Inspector",
      className: "w-[200px]",
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gray-200 flex-shrink-0 flex items-center justify-center text-xs font-bold text-gray-500">
            {(row.inspectorName || row.inspected_by_user_name || "U")[0]}
          </div>
          <div>
            <div className="text-xs font-bold text-gray-900">{row.inspectorName || row.inspected_by_user_name || "Unknown"}</div>
          </div>
        </div>
      ),
    },
    {
      header: "Inspection ID",
      className: "w-[130px] whitespace-nowrap",
      cell: (row) => <span className="text-xs font-bold text-[#A00000]">{row.inspectionNumber || `QI-${row.id}`}</span>,
    },
    {
      header: "Item",
      className: "w-[130px] whitespace-nowrap",
      cell: (row) => <span className="text-xs font-semibold text-gray-700">{row.itemNumber || "—"}</span>,
    },
    {
      header: "Type",
      className: "w-[110px] whitespace-nowrap",
      cell: (row) => {
        const type = row.inspectionType || "Final";
        let colorClass = "bg-orange-50 text-orange-600";
        if (type === 'Incoming') colorClass = "bg-blue-50 text-blue-600";
        else if (type === 'Final') colorClass = "bg-red-50 text-red-600";
        else if (type === 'In-Process') colorClass = "bg-purple-50 text-purple-600";

        return (
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${colorClass}`}>
            <span className="w-1.5 h-1.5 rounded-full bg-current" /> {type}
          </span>
        );
      },
    },
    {
      header: "Date",
      className: "w-[110px] whitespace-nowrap",
      cell: (row) => <span className="text-xs font-semibold text-gray-600">{fmtDate(row.inspectionDate || row.createdAt)}</span>,
    },
    {
      header: "Status",
      className: "w-[120px] whitespace-nowrap",
      cell: (row) => {
        const status = row.status || "Passed";
        const lStatus = status.toLowerCase();
        let colorClass = "bg-orange-100 text-orange-700";
        if (lStatus === 'passed') colorClass = "bg-green-100 text-green-700";
        else if (lStatus === 'failed') colorClass = "bg-red-100 text-red-700";
        else if (lStatus === 'in progress') colorClass = "bg-blue-100 text-blue-700";

        return (
          <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold ${colorClass}`}>
            <span className="w-1.5 h-1.5 rounded-full bg-current" /> {status}
          </span>
        );
      },
    },
    {
      header: "Action",
      className: "w-[90px] whitespace-nowrap",
      cell: (row) => (
        <div className="flex items-center justify-end gap-1">
          <button onClick={(e) => { e.stopPropagation(); navigate(`/quality-control/edit/${row.id}`); }} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors" title="Edit">
            <Edit className="w-4 h-4" />
          </button>
          <button onClick={(e) => { e.stopPropagation(); handleDelete(row.id); }} className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors" title="Delete">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const allTrend = calculateTrendData(inspections, "inspectionDate");
  const inProgressTrend = calculateTrendData(inspections, "inspectionDate", undefined, (i) => i.status === "In Progress");
  const passedTrend = calculateTrendData(inspections, "inspectionDate", undefined, (i) => i.status === "Passed");
  const pendingTrend = calculateTrendData(inspections, "inspectionDate", undefined, (i) => i.status === "Pending");

  const statCards: StatCardData[] = [
    {
      title: "Total Inspections",
      value: s.total,
      subtitle: "All time",
      percentage: allTrend.percentage,
      icon: <FileText className="text-[#A00000] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FDF4F6]",
      sparklineData: allTrend.sparklineData,
      sparklineColor: "#A00000",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#ffe4e6_0%,_transparent_60%)]",
    },
    {
      title: "In Progress",
      value: s.inProgress,
      subtitle: "Current workload",
      percentage: inProgressTrend.percentage,
      icon: <Activity className="text-[#6B46C1] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#F5F3FA]",
      sparklineData: inProgressTrend.sparklineData,
      sparklineColor: "#6B46C1",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#f3e8ff_0%,_transparent_60%)]",
    },
    {
      title: "Passed",
      value: s.passed,
      subtitle: "Approved",
      percentage: passedTrend.percentage,
      icon: <CheckCircle2 className="text-[#059669] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#ECFDF5]",
      sparklineData: passedTrend.sparklineData,
      sparklineColor: "#059669",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#d1fae5_0%,_transparent_60%)]",
    },
    {
      title: "Pending",
      value: s.pending,
      subtitle: "Action Required",
      percentage: pendingTrend.percentage,
      icon: <Clock className="text-[#D97706] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FFFBEB]",
      sparklineData: pendingTrend.sparklineData,
      sparklineColor: "#D97706",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#fef3c7_0%,_transparent_60%)]",
    },
  ];

  return (
    <DashboardLayout>
      <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1600px] mx-auto bg-gray-50/50 min-h-screen">


        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">

          {/* Main Content Area (Left 9 columns on lg) */}
          <div className="lg:col-span-9 flex flex-col gap-6">

            {/* Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4 lg:gap-5 w-full min-w-0">
              {statCards.map((card, idx) => (
                <StatCard key={idx} {...card} index={idx} />
              ))}
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

              {/* Line Chart */}
              <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                <div className="flex justify-between items-start mb-6">
                  <div>
                    <h3 className="font-bold text-gray-900">Inspection Status Trend</h3>
                    <p className="text-xs text-gray-500">Passed, Failed, Pending</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="flex gap-3 text-xs font-semibold">
                      <span className="flex items-center gap-1.5"><div className="w-3 h-0.5 bg-green-500 rounded-full" />Passed</span>
                      <span className="flex items-center gap-1.5"><div className="w-3 h-0.5 bg-yellow-500 rounded-full" />Pending</span>
                      <span className="flex items-center gap-1.5"><div className="w-3 h-0.5 bg-red-600 rounded-full" />Failed</span>
                    </div>
                    <select className="text-xs border border-gray-200 rounded-md px-2 py-1 bg-gray-50">
                      <option>Year</option>
                    </select>
                  </div>
                </div>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6B7280' }} dy={10} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6B7280' }} dx={-10} />
                      <Tooltip
                        contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                        itemStyle={{ fontSize: '12px', fontWeight: 600 }}
                      />
                      <Line type="monotone" dataKey="passed" stroke="#10B981" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="pending" stroke="#F59E0B" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="failed" stroke="#DC2626" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <div className="text-center text-[10px] font-bold text-gray-400 mt-2 uppercase tracking-wider">Months of Year</div>
              </div>

              {/* Bar Progress Chart */}
              <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm flex flex-col">
                <div className="mb-6">
                  <h3 className="font-bold text-gray-900">Inspection By Type</h3>
                  <p className="text-xs text-gray-500">Distribution across inspection categories</p>
                </div>
                <div className="flex-1 flex flex-col justify-around gap-2">
                  {typeData.map((type, i) => (
                    <div key={i} className="mb-2">
                      <div className="flex justify-between text-xs font-semibold mb-1.5">
                        <span className="text-gray-700">{type.name}</span>
                        <span className="text-gray-900">{type.value}%</span>
                      </div>
                      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${type.value}%`, backgroundColor: type.color }} />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 pt-4 border-t border-gray-100 flex justify-between text-xs text-gray-500 font-medium">
                  <span>Completion Rate</span>
                  <span className="text-gray-900 font-bold">{inspections.length > 0 ? Math.round(((s.passed + s.failed) / inspections.length) * 100) : 0}%</span>
                </div>
              </div>

            </div>

            <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
              <DataTable
                title="Recent Inspections"
                description="Latest Quality Control records"
                data={inspections}
                columns={columns}
                getRowLink={(q) => `/quality-control/view/${q.id}`}
                searchPlaceholder="Search Inspections..."
                searchPredicate={(q, term) => {
                  const termL = term.toLowerCase();
                  return (
                    (q.inspectionNumber?.toLowerCase().includes(termL) ?? false) ||
                    (q.itemNumber?.toLowerCase().includes(termL) ?? false) ||
                    (q.inspectorName?.toLowerCase().includes(termL) ?? false)
                  );
                }}
                filterOptions={[
                  { label: "All Statuses", value: "all" },
                  { label: "Passed", value: "passed" },
                  { label: "Failed", value: "failed" },
                  { label: "In Progress", value: "in progress" },
                  { label: "Pending", value: "pending" },
                ]}
                activeFilter={activeFilter}
                onFilterChange={setActiveFilter}
                filterPredicate={(q, filterValue) => {
                  if (!filterValue || filterValue === "all") return true;
                  return (q.status || "Passed").toLowerCase() === filterValue.toLowerCase();
                }}
                sortOptions={[
                  { label: "Most Recent", value: "recent" },
                  { label: "Oldest", value: "oldest" },
                ]}
                activeSort={activeSort}
                onSortChange={setActiveSort}
                sortPredicate={(a, b, sortValue) => {
                  if (sortValue === "recent") return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
                  if (sortValue === "oldest") return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
                  return 0;
                }}
                onExport={(rows) =>
                  exportToCsv(`inspections-${new Date().toISOString().slice(0, 10)}`, rows, [
                    { header: "Inspection No", value: (q) => q.inspectionNumber },
                    { header: "Inspector", value: (q) => q.inspectorName || "" },
                    { header: "Item Number", value: (q) => q.itemNumber || "" },
                    { header: "Type", value: (q) => q.inspectionType || "" },
                    { header: "Status", value: (q) => q.status || "" },
                    { header: "Created At", value: (q) => fmtDate(q.createdAt) },
                  ])
                }
                getExportDate={(q) => q.inspectionDate || q.createdAt}
                selectable
                selectedIds={selectedIds}
                onSelectionChange={setSelectedIds}
                getItemId={(q) => q.id}
                renderBulkActions={(_, clearSelection) => (
                  <>
                    <button onClick={() => handleBulkStatus("Passed", clearSelection)} className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors">Mark as Passed</button>
                    <button onClick={() => handleBulkStatus("Failed", clearSelection)} className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors">Mark as Failed</button>
                    <button onClick={() => handleBulkStatus("Pending", clearSelection)} className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors">Mark as Pending</button>
                    <button onClick={() => handleBulkDelete(clearSelection)} className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-red-600 font-medium transition-colors">Delete</button>
                  </>
                )}
              />
            </div>

            {/* Bottom Tables */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

              {/* Vendor Quality Performance */}
              <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="font-bold text-gray-900 text-sm">Vendor Quality Performance</h3>
                    <p className="text-[10px] text-gray-500">Supplier inspection results</p>
                  </div>
                  <button type="button" onClick={handleOpenAllVendors} className="text-xs font-bold text-[#A00000] hover:underline">All Vendors</button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-100">
                        <th className="px-2 py-2 font-bold text-gray-600">Name</th>
                        <th className="px-2 py-2 font-bold text-gray-600">INSP.</th>
                        <th className="px-2 py-2 font-bold text-gray-600">Passed</th>
                        <th className="px-2 py-2 font-bold text-gray-600">Failed</th>
                        <th className="px-2 py-2 font-bold text-gray-600">Pass Rate</th>
                        <th className="px-2 py-2 font-bold text-gray-600">Defect Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vendorData.map((v, i) => (
                        <tr key={i} className="border-b border-gray-50 font-semibold">
                          <td className="px-2 py-2.5 text-gray-900">{v.name}</td>
                          <td className="px-2 py-2.5 text-gray-600">{v.insp}</td>
                          <td className="px-2 py-2.5 text-green-600">{v.passed}</td>
                          <td className="px-2 py-2.5 text-red-600">{v.failed}</td>
                          <td className="px-2 py-2.5 text-gray-900">{v.passRate}</td>
                          <td className="px-2 py-2.5 text-gray-900">{v.defectRate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Item Quality History */}
              <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="font-bold text-gray-900 text-sm">Item Quality History</h3>
                    <p className="text-[10px] text-gray-500">Part-level inspection performance</p>
                  </div>
                  <button type="button" onClick={handleOpenAllItems} className="text-xs font-bold text-[#A00000] hover:underline">All Items</button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-100">
                        <th className="px-2 py-2 font-bold text-gray-600">Item</th>
                        <th className="px-2 py-2 font-bold text-gray-600">INSP.</th>
                        <th className="px-2 py-2 font-bold text-gray-600">P/N</th>
                        <th className="px-2 py-2 font-bold text-gray-600">Last Date</th>
                        <th className="px-2 py-2 font-bold text-gray-600">Pass Rate</th>
                        <th className="px-2 py-2 font-bold text-gray-600">Defect Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {itemData.map((v, i) => (
                        <tr key={i} className="border-b border-gray-50 font-semibold">
                          <td className="px-2 py-2.5 text-gray-900">{v.item}</td>
                          <td className="px-2 py-2.5 text-gray-600">{v.insp}</td>
                          <td className="px-2 py-2.5 text-[#A00000]">{v.pn}</td>
                          <td className="px-2 py-2.5 text-gray-600">{v.date}</td>
                          <td className="px-2 py-2.5 text-green-600">{v.passRate}</td>
                          <td className="px-2 py-2.5 text-gray-900">{v.defectRate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          </div>

          {/* Right Sidebar Area (3 columns on lg) */}
          <div className="lg:col-span-3 flex flex-col gap-6">

            {/* Notifications Panel */}
            <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-gray-900">Notifications</h3>
                {urgentInspections.length > 0 && (
                  <span className="px-2.5 py-1 rounded-md bg-red-50 text-red-600 text-[11px] font-bold border border-red-100/60">
                    {urgentInspections.length} Urgent
                  </span>
                )}
              </div>
              <div className="space-y-3">
                {urgentInspections.slice(0, 3).map((n, i) => (
                  <div key={i} onClick={() => navigate(`/quality-control/view/${n.id}`)} className="cursor-pointer flex items-center gap-3 p-3 rounded-xl border border-gray-100 hover:bg-gray-50 transition-colors">
                    <div className="w-8 h-8 rounded-full bg-gray-200 flex-shrink-0 flex items-center justify-center text-xs font-bold text-gray-500">
                      {(n.inspectorName || "N")[0]}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-[#A00000]">{n.inspectionNumber || `QI-${n.id}`}</span>
                        <span className="text-xs font-bold text-gray-900">{n.itemNumber || "Unknown"}</span>
                      </div>
                      <div className="flex justify-between items-center mt-0.5">
                        <span className="text-[10px] text-gray-500">{n.inspectionType || "Final"}</span>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${n.status === 'Failed' ? 'text-red-600 bg-red-50' : 'text-orange-600 bg-orange-50'}`}>{n.status}</span>
                      </div>
                    </div>
                  </div>
                ))}
                {urgentInspections.length === 0 && <div className="text-xs text-gray-500 text-center py-4">No recent notifications</div>}
              </div>
            </div>

            {/* Mini Inspection Status Trend */}
            <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
              <div className="mb-4">
                <h3 className="font-bold text-gray-900 text-sm">Inspection Status Trend</h3>
                <p className="text-[10px] text-gray-500">Passed, Failed, Pending (Last 7 Days)</p>
              </div>
              <div className="h-[120px] mb-4">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={miniTrendData}>
                    <Line type="monotone" dataKey="rate" stroke="#A00000" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="flex justify-between text-[10px] text-gray-500 font-semibold border-b border-gray-100 pb-2 mb-2">
                <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-gray-600">Current Rate</span>
                <span className="font-bold text-green-600 bg-green-50 px-2 py-0.5 rounded text-[10px]">2.2% ↓ Below Target</span>
              </div>
            </div>

            {/* Top Defect Categories */}
            <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
              <div className="flex justify-between items-center mb-6">
                <h3 className="font-bold text-gray-900 text-sm">Top Defect Categories</h3>
                <a href="#" className="text-[10px] font-bold text-[#A00000] hover:underline">View All</a>
              </div>
              <div className="space-y-4">
                {topDefects.map((d, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-gray-900 w-28 truncate">{d.name}</span>
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${d.color}`}>
                        {d.severity}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-gray-700">{d.count}</span>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};
