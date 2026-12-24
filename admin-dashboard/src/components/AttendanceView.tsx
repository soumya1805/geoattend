import React, { useState, useEffect } from 'react';
import { formatLocalTime, formatLocalDateTime } from '../utils/date';
import { Checkin, Location, VerificationStatus, AttendanceRecord } from '../types';
import { getAdminAttendanceRecords } from '../services/api';
import {
  Search,
  Download,
  CheckCircle2,
  XCircle,
  Clock,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Camera,
  AlertTriangle,
} from 'lucide-react';

interface Props {
  checkins: Checkin[];
  total: number;
  locations: Location[];
  selectedStatus: VerificationStatus | 'ALL';
  onChangeStatus: (s: VerificationStatus | 'ALL') => void;
  selectedLocationId: number | 'ALL';
  onChangeLocation: (l: number | 'ALL') => void;
  startDate: string;
  onChangeStartDate: (d: string) => void;
  endDate: string;
  onChangeEndDate: (d: string) => void;
  onReviewCheckin: (checkin: Checkin) => void;
  onQuickApprove: (checkinId: number) => void;
  onQuickReject: (checkinId: number) => void;
  page: number;
  onPageChange: (p: number) => void;
  pageSize: number;
  isLoading: boolean;
  onRefresh: () => void;
  autoRefreshEnabled: boolean;
  onToggleAutoRefresh: () => void;
}

