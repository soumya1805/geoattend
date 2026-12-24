import { apiRequest } from './api';
import { Checkin, FieldVisit, LeaveRequest, Location, User } from '../types';

export interface AdminSummaryReport {
  total_checkins: number;
  verified_checkins: number;
  pending_review_checkins: number;
  rejected_checkins: number;
  total_employees: number;
  present_today: number;
  absent_today: number;
  late_today: number;
}

export interface LiveEmployeePos {
  user_id: number;
  user_name: string;
  user_email: string;
  latitude: number;
  longitude: number;
  accuracy_meters: number;
  inside_location_id?: number | null;
  inside_location_name?: string | null;
  geofence_event?: string | null;
  last_updated: string;
}

export const adminMobileService = {
  getSummary: () => apiRequest<AdminSummaryReport>('/admin/reports/attendance', { requiresAuth: true }),
  getUsers: () => apiRequest<User[]>('/admin/users?limit=200', { requiresAuth: true }),
  createUser: (payload: { name: string; email: string; password: string; role: string; department?: string }) =>
    apiRequest<User>('/admin/users', { method: 'POST', body: JSON.stringify(payload), requiresAuth: true }),
  getLocations: () => apiRequest<Location[]>('/admin/locations', { requiresAuth: true }),
  createLocation: (payload: {
    name: string;
    latitude: number;
    longitude: number;
    allowed_radius_meters: number;
    location_type: string;
    address?: string;
  }) => apiRequest<Location>('/admin/locations', { method: 'POST', body: JSON.stringify(payload), requiresAuth: true }),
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
    const qs = status ? `?status=${status}&limit=30` : '?limit=30';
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
  reviewLeave: (leaveId: number, status: 'APPROVED' | 'REJECTED') =>
    apiRequest<LeaveRequest>(`/leaves/admin/${leaveId}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
      requiresAuth: true,
    }),
};
