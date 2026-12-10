
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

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
    <div className="bg-white rounded-[8px] border border-black/10 shadow-sm p-5 w-full">
      <h3 className="text-[18px] font-semibold text-gray-900 mb-1">Screentime Usage</h3>
      <p className="text-sm text-gray-500 mb-4">Last 30 days of active app usage</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
        <div className="rounded-[6px] border border-black/10 bg-[#fbfafb] p-3">
          <p className="text-xs text-gray-500">Total logins</p>
          <p className="text-xl font-bold text-gray-900">{loginCount30d}</p>
        </div>
        <div className="rounded-[6px] border border-black/10 bg-[#fbfafb] p-3">
          <p className="text-xs text-gray-500">Avg. active / day</p>
          <p className="text-xl font-bold text-gray-900">{Math.round(avgDailyMinutes)} min</p>
        </div>
        <div className="rounded-[6px] border border-black/10 bg-[#fbfafb] p-3">
          <p className="text-xs text-gray-500">Total screentime</p>
          <p className="text-xl font-bold text-gray-900">
            {totalHours}h {remainingMinutes}m
          </p>
        </div>
        <div className="rounded-[6px] border border-black/10 bg-[#fbfafb] p-3">
          <p className="text-xs text-gray-500">Active days</p>
          <p className="text-xl font-bold text-gray-900">
            {dailyUsage.filter((d) => d.activeMinutes > 0).length}
          </p>
        </div>
      </div>
      {dailyUsage.length > 0 ? (
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={dailyUsage}>
            <XAxis dataKey="date" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
            <YAxis tick={{ fontSize: 10 }} width={32} />
            <Tooltip
              formatter={(value: any) => [`${value ?? 0} min`, "Active"] as [string, string]}
              contentStyle={{ borderRadius: 8, border: "1px solid #e5e7eb", fontSize: 12 }}
            />
            <Bar dataKey="activeMinutes" fill="#A00000" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <div className="h-[180px] rounded-[6px] border border-dashed border-gray-200 flex items-center justify-center text-sm text-gray-400">
          No screentime data recorded yet
        </div>
      )}
    </div>
  );
}