export const AttendanceView: React.FC<Props> = ({
  checkins,
  total,
  locations,
  selectedStatus,
  onChangeStatus,
  selectedLocationId,
  onChangeLocation,
  startDate,
  onChangeStartDate,
  endDate,
  onChangeEndDate,
  onReviewCheckin,
  onQuickApprove,
  onQuickReject,
  page,
  onPageChange,
  pageSize,
  isLoading,
  onRefresh,
  autoRefreshEnabled,
  onToggleAutoRefresh,
}) => {
  const [viewMode, setViewMode] = useState<'submissions' | 'records'>('submissions');
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (viewMode === 'records') {
      getAdminAttendanceRecords(startDate || undefined, endDate || undefined)
        .then(setRecords)
        .catch(() => setRecords([]));
    }
  }, [viewMode, startDate, endDate, checkins]);

  const filteredCheckins = checkins.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (c.user_name && c.user_name.toLowerCase().includes(q)) ||
      (c.user_email && c.user_email.toLowerCase().includes(q)) ||
      (c.location_name && c.location_name.toLowerCase().includes(q)) ||
      c.id.toString().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const handleExportCsv = () => {
    if (viewMode === 'records') {
      if (records.length === 0) return alert('No daily records to export.');
      const headers = [
        'Date',
        'Employee Name',
        'Department',
        'Mode',
        'Status',
        'Check-In Time',
        'Check-Out Time',
        'Working Minutes',
        'Late Minutes',
        'Missing Checkout',
      ];
      const rows = records.map((r) => [
        r.work_date,
        `"${(r.user_name || '').replace(/"/g, '""')}"`,
        `"${(r.department || 'General').replace(/"/g, '""')}"`,
        r.attendance_mode,
        r.status,
        r.checkin_time || '',
        r.checkout_time || '',
        r.working_minutes,
        r.late_minutes,
        r.missing_checkout,
      ]);
      const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
      const link = document.createElement('a');
      link.setAttribute('href', encodeURI(csv));
      link.setAttribute('download', `GeoAttend_WorkHours_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (checkins.length === 0) {
      alert('No records available to export.');
      return;
    }

    const headers = [
      'Checkin ID',
      'Employee Name',
      'Employee Email',
      'Location Name',
      'Mode',
      'Latitude',
      'Longitude',
      'Accuracy (m)',
      'Verification Status',
      'Late (min)',
      'Captured At (UTC)',
      'Review Notes',
    ];

    const rows = checkins.map((c) => [
      c.id,
      `"${(c.user_name || '').replace(/"/g, '""')}"`,
      `"${(c.user_email || '').replace(/"/g, '""')}"`,
      `"${(c.location_name || '').replace(/"/g, '""')}"`,
      c.attendance_mode,
      c.latitude,
      c.longitude,
      c.accuracy_meters,
      c.verification_status,
      c.late_minutes,
      c.captured_at,
      `"${(c.review_notes || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `GeoAttend_Records_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">Attendance Review & Working Hours</h1>
          <p className="text-xs text-slate-400 mt-1">
            Inspect check-in selfies, GPS telemetry, check-out times, working hours, and export CSV reports
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-slate-800 overflow-hidden bg-slate-900">
            <button
              onClick={() => setViewMode('submissions')}
              className={`px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'submissions' ? 'bg-sky-500 text-white' : 'text-slate-400'
              }`}
            >
              Submissions
            </button>
            <button
              onClick={() => setViewMode('records')}
              className={`px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'records' ? 'bg-sky-500 text-white' : 'text-slate-400'
              }`}
            >
              Daily Hours
            </button>
          </div>

          <button
            onClick={onToggleAutoRefresh}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
              autoRefreshEnabled
                ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}
          >
            {autoRefreshEnabled ? 'Auto-Sync ON' : 'Auto-Sync OFF'}
          </button>

          <button
            onClick={onRefresh}
            disabled={isLoading}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-sky-400' : ''}`} />
          </button>

          <button
            onClick={handleExportCsv}
            className="px-4 py-2 bg-sky-500 hover:bg-sky-400 text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search employee, email, or site..."
            className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
          />
        </div>

        <select
          value={selectedStatus}
          onChange={(e) => onChangeStatus(e.target.value as VerificationStatus | 'ALL')}
          className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="PENDING_REVIEW">Pending Review</option>
          <option value="VERIFIED">Verified</option>
          <option value="REJECTED">Rejected</option>
        </select>

        <select
          value={selectedLocationId}
          onChange={(e) => onChangeLocation(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
          className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
        >
          <option value="ALL">All Locations</option>
          {locations.map((loc) => (
            <option key={loc.id} value={loc.id}>
              {loc.name}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => onChangeStartDate(e.target.value)}
            className="w-full px-2 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => onChangeEndDate(e.target.value)}
            className="w-full px-2 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
          />
        </div>
      </div>

      {viewMode === 'records' ? (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
                <tr>
                  <th className="px-5 py-3.5">Date</th>
                  <th className="px-5 py-3.5">Employee</th>
                  <th className="px-5 py-3.5">Site & Mode</th>
                  <th className="px-5 py-3.5">In / Out</th>
                  <th className="px-5 py-3.5">Working Hours</th>
                  <th className="px-5 py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-slate-500">
                      No daily attendance records found.
                    </td>
                  </tr>
                ) : (
                  records.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-800/40">
                      <td className="px-5 py-3.5 font-mono text-slate-300">{r.work_date}</td>
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-white">{r.user_name || `User #${r.user_id}`}</p>
                        <p className="text-[10px] text-slate-400">{r.department || r.user_email}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="text-slate-300">{r.location_name || '-'}</span>
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400 text-[10px] font-bold">
                          {r.attendance_mode}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-[11px] text-slate-300">
                        {r.checkin_time ? formatLocalTime(r.checkin_time) : '-'} &rarr;{' '}
                        {r.checkout_time ? formatLocalTime(r.checkout_time) : r.missing_checkout ? 'Open' : '-'}
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-[#14123A] dark:text-white">
                        {r.working_minutes > 0 ? `${(r.working_minutes / 60).toFixed(2)} hrs (${r.working_minutes}m)` : '-'}
                        {r.is_late && <span className="ml-2 text-amber-600 text-[10px] font-bold">Late {r.late_minutes}m</span>}
                        {r.notes && (
                          <p className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 mt-0.5">
                            {r.notes}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border border-slate-700 bg-slate-800 text-slate-300">
                          {r.status.replace('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
                <tr>
                  <th className="px-5 py-3.5">Employee</th>
                  <th className="px-5 py-3.5">Site & Mode</th>
                  <th className="px-5 py-3.5">GPS & Signals</th>
                  <th className="px-5 py-3.5">Check-In / Out</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredCheckins.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-slate-500">
                      No check-in submissions found.
                    </td>
                  </tr>
                ) : (
                  filteredCheckins.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-800/40">
                      <td className="px-5 py-3.5">
                        <p className="text-[13px] font-bold text-[#14123A] dark:text-white">
                          {c.user_name || `User #${c.user_id}`}
                        </p>
                        <p className="text-[11px] font-medium text-slate-500">{c.user_email}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-300">{c.location_name || `Site #${c.location_id}`}</p>
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400 text-[10px] font-bold">
                          {c.attendance_mode}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-mono text-slate-300">
                          ±{c.accuracy_meters.toFixed(1)}m
                          {c.distance_meters !== null && c.distance_meters !== undefined && ` (${c.distance_meters.toFixed(0)}m away)`}
                        </p>
                        {c.is_mock_location && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-rose-500 font-bold">
                            <AlertTriangle className="w-3 h-3" /> Mock GPS
                          </span>
                        )}
                        {c.face_verification && (
                          <p className="text-[10px] text-indigo-400">
                            Face: {c.face_verification.confidence_level} ({(c.face_verification.similarity_score * 100).toFixed(0)}%)
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="text-slate-300">{formatLocalDateTime(c.captured_at)}</p>
                        {c.checkout && (
                          <p className="text-[10px] text-emerald-500">
                            Out: {formatLocalTime(c.checkout.server_received_at)}
                          </p>
                        )}
                        {c.is_late && (
                          <span className="text-[10px] text-amber-500 font-semibold">Late {c.late_minutes}m</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            c.verification_status === 'VERIFIED'
                              ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                              : c.verification_status === 'REJECTED'
                              ? 'bg-rose-500/10 text-rose-500 border-rose-500/30'
                              : 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                          }`}
                        >
                          {c.verification_status === 'VERIFIED' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : c.verification_status === 'REJECTED' ? (
                            <XCircle className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          {c.verification_status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => onReviewCheckin(c)}
                            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-sky-400 text-[11px] font-semibold rounded-lg border border-slate-700 flex items-center gap-1"
                          >
                            <Camera className="w-3 h-3" />
                            <span>Review</span>
                          </button>
                          {c.verification_status === 'PENDING_REVIEW' && (
                            <>
                              <button
                                onClick={() => onQuickApprove(c.id)}
                                className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20"
                                title="Approve"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => onQuickReject(c.id)}
                                className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20"
                                title="Reject"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span>
              Page {page} of {totalPages} ({total} records)
            </span>
            <div className="flex gap-1.5">
              <button
                disabled={page <= 1}
                onClick={() => onPageChange(page - 1)}
                className="p-1.5 rounded-lg border border-slate-700 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => onPageChange(page + 1)}
                className="p-1.5 rounded-lg border border-slate-700 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
