import { apiRequest } from './api';
import { AttendanceRecord, Checkin, FieldVisit, LeaveRequest, Location, User } from '../types';

export interface AdminSummaryReport {
  total_checkins: number;
  verified_checkins: number;
  pending_review_checkins: number;
  rejected_checkins: number;
  total_employees: number;
  present_today: number;
  absent_today: number;
  late_today: number;
  on_leave_today?: number;
  missing_checkouts_count?: number;
}

export interface LiveEmployeePos {
  user_id: number;
  user_name: string;
  user_email: string;
  latitude: number;
  longitude: number;
  accuracy_meters: number;
  battery_level?: number | null;
  inside_location_id?: number | null;
  inside_location_name?: string | null;
  geofence_event?: string | null;
  is_mock_location?: boolean;
  last_updated: string;
}

export interface AnalyticsSummary {
  days: number;
  daily_trends: Array<{ date: string; total_checkins: number; verified: number; late: number }>;
  department_breakdown: Array<{ department: string; total_employees: number; present_checkins: number }>;
  mode_breakdown: Array<{ mode: string; count: number }>;
  average_working_hours: number;
  monthly_attendance_percentage: number;
}

export interface AuditLogItem {
  id: number;
  actor_user_id?: number | null;
  action: string;
  target_type?: string | null;
  details?: string | null;
  created_at: string;
}

export const adminMobileService = {
  getSummary: () => apiRequest<AdminSummaryReport>('/admin/reports/attendance', { requiresAuth: true }),
  getAnalytics: (days = 14) =>
    apiRequest<AnalyticsSummary>(`/admin/reports/analytics?days=${days}`, { requiresAuth: true }),
  getRecords: () => apiRequest<AttendanceRecord[]>('/admin/records?limit=50', { requiresAuth: true }),
  getUsers: () => apiRequest<User[]>('/admin/users?limit=200', { requiresAuth: true }),
  createUser: (payload: {
    name: string;
    email: string;
    password: string;
    role: string;
    department?: string;
    phone?: string;
    shift_start_time?: string;
    shift_end_time?: string;
    grace_period_minutes?: number;
    allowed_attendance_modes?: string;
  }) =>
    apiRequest<User>('/admin/users', { method: 'POST', body: JSON.stringify(payload), requiresAuth: true }),
  updateUser: (
    userId: number,
    payload: {
      name?: string;
      role?: string;
      is_active?: boolean;
      department?: string;
      phone?: string;
      shift_start_time?: string;
      shift_end_time?: string;
      grace_period_minutes?: number;
      allowed_attendance_modes?: string;
      reset_password?: string;
    }
  ) =>
    apiRequest<User>(`/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
      requiresAuth: true,
    }),
  toggleUserActive: (userId: number, isActive: boolean) =>
    apiRequest<User>(`/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active: isActive }),
      requiresAuth: true,
    }),
  getLocations: () => apiRequest<Location[]>('/admin/locations', { requiresAuth: true }),
  createLocation: (payload: {
    name: string;
    latitude: number;
    longitude: number;
    allowed_radius_meters: number;
    location_type: string;
    address?: string;
  }) => apiRequest<Location>('/admin/locations', { method: 'POST', body: JSON.stringify(payload), requiresAuth: true }),
  updateLocation: (
    locationId: number,
    payload: {
      name?: string;
      latitude?: number;
      longitude?: number;
      allowed_radius_meters?: number;
      location_type?: string;
      address?: string;
      is_active?: boolean;
    }
  ) =>
    apiRequest<Location>(`/admin/locations/${locationId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
      requiresAuth: true,
    }),
  assignLocation: (userId: number, locationId: number, startDate?: string, endDate?: string) => {
    const params = new URLSearchParams();
    if (startDate) params.set('start_date', startDate);
    if (endDate) params.set('end_date', endDate);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiRequest<any>(`/admin/users/${userId}/locations/${locationId}${qs}`, {
      method: 'POST',
      requiresAuth: true,
    });
  },
  getCheckins: (status?: string) => {
    const qs = status && status !== 'ALL' ? `?status=${status}&limit=40` : '?limit=40';
    return apiRequest<{ items: Checkin[]; total: number }>(`/admin/checkins${qs}`, { requiresAuth: true });
  },
  reviewCheckin: (checkinId: number, status: 'VERIFIED' | 'REJECTED', notes?: string) =>
    apiRequest<Checkin>(`/admin/checkins/${checkinId}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ verification_status: status, review_notes: notes || null }),
      requiresAuth: true,
    }),
  getLivePositions: () => apiRequest<LiveEmployeePos[]>('/tracking/admin/live', { requiresAuth: true }),
  getFieldVisits: () => apiRequest<FieldVisit[]>('/field-visits/admin/all', { requiresAuth: true }),
  createFieldVisit: (payload: {
    title: string;
    client_name: string;
    address?: string;
    latitude: number;
    longitude: number;
    allowed_radius_meters: number;
    assigned_user_id: number;
    scheduled_date: string;
  }) => apiRequest<FieldVisit>('/field-visits/admin', { method: 'POST', body: JSON.stringify(payload), requiresAuth: true }),
  getPendingLeaves: () => apiRequest<LeaveRequest[]>('/leaves/admin/all?status_filter=PENDING', { requiresAuth: true }),
  getAllLeaves: () => apiRequest<LeaveRequest[]>('/leaves/admin/all', { requiresAuth: true }),
  reviewLeave: (leaveId: number, status: 'APPROVED' | 'REJECTED') =>
    apiRequest<LeaveRequest>(`/leaves/admin/${leaveId}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
      requiresAuth: true,
    }),
  getAuditLogs: () => apiRequest<AuditLogItem[]>('/admin/audit-logs?limit=40', { requiresAuth: true }),
};
