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
  X,
  MapPin,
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
  const [selectedDetail, setSelectedDetail] = useState<{
    name: string;
    email?: string | null;
    siteName: string;
    mode: string;
    workDate: string;
    checkinTime?: string | null;
    checkoutTime?: string | null;
    workingMinutes?: number | null;
    status: string;
    isLate?: boolean;
    lateMinutes?: number;
    notes?: string | null;
  } | null>(null);

  useEffect(() => {
    getAdminAttendanceRecords(startDate || undefined, endDate || undefined)
      .then(setRecords)
      .catch(() => setRecords([]));
  }, [startDate, endDate, checkins]);

  const openCheckinPopup = (c: Checkin) => {
    const matchedRecord = records.find(
      (r) =>
        r.user_id === c.user_id &&
        (c.captured_at ? r.work_date === c.captured_at.slice(0, 10) : true)
    ) || records.find((r) => r.user_id === c.user_id);

    setSelectedDetail({
      name: c.user_name || `User #${c.user_id}`,
      email: c.user_email,
      siteName: c.location_name || matchedRecord?.location_name || 'Not Assigned',
      mode: c.attendance_mode,
      workDate: matchedRecord?.work_date || (c.captured_at ? formatLocalDateTime(c.captured_at).split(',')[0] : '-'),
      checkinTime: matchedRecord?.checkin_time || c.captured_at,
      checkoutTime: matchedRecord?.checkout_time || c.checkout?.server_received_at,
      workingMinutes: matchedRecord?.working_minutes,
      status: c.verification_status.replace('_', ' '),
      isLate: c.is_late,
      lateMinutes: c.late_minutes,
      notes: matchedRecord?.notes,
    });
  };

  const openRecordPopup = (r: AttendanceRecord) => {
    setSelectedDetail({
      name: r.user_name || `User #${r.user_id}`,
      email: r.user_email || r.department,
      siteName: r.location_name || 'Not Assigned',
      mode: r.attendance_mode,
      workDate: r.work_date,
      checkinTime: r.checkin_time,
      checkoutTime: r.checkout_time,
      workingMinutes: r.working_minutes,
      status: r.status,
      isLate: r.is_late,
      lateMinutes: r.late_minutes,
      notes: r.notes,
    });
  };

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
      const csvString = [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
      const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `GeoAttend_WorkHours_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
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
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download CSV</span>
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
                        <button
                          type="button"
                          onClick={() => openRecordPopup(r)}
                          className="text-left group cursor-pointer"
                        >
                          <p className="font-bold text-indigo-700 dark:text-sky-400 group-hover:underline">
                            {r.user_name || `User #${r.user_id}`}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">{r.department || r.user_email}</p>
                        </button>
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
                        <button
                          type="button"
                          onClick={() => openCheckinPopup(c)}
                          className="text-left group cursor-pointer"
                        >
                          <p className="text-[13px] font-bold text-indigo-700 dark:text-sky-400 group-hover:underline">
                            {c.user_name || `User #${c.user_id}`}
                          </p>
                          <p className="text-[11px] font-medium text-slate-500">{c.user_email}</p>
                        </button>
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

      {/* Employee Attendance Detail Pop-up Modal */}
      {selectedDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          onClick={() => setSelectedDetail(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-gradient-to-r from-indigo-700 to-blue-600 text-white flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">{selectedDetail.name}</h3>
                {selectedDetail.email && (
                  <p className="text-xs text-indigo-100 mt-0.5">{selectedDetail.email}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-4 h-4 text-indigo-600 dark:text-sky-400" />
                  <div>
                    <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Work Site</p>
                    <p className="font-bold text-slate-900 dark:text-white">{selectedDetail.siteName}</p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-700 dark:bg-sky-500/15 dark:text-sky-400">
                  {selectedDetail.mode}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20">
                  <p className="text-[11px] font-semibold uppercase text-emerald-700 dark:text-emerald-400">Check-In</p>
                  <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedDetail.checkinTime ? formatLocalTime(selectedDetail.checkinTime) : '—'}
                  </p>
                  {selectedDetail.isLate && (
                    <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
                      Late by {selectedDetail.lateMinutes}m
                    </p>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/20">
                  <p className="text-[11px] font-semibold uppercase text-sky-700 dark:text-sky-400">Check-Out</p>
                  <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedDetail.checkoutTime ? formatLocalTime(selectedDetail.checkoutTime) : 'Not checked out'}
                  </p>
                  {selectedDetail.workingMinutes ? (
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mt-0.5">
                      Total: {(selectedDetail.workingMinutes / 60).toFixed(2)} hrs ({selectedDetail.workingMinutes}m)
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25">
                <div className="flex items-center gap-2 mb-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  <p className="text-xs font-bold uppercase tracking-wide text-rose-700 dark:text-rose-300">
                    Out-of-Geofence Intervals
                  </p>
                </div>
                {selectedDetail.notes ? (
                  <ul className="space-y-1 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {selectedDetail.notes
                      .split(/[;\n]+/)
                      .map((item) => item.trim())
                      .filter(Boolean)
                      .map((entry, idx) => (
                        <li key={idx} className="px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/60 border border-rose-200/70 dark:border-rose-500/20">
                          {entry}
                        </li>
                      ))}
                  </ul>
                ) : (
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    No out-of-geofence exits recorded for this day.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between pt-1 text-xs text-slate-500 dark:text-slate-400">
                <span>Date: {selectedDetail.workDate}</span>
                <span className="font-bold text-slate-700 dark:text-slate-200">Status: {selectedDetail.status}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
