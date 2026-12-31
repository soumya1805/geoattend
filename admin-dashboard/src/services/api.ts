import {
  User,
  AuthResponse,
  AdminUserCreate,
  AdminUserUpdate,
  Location,
  LocationCreate,
  LocationUpdate,
  Checkin,
  CheckinListResponse,
  AttendanceRecord,
  AttendanceSummaryReport,
  AnalyticsReport,
  VerificationStatus,
  LiveEmployeePosition,
  EmployeeLocationHistory,
  FieldVisit,
  FieldVisitCreate,
  FieldVisitStatus,
  LeaveRequest,
  LeaveStatus,
  NotificationItem,
  AuditLogItem,
} from '../types';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  'https://geoattend-api-fa56.onrender.com';

const TOKEN_KEY = 'geoattend_admin_token';
const USER_KEY = 'geoattend_admin_user';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredAuth(token: string, user: User): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearStoredAuth(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getStoredUser(): User | null {
  const data = localStorage.getItem(USER_KEY);
  if (!data) return null;
  try {
    return JSON.parse(data) as User;
  } catch {
    return null;
  }
}

interface RequestOptions extends RequestInit {
  requiresAuth?: boolean;
}

export async function apiRequest<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (options.requiresAuth !== false) {
    const token = getStoredToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const res = await fetch(url, { ...options, headers });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err.detail) {
        message = typeof err.detail === 'string' ? err.detail : JSON.stringify(err.detail);
      }
    } catch {
      if (res.statusText) message = res.statusText;
    }
    throw new Error(message);
  }

  if (res.status === 204) {
    return {} as T;
  }

  return (await res.json()) as T;
}

export async function fetchPrivatePhotoBlobUrl(photoEndpoint: string): Promise<string> {
  const token = getStoredToken();
  const url = `${API_BASE_URL}${photoEndpoint.startsWith('/') ? photoEndpoint : `/${photoEndpoint}`}`;

  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!res.ok) {
    throw new Error(`Failed to load photo: ${res.statusText}`);
  }

  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

// WebSocket helper
export function getWebSocketUrl(): string | null {
  const token = getStoredToken();
  if (!token) return null;
  const base = API_BASE_URL || window.location.origin;
  const wsBase = base.replace(/^http/i, 'ws');
  return `${wsBase}/ws?token=${encodeURIComponent(token)}`;
}

// Authentication
export async function loginAdmin(email: string, password: string): Promise<AuthResponse> {
  const res = await apiRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
      device_name: 'Admin Web Browser',
      device_platform: 'web',
    }),
    requiresAuth: false,
  });

  if (res.user.role !== 'ADMIN') {
    throw new Error('Access denied. Administrator privileges required to access this dashboard.');
  }

  setStoredAuth(res.access_token, res.user);
  return res;
}

export async function registerCompanyAdmin(payload: {
  company_name: string;
  name: string;
  email: string;
  password: string;
  confirm_password: string;
  phone?: string;
}): Promise<AuthResponse> {
  const res = await apiRequest<AuthResponse>('/auth/register-company', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      consent_privacy_policy: true,
      device_name: 'Admin Web Browser',
      device_platform: 'web',
    }),
    requiresAuth: false,
  });
  setStoredAuth(res.access_token, res.user);
  return res;
}

// Locations
export async function getAdminLocations(): Promise<Location[]> {
  return apiRequest<Location[]>('/admin/locations');
}

