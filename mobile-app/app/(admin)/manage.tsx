import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Navigation,
  BarChart3,
  Building2,
  Users,
  CalendarDays,
  FileText,
  Plus,
  X,
  CheckCircle2,
  XCircle,
  Edit2,
} from 'lucide-react-native';
import {
  adminMobileService,
  AnalyticsSummary,
  AuditLogItem,
} from '../../src/services/admin';
import { Location, FieldVisit, LeaveRequest } from '../../src/types';
import { formatLocalDateTime } from '../../src/utils/date';
import { MobileGeofencePicker } from '../../src/components/MobileGeofencePicker';

type ManageModule = 'fieldvisits' | 'analytics' | 'locations' | 'users' | 'leaves' | 'audit';

const MODULES: { id: ManageModule; label: string; icon: any }[] = [
  { id: 'fieldvisits', label: 'Field Visits', icon: Navigation },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'locations', label: 'Locations', icon: Building2 },
  { id: 'users', label: 'Employees', icon: Users },
  { id: 'leaves', label: 'Leaves', icon: CalendarDays },
  { id: 'audit', label: 'Audit Logs', icon: FileText },
];

export default function AdminManageScreen() {
  const [active, setActive] = useState<ManageModule>('fieldvisits');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [visits, setVisits] = useState<FieldVisit[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [locations, setLocations] = useState<Location[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  // Location Add / Edit Modal State
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [editingLocation, setEditingLocation] = useState<Location | null>(null);
  const [locName, setLocName] = useState('');
  const [locAddress, setLocAddress] = useState('');
  const [locLat, setLocLat] = useState('26.4912');
  const [locLng, setLocLng] = useState('77.9912');
  const [locRadius, setLocRadius] = useState('150');
  const [locType, setLocType] = useState<'OFFICE' | 'FIELD' | 'REMOTE'>('OFFICE');
  const [locActive, setLocActive] = useState(true);

  // Employee Add / Edit Modal State
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'USER' | 'ADMIN'>('USER');
  const [newDept, setNewDept] = useState('Operations');
  const [newPhone, setNewPhone] = useState('');
  const [newShiftStart, setNewShiftStart] = useState('09:00');
  const [newShiftEnd, setNewShiftEnd] = useState('18:00');
  const [newGrace, setNewGrace] = useState('15');
  const [newModes, setNewModes] = useState('OFFICE,FIELD,REMOTE');
  const [newUserActive, setNewUserActive] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [v, an, locs, us, lvs, aud] = await Promise.all([
        adminMobileService.getFieldVisits(),
        adminMobileService.getAnalytics(),
        adminMobileService.getLocations(),
        adminMobileService.getUsers(),
        adminMobileService.getAllLeaves(),
        adminMobileService.getAuditLogs(),
      ]);
      setVisits(v || []);
      setAnalytics(an);
      setLocations(locs || []);
      setUsers(us || []);
      setLeaves(lvs || []);
      setAuditLogs(aud || []);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to load management data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAddLocation = () => {
    setEditingLocation(null);
    setLocName('');
    setLocAddress('');
    setLocLat('26.4912');
    setLocLng('77.9912');
    setLocRadius('150');
    setLocType('OFFICE');
    setLocActive(true);
    setShowLocationModal(true);
  };

  const openEditLocation = (loc: Location) => {
    setEditingLocation(loc);
    setLocName(loc.name);
    setLocAddress(loc.address || '');
    setLocLat(String(loc.latitude));
    setLocLng(String(loc.longitude));
    setLocRadius(String(loc.allowed_radius_meters));
    setLocType((loc.location_type as any) || 'OFFICE');
    setLocActive(loc.is_active);
    setShowLocationModal(true);
  };

  const handleSaveLocation = async () => {
    const lat = parseFloat(locLat);
    const lng = parseFloat(locLng);
    const radius = parseFloat(locRadius) || 150;
    if (!locName.trim() || isNaN(lat) || isNaN(lng)) {
      Alert.alert('Invalid Input', 'Enter location name, latitude, and longitude.');
      return;
    }
    try {
      if (editingLocation) {
        await adminMobileService.updateLocation(editingLocation.id, {
          name: locName.trim(),
          address: locAddress.trim() || undefined,
          latitude: lat,
          longitude: lng,
          allowed_radius_meters: radius,
          location_type: locType,
          is_active: locActive,
        });
      } else {
        await adminMobileService.createLocation({
          name: locName.trim(),
          address: locAddress.trim() || undefined,
          latitude: lat,
          longitude: lng,
          allowed_radius_meters: radius,
          location_type: locType,
        });
      }
      setShowLocationModal(false);
      await loadData();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not save location');
    }
  };

  const openAddUser = () => {
    setEditingUser(null);
    setNewName('');
    setNewEmail('');
    setNewPassword('');
    setNewRole('USER');
    setNewDept('Operations');
    setNewPhone('');
    setNewShiftStart('09:00');
    setNewShiftEnd('18:00');
    setNewGrace('15');
    setNewModes('OFFICE,FIELD,REMOTE');
    setNewUserActive(true);
    setShowUserModal(true);
  };

  const openEditUser = (u: any) => {
    setEditingUser(u);
    setNewName(u.name || '');
    setNewEmail(u.email || '');
    setNewPassword('');
    setNewRole(u.role === 'ADMIN' ? 'ADMIN' : 'USER');
    setNewDept(u.department || '');
    setNewPhone(u.phone || '');
    setNewShiftStart(u.shift_start_time || '09:00');
    setNewShiftEnd(u.shift_end_time || '18:00');
    setNewGrace(String(u.grace_period_minutes ?? 15));
    setNewModes(u.allowed_attendance_modes || 'OFFICE,FIELD,REMOTE');
    setNewUserActive(u.is_active !== false);
    setShowUserModal(true);
  };

  const handleSaveUser = async () => {
    if (!newName.trim() || (!editingUser && (!newEmail.trim() || !newPassword.trim()))) {
      Alert.alert('Invalid Input', 'Enter full name, email, and password.');
      return;
    }
    try {
      if (editingUser) {
        await adminMobileService.updateUser(editingUser.id, {
          name: newName.trim(),
          role: newRole,
          is_active: newUserActive,
          department: newDept.trim() || undefined,
          phone: newPhone.trim() || undefined,
          shift_start_time: newShiftStart.trim() || '09:00',
          shift_end_time: newShiftEnd.trim() || '18:00',
          grace_period_minutes: parseInt(newGrace, 10) || 15,
          allowed_attendance_modes: newModes.trim() || 'OFFICE,FIELD,REMOTE',
          reset_password: newPassword.trim() ? newPassword.trim() : undefined,
        });
      } else {
        await adminMobileService.createUser({
          name: newName.trim(),
          email: newEmail.trim().toLowerCase(),
          password: newPassword,
          role: newRole,
          department: newDept.trim() || 'Operations',
          phone: newPhone.trim() || undefined,
          shift_start_time: newShiftStart.trim() || '09:00',
          shift_end_time: newShiftEnd.trim() || '18:00',
          grace_period_minutes: parseInt(newGrace, 10) || 15,
          allowed_attendance_modes: newModes.trim() || 'OFFICE,FIELD,REMOTE',
        });
      }
      setShowUserModal(false);
      await loadData();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not save employee');
    }
  };

  const handleToggleUser = async (u: any) => {
    try {
      await adminMobileService.toggleUserActive(u.id, !u.is_active);
      await loadData();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not update user status');
    }
  };

  const handleReviewLeave = async (id: number, decision: 'APPROVED' | 'REJECTED') => {
    try {
      await adminMobileService.reviewLeave(id, decision);
      await loadData();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not update leave');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Management Hub</Text>
        <Text style={styles.headerSub}>Field Visits · Analytics · Locations · Team · Leaves · Audit</Text>
      </View>

      <View style={styles.chipBarWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipBar}>
          {MODULES.map((m) => {
            const Icon = m.icon;
            const selected = active === m.id;
            return (
              <TouchableOpacity
                key={m.id}
                style={[styles.chip, selected && styles.chipActive]}
                onPress={() => setActive(m.id)}
              >
                <Icon size={14} color={selected ? '#FFFFFF' : '#4338CA'} />
                <Text style={[styles.chipText, selected && styles.chipTextActive]}>{m.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#4338CA" />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.container}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadData();
              }}
              tintColor="#4338CA"
            />
          }
        >
          {active === 'fieldvisits' && (
            <>
              <Text style={styles.sectionTitle}>Field Visits ({visits.length})</Text>
              {visits.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>No field visits scheduled.</Text>
                </View>
              ) : (
                visits.map((v) => (
                  <View key={v.id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{v.title}</Text>
                      <View style={styles.pillIndigo}>
                        <Text style={styles.pillIndigoText}>{v.status}</Text>
                      </View>
                    </View>
                    <Text style={styles.cardSub}>
                      {(v as any).user_name || `Visit #${v.id}`} · {v.client_name || 'Client Site'}
                    </Text>
                    <Text style={styles.cardMeta}>{v.address || 'GPS Verified'}</Text>
                  </View>
                ))
              )}
            </>
          )}

          {active === 'analytics' && (
            <>
              <Text style={styles.sectionTitle}>Workforce Analytics</Text>
              <View style={styles.kpiGrid}>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiVal}>{(analytics as any)?.attendance_rate ?? 0}%</Text>
                  <Text style={styles.kpiLbl}>Attendance Rate</Text>
                </View>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiVal}>{(analytics as any)?.punctuality_rate ?? 0}%</Text>
                  <Text style={styles.kpiLbl}>On-Time Rate</Text>
                </View>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiVal}>{analytics?.average_working_hours ?? 0}h</Text>
                  <Text style={styles.kpiLbl}>Avg Work Hours</Text>
                </View>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiVal}>{(analytics as any)?.total_checkins ?? 0}</Text>
                  <Text style={styles.kpiLbl}>Total Check-Ins</Text>
                </View>
              </View>
            </>
          )}

          {active === 'locations' && (
            <>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>Geofence Locations ({locations.length})</Text>
                <TouchableOpacity style={styles.addBtn} onPress={openAddLocation}>
                  <Plus size={14} color="#FFFFFF" />
                  <Text style={styles.addBtnText}>Add Site</Text>
                </TouchableOpacity>
              </View>
              {locations.map((loc) => (
                <View key={loc.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{loc.name}</Text>
                    <View style={styles.pillIndigo}>
                      <Text style={styles.pillIndigoText}>{loc.allowed_radius_meters}m</Text>
                    </View>
                  </View>
                  {!!loc.address && <Text style={styles.cardSub}>{loc.address}</Text>}
                  <Text style={styles.cardMeta}>
                    {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)} · {loc.location_type || 'OFFICE'} ·{' '}
                    {loc.is_active ? 'Active' : 'Inactive'}
                  </Text>
                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: '#EEF2FF' }]}
                      onPress={() => openEditLocation(loc)}
                    >
                      <Edit2 size={13} color="#4338CA" />
                      <Text style={[styles.actionText, { color: '#4338CA' }]}>Edit / Draw Geofence</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </>
          )}

          {active === 'users' && (
            <>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>Employees & Users ({users.length})</Text>
                <TouchableOpacity style={styles.addBtn} onPress={openAddUser}>
                  <Plus size={14} color="#FFFFFF" />
                  <Text style={styles.addBtnText}>Add User</Text>
                </TouchableOpacity>
              </View>
              {users.map((u) => (
                <View key={u.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{u.name || `Employee #${u.id}`}</Text>
                      <Text style={styles.cardSub}>
                        {u.email} · {u.role}
                      </Text>
                      <Text style={styles.cardMeta}>
                        {u.department || 'General'} · {u.shift_start_time || '09:00'}-{u.shift_end_time || '18:00'}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 6 }}>
                      <TouchableOpacity
                        style={[
                          styles.statusToggle,
                          { backgroundColor: u.is_active ? '#ECFDF5' : '#FFF1F2' },
                        ]}
                        onPress={() => handleToggleUser(u)}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '800',
                            color: u.is_active ? '#047857' : '#BE123C',
                          }}
                        >
                          {u.is_active ? 'ACTIVE' : 'DISABLED'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: '#EEF2FF' }]}
                      onPress={() => openEditUser(u)}
                    >
                      <Edit2 size={13} color="#4338CA" />
                      <Text style={[styles.actionText, { color: '#4338CA' }]}>Edit Employee</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </>
          )}

          {active === 'leaves' && (
            <>
              <Text style={styles.sectionTitle}>Leave Requests ({leaves.length})</Text>
              {leaves.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>No leave requests found.</Text>
                </View>
              ) : (
                leaves.map((lv) => (
                  <View key={lv.id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{(lv as any).user_name || `Leave #${lv.id}`}</Text>
                      <View style={styles.pillIndigo}>
                        <Text style={styles.pillIndigoText}>{lv.status}</Text>
                      </View>
                    </View>
                    <Text style={styles.cardSub}>
                      {lv.leave_type} · {lv.start_date} to {lv.end_date}
                    </Text>
                    {!!lv.reason && <Text style={styles.cardMeta}>{lv.reason}</Text>}
                    {lv.status === 'PENDING' && (
                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          style={[styles.actionBtn, { backgroundColor: '#ECFDF5' }]}
                          onPress={() => handleReviewLeave(lv.id, 'APPROVED')}
                        >
                          <CheckCircle2 size={14} color="#047857" />
                          <Text style={[styles.actionText, { color: '#047857' }]}>Approve</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.actionBtn, { backgroundColor: '#FFF1F2' }]}
                          onPress={() => handleReviewLeave(lv.id, 'REJECTED')}
                        >
                          <XCircle size={14} color="#BE123C" />
                          <Text style={[styles.actionText, { color: '#BE123C' }]}>Reject</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                ))
              )}
            </>
          )}

          {active === 'audit' && (
            <>
              <Text style={styles.sectionTitle}>Security Audit Logs ({auditLogs.length})</Text>
              <Text style={styles.auditExplain}>
                Tracks every admin action (approvals, rejections, user/geofence changes) for compliance.
              </Text>
              {auditLogs.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>No audit log entries recorded yet.</Text>
                </View>
              ) : (
                auditLogs.map((log) => (
                  <View key={log.id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{log.action}</Text>
                      <Text style={styles.cardMeta}>{formatLocalDateTime(log.created_at)}</Text>
                    </View>
                    <Text style={styles.cardSub}>
                      By {(log as any).actor_name || `Admin #${log.actor_user_id}`} · {(log as any).entity_type || (log as any).target_type || 'System'} #
                      {(log as any).entity_id ?? (log as any).target_id ?? '—'}
                    </Text>
                  </View>
                ))
              )}
            </>
          )}
        </ScrollView>
      )}

      {/* Add / Edit Location + Interactive Pin-Drop & Geofence Draw Modal */}
      <Modal visible={showLocationModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: '90%' }]}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>
                {editingLocation ? 'Edit Location & Geofence' : 'Add Geofence Location'}
              </Text>
              <TouchableOpacity onPress={() => setShowLocationModal(false)}>
                <X size={20} color="#14123A" />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 12 }}>
              <MobileGeofencePicker
                latitude={parseFloat(locLat)}
                longitude={parseFloat(locLng)}
                radiusMeters={parseFloat(locRadius)}
                onChange={(lat, lng, radius, addr, place) => {
                  setLocLat(String(lat));
                  setLocLng(String(lng));
                  if (radius !== undefined) setLocRadius(String(radius));
                  if (addr) setLocAddress(addr);
                  if (place && !locName.trim()) setLocName(place);
                }}
              />

              <TextInput
                style={styles.input}
                placeholder="Site Name (e.g. Chambal Office)"
                value={locName}
                onChangeText={setLocName}
              />

              <View style={styles.typeRow}>
                {(['OFFICE', 'FIELD', 'REMOTE'] as const).map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[styles.typeChip, locType === t && styles.typeChipActive]}
                    onPress={() => setLocType(t)}
                  >
                    <Text style={[styles.typeChipText, locType === t && styles.typeChipTextActive]}>{t}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Latitude"
                  keyboardType="numeric"
                  value={locLat}
                  onChangeText={setLocLat}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Longitude"
                  keyboardType="numeric"
                  value={locLng}
                  onChangeText={setLocLng}
                />
              </View>

              <TextInput
                style={styles.input}
                placeholder="Radius in meters (e.g. 150)"
                keyboardType="numeric"
                value={locRadius}
                onChangeText={setLocRadius}
              />

              <TextInput
                style={styles.input}
                placeholder="Address (optional)"
                value={locAddress}
                onChangeText={setLocAddress}
              />

              <TouchableOpacity style={styles.submitBtn} onPress={handleSaveLocation}>
                <Text style={styles.submitBtnText}>
                  {editingLocation ? 'Save Location Changes' : 'Create Location'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Add / Edit Employee Modal */}
      <Modal visible={showUserModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: '90%' }]}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>
                {editingUser ? `Edit: ${editingUser.name}` : 'Add Employee'}
              </Text>
              <TouchableOpacity onPress={() => setShowUserModal(false)}>
                <X size={20} color="#14123A" />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 12 }}>
              <TextInput
                style={styles.input}
                placeholder="Full Name"
                value={newName}
                onChangeText={setNewName}
              />
              <TextInput
                style={[styles.input, editingUser && { opacity: 0.6 }]}
                placeholder="Email Address"
                autoCapitalize="none"
                keyboardType="email-address"
                editable={!editingUser}
                value={newEmail}
                onChangeText={setNewEmail}
              />
              <TextInput
                style={styles.input}
                placeholder={editingUser ? 'Reset Password (optional)' : 'Password'}
                secureTextEntry
                value={newPassword}
                onChangeText={setNewPassword}
              />

              <View style={styles.typeRow}>
                {(['USER', 'ADMIN'] as const).map((r) => (
                  <TouchableOpacity
                    key={r}
                    style={[styles.typeChip, newRole === r && styles.typeChipActive]}
                    onPress={() => setNewRole(r)}
                  >
                    <Text style={[styles.typeChipText, newRole === r && styles.typeChipTextActive]}>
                      {r === 'ADMIN' ? 'SUPER ADMIN' : 'EMPLOYEE'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Department"
                  value={newDept}
                  onChangeText={setNewDept}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Phone"
                  value={newPhone}
                  onChangeText={setNewPhone}
                />
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Shift Start (09:00)"
                  value={newShiftStart}
                  onChangeText={setNewShiftStart}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Shift End (18:00)"
                  value={newShiftEnd}
                  onChangeText={setNewShiftEnd}
                />
              </View>

              <TextInput
                style={styles.input}
                placeholder="Allowed Modes (OFFICE,FIELD,REMOTE)"
                value={newModes}
                onChangeText={setNewModes}
              />

              <TouchableOpacity style={styles.submitBtn} onPress={handleSaveUser}>
                <Text style={styles.submitBtnText}>
                  {editingUser ? 'Save Employee Changes' : 'Create Employee'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F4F5FC' },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#14123A' },
  headerSub: { fontSize: 11, color: '#64748B', fontWeight: '600', marginTop: 1 },
  chipBarWrap: { backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  chipBar: { paddingHorizontal: 14, paddingVertical: 10, gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#EEF2FF',
  },
  chipActive: { backgroundColor: '#4338CA' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#4338CA' },
  chipTextActive: { color: '#FFFFFF' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { padding: 16, paddingBottom: 32, gap: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#14123A' },
  auditExplain: { fontSize: 12, color: '#64748B', marginBottom: 4 },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyText: { color: '#64748B', fontSize: 13, fontWeight: '600' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: '#14123A' },
  cardSub: { fontSize: 12, color: '#475569', marginTop: 3 },
  cardMeta: { fontSize: 11, color: '#64748B', marginTop: 2 },
  pillIndigo: { backgroundColor: '#EEF2FF', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  pillIndigoText: { fontSize: 10, fontWeight: '800', color: '#4338CA' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiBox: {
    width: '48.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  kpiVal: { fontSize: 24, fontWeight: '800', color: '#4338CA' },
  kpiLbl: { fontSize: 12, fontWeight: '600', color: '#64748B', marginTop: 2 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#4338CA',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  addBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  statusToggle: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 10,
  },
  actionText: { fontSize: 12, fontWeight: '700' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 10,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: '#14123A' },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#14123A',
    backgroundColor: '#F8FAFC',
  },
  typeRow: { flexDirection: 'row', gap: 8 },
  typeChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
  },
  typeChipActive: { backgroundColor: '#4338CA' },
  typeChipText: { fontSize: 11, fontWeight: '800', color: '#4338CA' },
  typeChipTextActive: { color: '#FFFFFF' },
  submitBtn: {
    backgroundColor: '#4338CA',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
