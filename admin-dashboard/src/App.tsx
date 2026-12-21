import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from './context/AuthContext';
import { LoginScreen } from './components/LoginScreen';
import { Navbar } from './components/Navbar';
import { Sidebar, TabKey } from './components/Sidebar';
import { OverviewView } from './components/OverviewView';
import { LiveMapView } from './components/LiveMapView';
import { AttendanceView } from './components/AttendanceView';
import { FieldVisitsView } from './components/FieldVisitsView';
import { AnalyticsView } from './components/AnalyticsView';
import { LocationsView } from './components/LocationsView';
import { UsersView } from './components/UsersView';
import { LeavesView } from './components/LeavesView';
import { AuditLogsView } from './components/AuditLogsView';
import { PhotoReviewModal } from './components/PhotoReviewModal';
import {
  Location,
  User,
  Checkin,
  AttendanceSummaryReport,
  VerificationStatus,
  NotificationItem,
} from './types';
import {
  getAttendanceReport,
  getAdminLocations,
  getAdminUsers,
  getAdminCheckins,
  reviewCheckin,
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getAdminLeaves,
  getWebSocketUrl,
} from './services/api';

export const AppContent: React.FC = () => {
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  const [activeTab, setActiveTab] = useState<TabKey>('overview');

  const [report, setReport] = useState<AttendanceSummaryReport | null>(null);
  const [locations, setLocations] = useState<Location[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [totalCheckins, setTotalCheckins] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [pendingLeavesCount, setPendingLeavesCount] = useState(0);
  const [wsConnected, setWsConnected] = useState(false);
  const [geofenceAlert, setGeofenceAlert] = useState<{
    user_name: string;
    site_name: string;
    timestamp: string;
  } | null>(null);

  // Filters for Attendance
  const [statusFilter, setStatusFilter] = useState<VerificationStatus | 'ALL'>('ALL');
  const [locationFilter, setLocationFilter] = useState<number | 'ALL'>('ALL');
  const [startDateFilter, setStartDateFilter] = useState<string>('');
  const [endDateFilter, setEndDateFilter] = useState<string>('');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [autoRefresh, setAutoRefresh] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [selectedReviewCheckin, setSelectedReviewCheckin] = useState<Checkin | null>(null);

  const loadData = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      setIsRefreshing(true);
      const [reportRes, locsRes, usersRes, notifsRes, leavesRes] = await Promise.all([
        getAttendanceReport(),
        getAdminLocations(),
        getAdminUsers(),
        getNotifications().catch(() => [] as NotificationItem[]),
        getAdminLeaves('PENDING').catch(() => []),
      ]);
      setReport(reportRes);
      setLocations(locsRes);
      setUsers(usersRes);
      setNotifications(notifsRes);
      setPendingLeavesCount(leavesRes.length);

      const checkinFilters: any = {
        limit: pageSize,
        skip: (page - 1) * pageSize,
      };
      if (statusFilter !== 'ALL') checkinFilters.status = statusFilter;
      if (locationFilter !== 'ALL') checkinFilters.locationId = locationFilter;
      if (startDateFilter) checkinFilters.startDate = startDateFilter;
      if (endDateFilter) checkinFilters.endDate = endDateFilter;

      const checkinsRes = await getAdminCheckins(checkinFilters);
      setCheckins(checkinsRes.items || []);
      setTotalCheckins(checkinsRes.total || 0);
    } catch (err: any) {
      console.error('Data loading error:', err);
    } finally {
      setIsRefreshing(false);
    }
  }, [isAuthenticated, page, statusFilter, locationFilter, startDateFilter, endDateFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Periodic Auto-refresh (every 30 seconds)
  useEffect(() => {
    if (!autoRefresh || !isAuthenticated) return;
    const interval = setInterval(() => {
      loadData();
    }, 30000);
    return () => clearInterval(interval);
  }, [autoRefresh, isAuthenticated, loadData]);

  // Live WebSocket stream for real-time check-ins, location updates & notifications
  useEffect(() => {
    if (!isAuthenticated) return;
    const wsUrl = getWebSocketUrl();
    if (!wsUrl) return;

    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => setWsConnected(false);
      ws.onerror = () => setWsConnected(false);
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg?.event === 'geofence_alert' && msg?.data) {
            setGeofenceAlert(msg.data);
          }
        } catch {
          // ignore non-JSON messages
        }
        loadData();
      };
    } catch {
      setWsConnected(false);
    }

    return () => {
      if (ws) ws.close();
    };
  }, [isAuthenticated, loadData]);

  const handleQuickApprove = async (checkinId: number) => {
    try {
      await reviewCheckin(checkinId, 'VERIFIED', 'Quick approved via Admin Dashboard');
      loadData();
    } catch (err: any) {
      alert(`Error approving: ${err.message}`);
    }
  };

  const handleQuickReject = async (checkinId: number) => {
    const reason = window.prompt('Enter rejection reason (optional):');
    if (reason === null) return;
    try {
      await reviewCheckin(checkinId, 'REJECTED', reason || 'Rejected by supervisor');
      loadData();
    } catch (err: any) {
      alert(`Error rejecting: ${err.message}`);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs">Authenticating session...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col font-sans">
      <Navbar
        onRefreshAll={loadData}
        isRefreshing={isRefreshing}
        notifications={notifications}
        wsConnected={wsConnected}
        onMarkRead={async (id) => {
          await markNotificationRead(id);
          loadData();
        }}
        onMarkAllRead={async () => {
          await markAllNotificationsRead();
          loadData();
        }}
      />

      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          pendingCount={report?.pending_review_checkins}
          pendingLeavesCount={pendingLeavesCount}
        />

        <main className="flex-1 overflow-y-auto p-6 bg-gradient-to-br from-slate-950 via-slate-950 to-slate-900">
          <div className="max-w-7xl mx-auto">
            {geofenceAlert && (
              <div className="mb-5 flex items-center justify-between gap-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-rose-200 shadow-lg shadow-rose-500/10 animate-pulse">
                <div className="flex items-center gap-3 text-xs">
                  <span className="inline-flex h-2.5 w-2.5 rounded-full bg-rose-500" />
                  <span>
                    <strong className="font-bold text-white">Out-of-Geofence Alert:</strong>{' '}
                    {geofenceAlert.user_name} exited <strong>{geofenceAlert.site_name}</strong> during working hours.
                  </span>
                </div>
                <button
                  onClick={() => setGeofenceAlert(null)}
                  className="rounded-lg px-2.5 py-1 text-[11px] font-semibold bg-rose-500/20 hover:bg-rose-500/30 text-rose-100"
                >
                  Dismiss
                </button>
              </div>
            )}
            {activeTab === 'overview' && (
              <OverviewView
                report={report}
                totalUsers={users.length}
                recentCheckins={checkins}
                onReviewCheckin={(c) => setSelectedReviewCheckin(c)}
                onNavigateToAttendance={(filter) => {
                  if (filter) setStatusFilter(filter);
                  setActiveTab('attendance');
                }}
                onNavigateToLocations={() => setActiveTab('locations')}
              />
            )}

            {activeTab === 'livemap' && <LiveMapView locations={locations} />}

            {activeTab === 'attendance' && (
              <AttendanceView
                checkins={checkins}
                total={totalCheckins}
                locations={locations}
                selectedStatus={statusFilter}
                onChangeStatus={(s) => {
                  setStatusFilter(s);
                  setPage(1);
                }}
                selectedLocationId={locationFilter}
                onChangeLocation={(l) => {
                  setLocationFilter(l);
                  setPage(1);
                }}
                startDate={startDateFilter}
                onChangeStartDate={(d) => {
                  setStartDateFilter(d);
                  setPage(1);
                }}
                endDate={endDateFilter}
                onChangeEndDate={(d) => {
                  setEndDateFilter(d);
                  setPage(1);
                }}
                onReviewCheckin={(c) => setSelectedReviewCheckin(c)}
                onQuickApprove={handleQuickApprove}
                onQuickReject={handleQuickReject}
                page={page}
                onPageChange={setPage}
                pageSize={pageSize}
                isLoading={isRefreshing}
                onRefresh={loadData}
                autoRefreshEnabled={autoRefresh}
                onToggleAutoRefresh={() => setAutoRefresh(!autoRefresh)}
              />
            )}

            {activeTab === 'fieldvisits' && <FieldVisitsView users={users} locations={locations} />}

            {activeTab === 'analytics' && <AnalyticsView />}

            {activeTab === 'locations' && (
              <LocationsView
                locations={locations}
                users={users}
                onReloadLocations={loadData}
              />
            )}

            {activeTab === 'users' && (
              <UsersView users={users} locations={locations} onReloadUsers={loadData} />
            )}

            {activeTab === 'leaves' && <LeavesView />}

            {activeTab === 'audit' && <AuditLogsView />}
          </div>
        </main>
      </div>

      {selectedReviewCheckin && (
        <PhotoReviewModal
          checkin={selectedReviewCheckin}
          onClose={() => setSelectedReviewCheckin(null)}
          onUpdated={() => {
            loadData();
          }}
        />
      )}
    </div>
  );
};

export default function App() {
  return <AppContent />;
}