export async function createAdminLocation(data: LocationCreate): Promise<Location> {
  return apiRequest<Location>('/admin/locations', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateAdminLocation(id: number, data: LocationUpdate): Promise<Location> {
  return apiRequest<Location>(`/admin/locations/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export async function getLocationAssignedUsers(locationId: number): Promise<User[]> {
  return apiRequest<User[]>(`/admin/locations/${locationId}/users`);
}

export async function assignUserToLocation(
  userId: number,
  locationId: number,
  startDate?: string,
  endDate?: string
): Promise<any> {
  const params = new URLSearchParams();
  if (startDate) params.set('start_date', startDate);
  if (endDate) params.set('end_date', endDate);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<any>(`/admin/users/${userId}/locations/${locationId}${qs}`, {
    method: 'POST',
  });
}

export async function removeUserFromLocation(userId: number, locationId: number): Promise<any> {
  return apiRequest<any>(`/admin/users/${userId}/locations/${locationId}`, {
    method: 'DELETE',
  });
}

// Checkins, Attendance Records & Analytics
export interface CheckinFilters {
  userId?: number;
  locationId?: number;
  status?: VerificationStatus;
  startDate?: string;
  endDate?: string;
  skip?: number;
  limit?: number;
}

export async function getAdminCheckins(filters: CheckinFilters = {}): Promise<CheckinListResponse> {
  const params = new URLSearchParams();
  if (filters.userId !== undefined) params.append('user_id', filters.userId.toString());
  if (filters.locationId !== undefined) params.append('location_id', filters.locationId.toString());
  if (filters.status) params.append('verification_status', filters.status);
  if (filters.startDate) params.append('start_date', filters.startDate);
  if (filters.endDate) params.append('end_date', filters.endDate);
  if (filters.skip !== undefined) params.append('skip', filters.skip.toString());
  if (filters.limit !== undefined) params.append('limit', filters.limit.toString());

  const query = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<CheckinListResponse>(`/admin/checkins${query}`);
}

export async function reviewCheckin(
  checkinId: number,
  status: VerificationStatus,
  reviewNotes?: string
): Promise<Checkin> {
  return apiRequest<Checkin>(`/admin/checkins/${checkinId}/review`, {
    method: 'PATCH',
    body: JSON.stringify({
      verification_status: status,
      review_notes: reviewNotes || null,
    }),
  });
}

export async function getAdminAttendanceRecords(
  startDate?: string,
  endDate?: string
): Promise<AttendanceRecord[]> {
  const params = new URLSearchParams();
  if (startDate) params.append('start_date', startDate);
  if (endDate) params.append('end_date', endDate);
  const query = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<AttendanceRecord[]>(`/admin/records${query}`);
}

export async function getAttendanceReport(locationId?: number): Promise<AttendanceSummaryReport> {
  const query = locationId ? `?location_id=${locationId}` : '';
  return apiRequest<AttendanceSummaryReport>(`/admin/reports/attendance${query}`);
}

export async function getAnalyticsReport(days: number = 30): Promise<AnalyticsReport> {
  return apiRequest<AnalyticsReport>(`/admin/reports/analytics?days=${days}`);
}

// Users
export async function getAdminUsers(): Promise<User[]> {
  return apiRequest<User[]>('/admin/users?limit=200');
}

export async function createAdminUser(data: AdminUserCreate): Promise<User> {
  return apiRequest<User>('/admin/users', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateAdminUser(userId: number, data: AdminUserUpdate): Promise<User> {
  return apiRequest<User>(`/admin/users/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export async function getUserAssignedLocations(userId: number): Promise<Location[]> {
  return apiRequest<Location[]>(`/admin/users/${userId}/locations`);
}

// Live Tracking
export async function getLiveEmployeePositions(): Promise<LiveEmployeePosition[]> {
  return apiRequest<LiveEmployeePosition[]>('/tracking/admin/live');
}

export async function getEmployeeLocationTrail(userId: number): Promise<EmployeeLocationHistory[]> {
  return apiRequest<EmployeeLocationHistory[]>(`/tracking/admin/history/${userId}?limit=100`);
}

// Field Visits
export async function getAdminFieldVisits(statusFilter?: FieldVisitStatus): Promise<FieldVisit[]> {
  const q = statusFilter ? `?status_filter=${statusFilter}` : '';
  return apiRequest<FieldVisit[]>(`/field-visits/admin/all${q}`);
}

export async function createFieldVisit(data: FieldVisitCreate): Promise<FieldVisit> {
  return apiRequest<FieldVisit>('/field-visits/admin', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateFieldVisit(visitId: number, status: FieldVisitStatus, notes?: string): Promise<FieldVisit> {
  return apiRequest<FieldVisit>(`/field-visits/admin/${visitId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, notes }),
  });
}

// Leave Management
export async function getAdminLeaves(statusFilter?: LeaveStatus): Promise<LeaveRequest[]> {
  const q = statusFilter ? `?status_filter=${statusFilter}` : '';
  return apiRequest<LeaveRequest[]>(`/leaves/admin/all${q}`);
}

export async function reviewLeaveRequest(
  leaveId: number,
  status: LeaveStatus,
  reviewNotes?: string
): Promise<LeaveRequest> {
  return apiRequest<LeaveRequest>(`/leaves/admin/${leaveId}/review`, {
    method: 'PATCH',
    body: JSON.stringify({ status, review_notes: reviewNotes || null }),
  });
}

// Notifications & Audit Logs
export async function getNotifications(): Promise<NotificationItem[]> {
  return apiRequest<NotificationItem[]>('/notifications?limit=50');
}

export async function markNotificationRead(notificationId: number): Promise<NotificationItem> {
  return apiRequest<NotificationItem>(`/notifications/${notificationId}/read`, { method: 'PATCH' });
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiRequest('/notifications/read-all', { method: 'POST' });
}

export async function getAuditLogs(actionFilter?: string): Promise<AuditLogItem[]> {
  const q = actionFilter ? `?action=${encodeURIComponent(actionFilter)}` : '';
  return apiRequest<AuditLogItem[]>(`/admin/audit-logs${q}`);
}
