import React from 'react';
import { formatLocalDateTime } from '../utils/date';
import { AttendanceSummaryReport, Checkin } from '../types';
import {
  Users,
  CheckCircle2,
  Clock,
  MapPin,
  ArrowRight,
  UserX,
  AlertTriangle,
  XCircle,
} from 'lucide-react';
import { HeroCityIllustration } from './Soft3DIcons';

interface Props {
  report: AttendanceSummaryReport | null;
  totalUsers: number;
  recentCheckins: Checkin[];
  onReviewCheckin: (checkin: Checkin) => void;
  onNavigateToAttendance: (statusFilter?: 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED') => void;
  onNavigateToLocations: () => void;
}

export const OverviewView: React.FC<Props> = ({
  report,
  totalUsers,
  recentCheckins,
  onReviewCheckin,
  onNavigateToAttendance,
  onNavigateToLocations,
}) => {
  const totalCount = report?.total_employees ?? totalUsers;
  const presentCount = report?.present_today ?? 0;

  const stats = [
    { label: 'Total employees', value: totalCount, icon: Users, bg: 'bg-indigo-50', color: 'text-[#4338CA]' },
    {
      label: 'Present',
      value: presentCount,
      icon: CheckCircle2,
      bg: 'bg-emerald-50',
      color: 'text-emerald-600',
      action: () => onNavigateToAttendance('VERIFIED'),
    },
    { label: 'Absent', value: report?.absent_today ?? 0, icon: UserX, bg: 'bg-rose-50', color: 'text-rose-600' },
    { label: 'Late arrivals', value: report?.late_today ?? 0, icon: AlertTriangle, bg: 'bg-amber-50', color: 'text-amber-600' },
    {
      label: 'Pending approvals',
      value: report?.pending_review_checkins ?? 0,
      icon: Clock,
      bg: 'bg-indigo-50',
      color: 'text-[#4338CA]',
      action: () => onNavigateToAttendance('PENDING_REVIEW'),
    },
    {
      label: 'Rejected check-ins',
      value: report?.rejected_checkins ?? 0,
      icon: XCircle,
      bg: 'bg-rose-50',
      color: 'text-rose-600',
      action: () => onNavigateToAttendance('REJECTED'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Deep Navy / Indigo Hero Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-[#14123A] via-[#312E81] to-[#1D4ED8] text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg shadow-indigo-950/20">
        <div className="flex items-center gap-5">
          <HeroCityIllustration className="hidden md:block shrink-0" />
          <div>
            <h1 className="text-xl font-extrabold text-white tracking-tight">
              {presentCount} of {totalCount} are on site or working
            </h1>
            <p className="text-[#DBEAFE] text-xs mt-1">
              {report?.pending_review_checkins ?? 0} check-ins are waiting for your review
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => onNavigateToAttendance()}
            className="px-4 py-2.5 bg-white hover:bg-indigo-50 text-[#3730A3] font-bold text-xs rounded-xl transition duration-150 shadow-md flex items-center gap-1.5"
          >
            <span>Review Submissions</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onNavigateToLocations}
            className="px-4 py-2.5 bg-transparent hover:bg-white/10 text-white font-semibold text-xs rounded-xl border border-white/40 transition duration-150 flex items-center gap-1.5"
          >
            <MapPin className="w-3.5 h-3.5 text-white" />
            <span>Open Live Map</span>
          </button>
        </div>
      </div>

      {/* 6 Compact White Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {stats.map((s, idx) => {
          const Icon = s.icon;
          return (
            <div
              key={idx}
              onClick={s.action}
              className={`p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm ${
                s.action ? 'cursor-pointer hover:border-[#4338CA]/50 transition' : ''
              }`}
            >
              <div className={`w-9 h-9 rounded-xl ${s.bg} ${s.color} flex items-center justify-center mb-3`}>
                <Icon className="w-4 h-4" />
              </div>
              <p className="text-2xl font-extrabold text-[#14123A] dark:text-white">{s.value}</p>
              <p className="text-[11px] font-medium text-slate-500 mt-0.5">{s.label}</p>
            </div>
          );
        })}
      </div>

      {/* Recent Attendance Submissions Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#14123A] dark:text-white">Recent Attendance Submissions</h2>
            <p className="text-xs text-slate-500">Latest real-time arrivals across Office, Field, and Remote modes</p>
          </div>
          <button
            onClick={() => onNavigateToAttendance()}
            className="text-xs font-semibold text-[#4338CA] hover:text-indigo-500 flex items-center gap-1"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F5FC] dark:bg-slate-950/60 text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-6 py-3">Employee</th>
                <th className="px-6 py-3">Site & Mode</th>
                <th className="px-6 py-3">Timing & Accuracy</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentCheckins.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    No attendance records submitted yet.
                  </td>
                </tr>
              ) : (
                recentCheckins.slice(0, 6).map((c) => (
                  <tr key={c.id} className="hover:bg-[#F4F5FC]/60 dark:hover:bg-slate-800/40 transition">
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-[#14123A] dark:text-white">{c.user_name || `User #${c.user_id}`}</p>
                      <p className="text-[11px] text-slate-500">{c.user_email}</p>
                    </td>
                    <td className="px-6 py-3.5">
                      <span className="font-medium text-slate-700 dark:text-slate-300">{c.location_name || `Location #${c.location_id}`}</span>
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-indigo-50 text-[#4338CA] text-[10px] font-bold">
                        {c.attendance_mode}
                      </span>
                    </td>
                    <td className="px-6 py-3.5">
                      <p className="text-slate-700 dark:text-slate-300 font-mono">±{c.accuracy_meters.toFixed(1)}m</p>
                      <p className="text-[11px] text-slate-500">{formatLocalDateTime(c.captured_at)}</p>
                    </td>
                    <td className="px-6 py-3.5">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          c.verification_status === 'VERIFIED'
                            ? 'bg-emerald-50 text-emerald-700'
                            : c.verification_status === 'REJECTED'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {c.verification_status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        onClick={() => onReviewCheckin(c)}
                        className="px-3 py-1.5 bg-[#EEF2FF] hover:bg-indigo-100 text-[#4338CA] text-xs font-bold rounded-lg transition"
                      >
                        Review
                      </button>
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
