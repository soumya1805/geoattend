import React from 'react';
import { formatLocalDateTime } from '../utils/date';
import { AttendanceSummaryReport, Checkin } from '../types';
import {
  Users,
  CheckCircle2,
  Clock,
  XCircle,
  UserCheck,
  UserX,
  AlertTriangle,
  CalendarOff,
  ArrowRight,
  ShieldCheck,
  MapPin,
} from 'lucide-react';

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
  const stats = [
    {
      label: 'Total Employees',
      value: report?.total_employees ?? totalUsers,
      desc: 'Active employee roster',
      icon: Users,
      color: 'text-sky-500',
      bg: 'bg-sky-500/10',
      border: 'border-sky-500/20',
    },
    {
      label: 'Present Today',
      value: report?.present_today ?? 0,
      desc: 'Checked in today',
      icon: UserCheck,
      color: 'text-emerald-500',
      bg: 'bg-emerald-500/10',
      border: 'border-emerald-500/20',
      action: () => onNavigateToAttendance('VERIFIED'),
    },
    {
      label: 'Absent Today',
      value: report?.absent_today ?? 0,
      desc: 'No check-in or leave today',
      icon: UserX,
      color: 'text-slate-400',
      bg: 'bg-slate-500/10',
      border: 'border-slate-500/20',
    },
    {
      label: 'Late Arrivals',
      value: report?.late_today ?? 0,
      desc: 'Past shift grace window',
      icon: AlertTriangle,
      color: 'text-amber-500',
      bg: 'bg-amber-500/10',
      border: 'border-amber-500/20',
    },
    {
      label: 'Pending Approvals',
      value: report?.pending_review_checkins ?? 0,
      desc: 'Requires supervisor review',
      icon: Clock,
      color: 'text-orange-500',
      bg: 'bg-orange-500/10',
      border: 'border-orange-500/20',
      action: () => onNavigateToAttendance('PENDING_REVIEW'),
    },
    {
      label: 'Rejected Attendance',
      value: report?.rejected_checkins ?? 0,
      desc: 'Outside geofence or invalid',
      icon: XCircle,
      color: 'text-rose-500',
      bg: 'bg-rose-500/10',
      border: 'border-rose-500/20',
      action: () => onNavigateToAttendance('REJECTED'),
    },
    {
      label: 'On Leave Today',
      value: report?.on_leave_today ?? 0,
      desc: 'Approved leave requests',
      icon: CalendarOff,
      color: 'text-indigo-500',
      bg: 'bg-indigo-500/10',
      border: 'border-indigo-500/20',
    },
    {
      label: 'Verified Check-ins',
      value: report?.verified_checkins ?? 0,
      desc: `Missing checkouts: ${report?.missing_checkouts_count ?? 0}`,
      icon: CheckCircle2,
      color: 'text-teal-500',
      bg: 'bg-teal-500/10',
      border: 'border-teal-500/20',
      action: () => onNavigateToAttendance('VERIFIED'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-sky-950/40 via-slate-900 to-slate-900 border border-sky-800/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <span>Workforce Operations Center</span>
            <ShieldCheck className="w-5 h-5 text-sky-400" />
          </h1>
          <p className="text-slate-400 text-xs mt-1 max-w-xl">
            Real-time geofence enforcement, live tracking, field visit oversight, and attendance audit trail across all work modes.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => onNavigateToAttendance()}
            className="px-4 py-2 bg-sky-500 hover:bg-sky-400 text-white font-bold text-xs rounded-xl transition shadow-lg shadow-sky-500/20 flex items-center gap-1.5"
          >
            <span>Review Submissions</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onNavigateToLocations}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-xl border border-slate-700 transition flex items-center gap-1.5"
          >
            <MapPin className="w-3.5 h-3.5 text-sky-400" />
            <span>Manage Sites</span>
          </button>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <div
              key={idx}
              onClick={stat.action}
              className={`p-5 rounded-2xl bg-slate-900/80 border border-slate-800 ${
                stat.action ? 'cursor-pointer hover:border-sky-500/40 transition' : ''
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className={`p-2 rounded-xl border ${stat.bg} ${stat.border} ${stat.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                {stat.action && <ArrowRight className="w-3.5 h-3.5 text-slate-500" />}
              </div>
              <p className="text-2xl font-extrabold text-white">{stat.value}</p>
              <p className="text-xs font-semibold text-slate-300 mt-1">{stat.label}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">{stat.desc}</p>
            </div>
          );
        })}
      </div>

      {/* Recent Activity Table */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white">Recent Attendance Submissions</h2>
            <p className="text-xs text-slate-400">Latest real-time arrivals across Office, Field, and Remote modes</p>
          </div>
          <button
            onClick={() => onNavigateToAttendance()}
            className="text-xs font-semibold text-sky-400 hover:text-sky-300 flex items-center gap-1"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
              <tr>
                <th className="px-6 py-3">Employee</th>
                <th className="px-6 py-3">Site & Mode</th>
                <th className="px-6 py-3">Accuracy / Timing</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {recentCheckins.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    No attendance records submitted yet.
                  </td>
                </tr>
              ) : (
                recentCheckins.slice(0, 6).map((c) => (
                  <tr key={c.id} className="hover:bg-slate-800/40 transition">
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-white">{c.user_name || `User #${c.user_id}`}</p>
                      <p className="text-[11px] text-slate-400">{c.user_email}</p>
                    </td>
                    <td className="px-6 py-3.5">
                      <span className="font-medium text-slate-300">{c.location_name || `Location #${c.location_id}`}</span>
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400 text-[10px] font-bold">
                        {c.attendance_mode}
                      </span>
                    </td>
                    <td className="px-6 py-3.5">
                      <p className="text-slate-300 font-mono">±{c.accuracy_meters.toFixed(1)}m</p>
                      <p className="text-[11px] text-slate-500">
                        {formatLocalDateTime(c.captured_at)}
                        {c.is_late && (
                          <span className="ml-1.5 text-amber-500 font-semibold">
                            (Late {c.late_minutes}m)
                          </span>
                        )}
                      </p>
                    </td>
                    <td className="px-6 py-3.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          c.verification_status === 'VERIFIED'
                            ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                            : c.verification_status === 'REJECTED'
                            ? 'bg-rose-500/10 text-rose-500 border-rose-500/30'
                            : 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                        }`}
                      >
                        {c.verification_status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        onClick={() => onReviewCheckin(c)}
                        className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-sky-400 text-xs font-semibold rounded-lg border border-slate-700 transition"
                      >
                        Inspect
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
