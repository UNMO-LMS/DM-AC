import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

interface Props {
  dailyUsage: { date: string; activeMinutes: number }[];
  loginCount30d: number;
  avgDailyMinutes: number;
}

export function UsageActivityCard({ dailyUsage, loginCount30d, avgDailyMinutes }: Props) {
  const totalMinutes = dailyUsage.reduce((sum, d) => sum + (d.activeMinutes || 0), 0);
  const totalHours = Math.floor(totalMinutes / 60);
  const remainingMinutes = totalMinutes % 60;

  return (
    <div className="bg-white rounded-[12px] border border-gray-200/90 shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-5 w-full">
      <h3 className="text-[16px] font-semibold text-gray-900 mb-0.5">Screentime Usage</h3>
      <p className="text-[12.5px] text-gray-500 mb-4">Last 30 days of active app usage</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 p-3">
          <p className="text-xs text-gray-500">Total logins</p>
          <p className="text-xl font-bold text-gray-900 mt-0.5">{loginCount30d}</p>
        </div>
        <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 p-3">
          <p className="text-xs text-gray-500">Avg. active / day</p>
          <p className="text-xl font-bold text-gray-900 mt-0.5">{Math.round(avgDailyMinutes)} min</p>
        </div>
        <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 p-3">
          <p className="text-xs text-gray-500">Total screentime</p>
          <p className="text-xl font-bold text-gray-900 mt-0.5">
            {totalHours}h {remainingMinutes}m
          </p>
        </div>
        <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 p-3">
          <p className="text-xs text-gray-500">Active days</p>
          <p className="text-xl font-bold text-gray-900 mt-0.5">
            {dailyUsage.filter((d) => d.activeMinutes > 0).length}
          </p>
        </div>
      </div>
      {dailyUsage.length > 0 ? (
        <ResponsiveContainer width="100%" height={190}>
          <BarChart data={dailyUsage} margin={{ top: 6, right: 4, left: -12, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#F3F4F6" />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: "#6B7280" }}
              axisLine={false}
              tickLine={false}
              minTickGap={28}
            />
            <YAxis
              tick={{ fontSize: 11, fill: "#6B7280" }}
              axisLine={false}
              tickLine={false}
              width={38}
            />
            <Tooltip
              cursor={{ fill: "#F9FAFB" }}
              formatter={(value: any) => [`${value ?? 0} min`, "Active"] as [string, string]}
              contentStyle={{ borderRadius: 8, border: "1px solid #e5e7eb", fontSize: 12 }}
            />
            <Bar dataKey="activeMinutes" fill="#9E0000" radius={[4, 4, 0, 0]} maxBarSize={24} />
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <div className="h-[180px] rounded-lg border border-dashed border-gray-200 flex items-center justify-center text-sm text-gray-400">
          No screentime data recorded yet
        </div>
      )}
    </div>
  );
}
