export type UserRole = 'USER' | 'ADMIN';
export type LocationType = 'OFFICE' | 'FIELD' | 'REMOTE';
export type AttendanceMode = 'OFFICE' | 'FIELD' | 'REMOTE';
export type VerificationStatus = 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED';
export type AttendanceStatus =
  | 'PRESENT'
  | 'LATE'
  | 'HALF_DAY'
  | 'MISSING_CHECKOUT'
  | 'PENDING_REVIEW'
  | 'REJECTED'
  | 'ON_LEAVE';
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
  shift_start_time: string;
  shift_end_time: string;
  grace_period_minutes: number;
  allowed_attendance_modes: string;
  face_consent_given: boolean;
  has_face_reference: boolean;
  created_at: string;
}

export interface AdminUserCreate {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  department?: string;
  phone?: string;
  shift_start_time: string;
  shift_end_time: string;
  grace_period_minutes: number;
  allowed_attendance_modes: string;
  is_active: boolean;
}

export interface AdminUserUpdate {
  name?: string;
  role?: UserRole;
  is_active?: boolean;
  department?: string;
  phone?: string;
  shift_start_time?: string;
  shift_end_time?: string;
  grace_period_minutes?: number;
  allowed_attendance_modes?: string;
  reset_password?: string;
}

export interface AuthResponse {
  access_token: string;
  refresh_token?: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface Location {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  allowed_radius_meters: number;
  is_active: boolean;
  location_type: LocationType;
  address?: string | null;
  require_selfie: boolean;
  require_face_match: boolean;
  assigned_users_count?: number;
  created_at: string;
}

export interface LocationCreate {
  name: string;
  latitude: number;
  longitude: number;
  allowed_radius_meters: number;
  is_active?: boolean;
  location_type?: LocationType;
  address?: string;
  require_selfie?: boolean;
  require_face_match?: boolean;
}

export interface LocationUpdate {
  name?: string;
  latitude?: number;
  longitude?: number;
  allowed_radius_meters?: number;
  is_active?: boolean;
  location_type?: LocationType;
  address?: string;
  require_selfie?: boolean;
  require_face_match?: boolean;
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
  attendance_mode: AttendanceMode;
  is_mock_location: boolean;
  anomaly_flags?: string | null;
  is_late: boolean;
  late_minutes: number;
  captured_at: string;
  server_received_at: string;
  verification_status: VerificationStatus;
  review_notes?: string | null;
  reviewed_by?: number | null;
  reviewed_at?: string | null;
  location_name?: string | null;
  user_name?: string | null;
  user_email?: string | null;
  photo_url?: string | null;
  checkout?: CheckoutInfo | null;
  face_verification?: FaceMatchSummary | null;
}

export interface CheckinListResponse {
  items: Checkin[];
  total: number;
  limit: number;
  offset: number;
}

export interface AttendanceRecord {
  id: number;
  user_id: number;
  work_date: string;
  checkin_id?: number | null;
  checkout_id?: number | null;
  location_id?: number | null;
  attendance_mode: AttendanceMode;
  status: AttendanceStatus;
  checkin_time?: string | null;
  checkout_time?: string | null;
  working_minutes: number;
  late_minutes: number;
  is_late: boolean;
  missing_checkout: boolean;
  user_name?: string | null;
  user_email?: string | null;
  department?: string | null;
  location_name?: string | null;
  notes?: string | null;
}

export interface AttendanceSummaryReport {
  total_checkins: number;
  verified_checkins: number;
  pending_review_checkins: number;
  rejected_checkins: number;
  unique_users_checked_in: number;
  total_employees: number;
  present_today: number;
  absent_today: number;
  late_today: number;
  on_leave_today: number;
  missing_checkouts_count: number;
}

export interface DailyTrendPoint {
  date: string;
  total: number;
  verified: number;
  late: number;
  rejected: number;
}

export interface DepartmentStat {
  department: string;
  employees: number;
  present_records: number;
  late_records: number;
  avg_working_minutes: number;
}

export interface AnalyticsReport {
  period_days: number;
  monthly_attendance_percentage: number;
  average_working_hours: number;
  total_late_arrivals: number;
  total_missing_checkouts: number;
  daily_trends: DailyTrendPoint[];
  department_stats: DepartmentStat[];
}

export interface LiveEmployeePosition {
  user_id: number;
  user_name: string;
  user_email: string;
  department?: string | null;
  latitude: number;
  longitude: number;
  accuracy_meters: number;
  battery_level?: number | null;
  is_mock_location: boolean;
  inside_location_id?: number | null;
  inside_location_name?: string | null;
  geofence_event?: string | null;
  last_updated: string;
  is_checked_in_today: boolean;
}

export interface EmployeeLocationHistory {
  id: number;
  user_id: number;
  latitude: number;
  longitude: number;
  accuracy_meters: number;
  battery_level?: number | null;
  is_mock_location: boolean;
  inside_location_name?: string | null;
  geofence_event?: string | null;
  recorded_at: string;
  server_received_at: string;
}

export interface FieldVisit {
  id: number;
  title: string;
  client_name: string;
  address?: string | null;
  latitude: number;
  longitude: number;
  allowed_radius_meters: number;
  assigned_user_id: number;
  assigned_user_name?: string | null;
  assigned_user_email?: string | null;
  scheduled_date: string;
  status: FieldVisitStatus;
  started_at?: string | null;
  completed_at?: string | null;
  start_photo_url?: string | null;
  completion_photo_url?: string | null;
  notes?: string | null;
  created_at: string;
}

export interface FieldVisitCreate {
  title: string;
  client_name: string;
  address?: string;
  latitude: number;
  longitude: number;
  allowed_radius_meters: number;
  assigned_user_id: number;
  scheduled_date: string;
  notes?: string;
}

export interface LeaveRequest {
  id: number;
  user_id: number;
  user_name?: string | null;
  user_email?: string | null;
  department?: string | null;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  reason: string;
  status: LeaveStatus;
  review_notes?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  category: string;
  title: string;
  message: string;
  related_type?: string | null;
  related_id?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AuditLogItem {
  id: number;
  actor_user_id?: number | null;
  actor_name?: string | null;
  actor_email?: string | null;
  action: string;
  target_type: string;
  target_id?: string | null;
  details?: string | null;
  ip_address?: string | null;
  created_at: string;
}
