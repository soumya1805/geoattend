import React, { useEffect, useState } from 'react';
import { LeaveRequest, LeaveStatus } from '../types';
import { getAdminLeaves, reviewLeaveRequest } from '../services/api';
import { CalendarOff, CheckCircle2, XCircle, Clock } from 'lucide-react';

export const LeavesView: React.FC = () => {
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [filter, setFilter] = useState<LeaveStatus | 'ALL'>('ALL');
  const [isLoading, setIsLoading] = useState(true);

  const loadLeaves = async () => {
    try {
      setIsLoading(true);
      const data = await getAdminLeaves(filter === 'ALL' ? undefined : filter);
      setLeaves(data);
    } catch (err) {
      console.error('Failed to load leaves:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLeaves();
  }, [filter]);

  const handleReview = async (id: number, status: LeaveStatus) => {
    const note = status === 'REJECTED' ? window.prompt('Optional rejection note:') || undefined : undefined;
    try {
      await reviewLeaveRequest(id, status, note);
      loadLeaves();
    } catch (err: any) {
      alert(err.message || 'Failed to review leave request.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <CalendarOff className="w-5 h-5 text-sky-400" />
          <span>Leave Management</span>
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Review employee leave requests and automatically synchronize approved leave days with attendance reports
        </p>
      </div>

      <div className="flex gap-2">
        {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
              filter === s
                ? 'bg-sky-500 text-white border-sky-500'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
              <tr>
                <th className="px-5 py-3.5">Employee</th>
                <th className="px-5 py-3.5">Type & Dates</th>
                <th className="px-5 py-3.5">Reason</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-slate-400">
                    Loading leave requests...
                  </td>
                </tr>
              ) : leaves.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-slate-500">
                    No leave requests found.
                  </td>
                </tr>
              ) : (
                leaves.map((lr) => (
                  <tr key={lr.id} className="hover:bg-slate-800/40">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-white">{lr.user_name || `User #${lr.user_id}`}</p>
                      <p className="text-[11px] text-slate-400">{lr.department || lr.user_email}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 text-[10px] font-bold">
                        {lr.leave_type.replace(/_/g, ' ')}
                      </span>
                      <p className="text-[11px] text-slate-300 mt-1 font-mono">
                        {lr.start_date} &rarr; {lr.end_date}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 max-w-xs text-slate-300">
                      <p>{lr.reason}</p>
                      {lr.review_notes && (
                        <p className="text-[10px] text-slate-500 mt-0.5">Note: {lr.review_notes}</p>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          lr.status === 'APPROVED'
                            ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                            : lr.status === 'REJECTED'
                            ? 'bg-rose-500/10 text-rose-500 border-rose-500/30'
                            : 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                        }`}
                      >
                        {lr.status === 'APPROVED' ? <CheckCircle2 className="w-3 h-3" /> : lr.status === 'REJECTED' ? <XCircle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                        {lr.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {lr.status === 'PENDING' ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            onClick={() => handleReview(lr.id, 'APPROVED')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 text-[11px] font-semibold hover:bg-emerald-500/20"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleReview(lr.id, 'REJECTED')}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-500 border border-rose-500/20 text-[11px] font-semibold hover:bg-rose-500/20"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-500">Reviewed</span>
                      )}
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
