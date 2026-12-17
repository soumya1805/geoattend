export type UserRole = 'USER' | 'ADMIN';
export type LocationType = 'OFFICE' | 'FIELD' | 'REMOTE';
export type AttendanceMode = 'OFFICE' | 'FIELD' | 'REMOTE';
export type VerificationStatus = 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED';
export type FieldVisitStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type LeaveType = 'SICK' | 'CASUAL' | 'ANNUAL' | 'UNPAID' | 'WORK_FROM_HOME';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  department?: string | null;
  phone?: string | null;
  shift_start_time?: string;
  shift_end_time?: string;
  grace_period_minutes?: number;
  allowed_attendance_modes?: string;
  face_consent_given?: boolean;
  has_face_reference?: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  refresh_token?: string;
  token_type: string;
  expires_in: number;
  session_id?: number;
  user: User;
}

export interface Location {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  allowed_radius_meters: number;
  is_active: boolean;
  location_type?: LocationType;
  address?: string | null;
  require_selfie?: boolean;
  require_face_match?: boolean;
  created_at: string;
}

export interface CoordinateCheckResponse {
  is_eligible: boolean;
  distance_meters: number;
  allowed_radius_meters: number;
  accuracy_meters: number;
  is_accuracy_acceptable: boolean;
  anomaly_detected?: boolean;
  message: string;
}

export interface CheckoutInfo {
  id: number;
  latitude: number;
  longitude: number;
  accuracy_meters: number;
  notes?: string | null;
  captured_at: string;
  server_received_at: string;
}

export interface FaceMatchSummary {
  similarity_score: number;
  threshold: number;
  confidence_level: string;
  liveness_score: number;
  liveness_passed: boolean;
  matched: boolean;
  method: string;
  notes?: string | null;
}

export interface Checkin {
  id: number;
  user_id: number;
  location_id: number;
  photo_key: string;
  latitude: number;
  longitude: number;
  accuracy_meters: number;
  distance_meters?: number | null;
  attendance_mode?: AttendanceMode;
  is_mock_location?: boolean;
  is_late?: boolean;
  late_minutes?: number;
  captured_at: string;
  server_received_at: string;
  verification_status: VerificationStatus;
  review_notes?: string;
  reviewed_by?: number;
  reviewed_at?: string;
  location_name?: string;
  photo_url?: string;
  checkout?: CheckoutInfo | null;
  face_verification?: FaceMatchSummary | null;
}

export interface AttendanceRecord {
  id: number;
  work_date: string;
  attendance_mode: AttendanceMode;
  status: string;
  checkin_time?: string | null;
  checkout_time?: string | null;
  working_minutes: number;
  late_minutes: number;
  is_late: boolean;
  missing_checkout: boolean;
  location_name?: string | null;
}

export interface TodayStatusResponse {
  work_date: string;
  is_checked_in: boolean;
  is_checked_out: boolean;
  active_checkin?: Checkin | null;
  today_record?: AttendanceRecord | null;
  elapsed_working_minutes: number;
  has_missing_previous_checkout: boolean;
  missing_checkout_dates: string[];
}

export interface FieldVisit {
  id: number;
  title: string;
  client_name: string;
  address?: string | null;
  latitude: number;
  longitude: number;
  allowed_radius_meters: number;
  scheduled_date: string;
  status: FieldVisitStatus;
  started_at?: string | null;
  completed_at?: string | null;
  notes?: string | null;
}

export interface LeaveRequest {
  id: number;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  reason: string;
  status: LeaveStatus;
  review_notes?: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  category: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface FaceProfileStatus {
  face_consent_given: boolean;
  face_consent_at?: string | null;
  has_reference_photo: boolean;
  recent_verifications_count: number;
}

export interface UserSession {
  id: number;
  device_name?: string | null;
  device_platform?: string | null;
  ip_address?: string | null;
  is_revoked: boolean;
  last_active_at: string;
  created_at: string;
}
