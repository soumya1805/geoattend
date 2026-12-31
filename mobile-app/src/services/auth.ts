import { Platform } from 'react-native';
import { apiRequest } from './api';
import {
  AuthResponse,
  User,
  Location,
  CoordinateCheckResponse,
  TodayStatusResponse,
  AttendanceRecord,
  CheckoutInfo,
  FieldVisit,
  LeaveRequest,
  LeaveType,
  NotificationItem,
  FaceProfileStatus,
  UserSession,
} from '../types';

export const authService = {
  async register(payload: {
    name: string;
    email: string;
    password: string;
    confirm_password: string;
    consent_privacy_policy: boolean;
    department?: string;
    phone?: string;
  }): Promise<AuthResponse> {
    return apiRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        device_name: `GeoAttend Mobile (${Platform.OS})`,
        device_platform: Platform.OS,
      }),
      requiresAuth: false,
    });
  },

  async registerCompany(payload: {
    company_name: string;
    name: string;
    email: string;
    password: string;
    confirm_password: string;
    phone?: string;
  }): Promise<AuthResponse> {
    return apiRequest<AuthResponse>('/auth/register-company', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        consent_privacy_policy: true,
        device_name: `GeoAttend Mobile (${Platform.OS})`,
        device_platform: Platform.OS,
      }),
      requiresAuth: false,
    });
  },

  async login(payload: { email: string; password: string }): Promise<AuthResponse> {
    return apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        device_name: `GeoAttend Mobile (${Platform.OS})`,
        device_platform: Platform.OS,
      }),
      requiresAuth: false,
    });
  },

  async logoutServer(): Promise<void> {
    try {
      await apiRequest('/auth/logout', { method: 'POST', requiresAuth: true });
    } catch {
      // Ignore network errors during local logout
    }
  },

  async forgotPassword(email: string): Promise<{ message: string; reset_token?: string }> {
    return apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
      requiresAuth: false,
    });
  },

  async resetPassword(payload: {
    token: string;
    new_password: string;
    confirm_password: string;
  }): Promise<{ message: string }> {
    return apiRequest('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
      requiresAuth: false,
    });
  },

  async getMe(): Promise<User> {
    return apiRequest<User>('/users/me', { method: 'GET', requiresAuth: true });
  },

  async updateProfile(payload: { name?: string; phone?: string }): Promise<User> {
    return apiRequest<User>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
      requiresAuth: true,
    });
  },

  async changePassword(payload: {
    current_password: string;
    new_password: string;
    confirm_password: string;
  }): Promise<{ message: string }> {
    return apiRequest('/users/me/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
      requiresAuth: true,
    });
  },

  async getAssignedLocations(): Promise<Location[]> {
    return apiRequest<Location[]>('/locations', { method: 'GET', requiresAuth: true });
  },

  async checkLocationCoordinates(
    locationId: number,
    coords: { latitude: number; longitude: number; accuracy_meters: number; is_mock_location?: boolean }
  ): Promise<CoordinateCheckResponse> {
    return apiRequest<CoordinateCheckResponse>(`/locations/${locationId}/check`, {
      method: 'POST',
      body: JSON.stringify(coords),
      requiresAuth: true,
    });
  },

  async getTodayStatus(): Promise<TodayStatusResponse> {
    return apiRequest<TodayStatusResponse>('/checkins/today/status', { method: 'GET', requiresAuth: true });
  },

  async checkout(payload: {
    checkin_id?: number;
    latitude: number;
    longitude: number;
    accuracy_meters: number;
    is_mock_location?: boolean;
    notes?: string;
  }): Promise<CheckoutInfo> {
    const formData = new FormData();
    if (payload.checkin_id !== undefined) formData.append('checkin_id', String(payload.checkin_id));
    formData.append('latitude', String(payload.latitude));
    formData.append('longitude', String(payload.longitude));
    formData.append('accuracy_meters', String(payload.accuracy_meters));
    formData.append('is_mock_location', String(Boolean(payload.is_mock_location)));
    formData.append('captured_at', new Date().toISOString());
    if (payload.notes) formData.append('notes', payload.notes);

    return apiRequest<CheckoutInfo>('/checkins/checkout', {
      method: 'POST',
      body: formData,
      requiresAuth: true,
    });
  },

  async getMyRecords(): Promise<AttendanceRecord[]> {
    return apiRequest<AttendanceRecord[]>('/checkins/records/me?limit=30', { method: 'GET', requiresAuth: true });
  },

  async sendLocationPing(payload: {
    latitude: number;
    longitude: number;
    accuracy_meters: number;
    speed_mps?: number | null;
    is_mock_location?: boolean;
  }): Promise<void> {
    await apiRequest('/tracking/ping', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        recorded_at: new Date().toISOString(),
      }),
      requiresAuth: true,
    });
  },

  async getMyFieldVisits(): Promise<FieldVisit[]> {
    return apiRequest<FieldVisit[]>('/field-visits/me', { method: 'GET', requiresAuth: true });
  },

  async getSelectableFieldSites(): Promise<Location[]> {
    return apiRequest<Location[]>('/field-visits/me/sites', { method: 'GET', requiresAuth: true });
  },

  async selfLogFieldVisit(payload: {
    site_name: string;
    duration_text: string;
    latitude: number;
    longitude: number;
    accuracy_meters: number;
    is_mock_location?: boolean;
    location_id?: number;
    notes?: string;
    photoUri: string;
  }): Promise<FieldVisit> {
    const formData = new FormData();
    formData.append('site_name', payload.site_name);
    formData.append('duration_text', payload.duration_text);
    formData.append('latitude', String(payload.latitude));
    formData.append('longitude', String(payload.longitude));
    formData.append('accuracy_meters', String(payload.accuracy_meters));
    formData.append('is_mock_location', String(Boolean(payload.is_mock_location)));
    if (payload.location_id) formData.append('location_id', String(payload.location_id));
    if (payload.notes) formData.append('notes', payload.notes);

    const filename = payload.photoUri.split('/').pop() || 'field_visit.jpg';
    const match = /\.(\w+)$/.exec(filename);
    const type = match ? `image/${match[1]}` : 'image/jpeg';
    formData.append('photo', { uri: payload.photoUri, name: filename, type } as any);

    return apiRequest<FieldVisit>('/field-visits/me/self-checkin', {
      method: 'POST',
      body: formData,
      requiresAuth: true,
    });
  },

  async startFieldVisit(
    visitId: number,
    payload: {
      latitude: number;
      longitude: number;
      accuracy_meters: number;
      is_mock_location?: boolean;
      notes?: string;
      photoUri: string;
    }
  ): Promise<FieldVisit> {
    const formData = new FormData();
    formData.append('latitude', String(payload.latitude));
    formData.append('longitude', String(payload.longitude));
    formData.append('accuracy_meters', String(payload.accuracy_meters));
    formData.append('is_mock_location', String(Boolean(payload.is_mock_location)));
    if (payload.notes) formData.append('notes', payload.notes);

    const filename = payload.photoUri.split('/').pop() || 'visit_start.jpg';
    const match = /\.(\w+)$/.exec(filename);
    const type = match ? `image/${match[1]}` : 'image/jpeg';
    formData.append('photo', { uri: payload.photoUri, name: filename, type } as any);

    return apiRequest<FieldVisit>(`/field-visits/${visitId}/start`, {
      method: 'POST',
      body: formData,
      requiresAuth: true,
    });
  },

  async completeFieldVisit(
    visitId: number,
    payload: { latitude: number; longitude: number; notes?: string }
  ): Promise<FieldVisit> {
    const formData = new FormData();
    formData.append('latitude', String(payload.latitude));
    formData.append('longitude', String(payload.longitude));
    if (payload.notes) formData.append('notes', payload.notes);

    return apiRequest<FieldVisit>(`/field-visits/${visitId}/complete`, {
      method: 'POST',
      body: formData,
      requiresAuth: true,
    });
  },

  async getMyLeaves(): Promise<LeaveRequest[]> {
    return apiRequest<LeaveRequest[]>('/leaves/me', { method: 'GET', requiresAuth: true });
  },

  async submitLeave(payload: {
    leave_type: LeaveType;
    start_date: string;
    end_date: string;
    reason: string;
  }): Promise<LeaveRequest> {
    return apiRequest<LeaveRequest>('/leaves', {
      method: 'POST',
      body: JSON.stringify(payload),
      requiresAuth: true,
    });
  },

  async getNotifications(): Promise<NotificationItem[]> {
    return apiRequest<NotificationItem[]>('/notifications?limit=30', { method: 'GET', requiresAuth: true });
  },

  async markNotificationRead(id: number): Promise<void> {
    await apiRequest(`/notifications/${id}/read`, { method: 'PATCH', requiresAuth: true });
  },

  async getFaceProfile(): Promise<FaceProfileStatus> {
    return apiRequest<FaceProfileStatus>('/users/me/face-reference', { method: 'GET', requiresAuth: true });
  },

  async enrollFaceReference(photoUri: string, consentGiven: boolean): Promise<FaceProfileStatus> {
    const formData = new FormData();
    formData.append('consent_given', String(consentGiven));
    const filename = photoUri.split('/').pop() || 'face_ref.jpg';
    const match = /\.(\w+)$/.exec(filename);
    const type = match ? `image/${match[1]}` : 'image/jpeg';
    formData.append('photo', { uri: photoUri, name: filename, type } as any);

    return apiRequest<FaceProfileStatus>('/users/me/face-reference', {
      method: 'POST',
      body: formData,
      requiresAuth: true,
    });
  },

  async deleteFaceReference(): Promise<void> {
    await apiRequest('/users/me/face-reference', { method: 'DELETE', requiresAuth: true });
  },

  async getSessions(): Promise<UserSession[]> {
    return apiRequest<UserSession[]>('/auth/sessions', { method: 'GET', requiresAuth: true });
  },

  async revokeSession(sessionId: number): Promise<void> {
    await apiRequest(`/auth/sessions/${sessionId}`, { method: 'DELETE', requiresAuth: true });
  },
};
