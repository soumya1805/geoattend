import React, { useEffect, useState } from 'react';
import { AnalyticsReport } from '../types';
import { getAnalyticsReport } from '../services/api';
import { BarChart3, Clock, AlertTriangle, TrendingUp, Building2, Loader2 } from 'lucide-react';

export const AnalyticsView: React.FC = () => {
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<AnalyticsReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setIsLoading(true);
    getAnalyticsReport(days)
      .then(setData)
      .catch((err) => console.error('Analytics load error:', err))
      .finally(() => setIsLoading(false));
  }, [days]);

  if (isLoading || !data) {
    return (
      <div className="p-12 flex flex-col items-center justify-center text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin text-sky-400 mb-2" />
        <span className="text-xs">Calculating workforce analytics...</span>
      </div>
    );
  }

  const maxDailyTotal = Math.max(1, ...data.daily_trends.map((d) => d.total));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-sky-400" />
            <span>Attendance Intelligence & Analytics</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Daily check-in trends, department breakdown, working hours, and punctuality metrics
          </p>
        </div>

        <div className="flex items-center gap-2">
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                days === d
                  ? 'bg-sky-500 text-white border-sky-500'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
              }`}
            >
              Last {d} Days
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="w-4 h-4 text-emerald-500" />
            <span className="text-[10px] font-bold text-slate-400 uppercase">Attendance Rate</span>
          </div>
          <p className="text-2xl font-extrabold text-white">{data.monthly_attendance_percentage}%</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Estimated active period presence</p>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <Clock className="w-4 h-4 text-sky-500" />
            <span className="text-[10px] font-bold text-slate-400 uppercase">Avg Working Hours</span>
          </div>
          <p className="text-2xl font-extrabold text-white">{data.average_working_hours} hrs</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Per completed check-in/out session</p>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            <span className="text-[10px] font-bold text-slate-400 uppercase">Late Arrivals</span>
          </div>
          <p className="text-2xl font-extrabold text-white">{data.total_late_arrivals}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Beyond shift grace period</p>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <Clock className="w-4 h-4 text-rose-500" />
            <span className="text-[10px] font-bold text-slate-400 uppercase">Missing Check-outs</span>
          </div>
          <p className="text-2xl font-extrabold text-white">{data.total_missing_checkouts}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Prior shift sessions unclosed</p>
        </div>
      </div>

      {/* Daily Trend Bar Chart */}
      <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-bold text-white">Daily Attendance Trends</h2>
            <p className="text-xs text-slate-400">Verified vs Late vs Rejected submissions</p>
          </div>
          <div className="flex items-center gap-4 text-[11px]">
            <span className="flex items-center gap-1.5 text-emerald-500">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Verified
            </span>
            <span className="flex items-center gap-1.5 text-amber-500">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" /> Late
            </span>
            <span className="flex items-center gap-1.5 text-rose-500">
              <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> Rejected
            </span>
          </div>
        </div>

        <div className="h-48 flex items-end gap-1.5 pt-4 overflow-x-auto">
          {data.daily_trends.map((pt) => {
            const totalHeight = Math.round((pt.total / maxDailyTotal) * 140);
            const verifiedH = pt.total ? Math.round((pt.verified / pt.total) * totalHeight) : 0;
            const rejectedH = pt.total ? Math.round((pt.rejected / pt.total) * totalHeight) : 0;
            return (
              <div
                key={pt.date}
                className="flex-1 min-w-[14px] flex flex-col items-center group"
                title={`${pt.date}: ${pt.total} total (${pt.verified} verified, ${pt.late} late, ${pt.rejected} rejected)`}
              >
                <div className="w-full max-w-[22px] flex flex-col justify-end h-[145px] bg-slate-950/40 rounded-t">
                  {pt.total > 0 && (
                    <div className="w-full flex flex-col-reverse rounded-t overflow-hidden">
                      <div style={{ height: `${verifiedH}px` }} className="bg-emerald-500/80" />
                      <div style={{ height: `${Math.max(0, totalHeight - verifiedH - rejectedH)}px` }} className="bg-amber-500/80" />
                      <div style={{ height: `${rejectedH}px` }} className="bg-rose-500/80" />
                    </div>
                  )}
                </div>
                <span className="text-[9px] text-slate-500 mt-1 rotate-0">
                  {pt.date.slice(5)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Department-Wise Table */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center gap-2">
          <Building2 className="w-4 h-4 text-sky-400" />
          <h2 className="text-sm font-bold text-white">Department-Wise Attendance Breakdown</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
              <tr>
                <th className="px-6 py-3">Department</th>
                <th className="px-6 py-3">Active Employees</th>
                <th className="px-6 py-3">Present Days</th>
                <th className="px-6 py-3">Late Arrivals</th>
                <th className="px-6 py-3">Avg Working Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {data.department_stats.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    No department data available yet.
                  </td>
                </tr>
              ) : (
                data.department_stats.map((dept) => (
                  <tr key={dept.department} className="hover:bg-slate-800/40">
                    <td className="px-6 py-3.5 font-semibold text-white">{dept.department}</td>
                    <td className="px-6 py-3.5 text-slate-300">{dept.employees}</td>
                    <td className="px-6 py-3.5 text-emerald-500 font-semibold">{dept.present_records}</td>
                    <td className="px-6 py-3.5 text-amber-500 font-semibold">{dept.late_records}</td>
                    <td className="px-6 py-3.5 text-slate-300 font-mono">
                      {(dept.avg_working_minutes / 60).toFixed(1)} hrs ({dept.avg_working_minutes.toFixed(0)}m)
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
