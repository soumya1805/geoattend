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
} from 'lucide-react-native';
import {
  adminMobileService,
  AnalyticsSummary,
  AuditLogItem,
} from '../../src/services/admin';
import { Location, FieldVisit, LeaveRequest } from '../../src/types';
import { formatLocalDateTime } from '../../src/utils/date';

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

  // Modals
  const [showAddLocation, setShowAddLocation] = useState(false);
  const [locName, setLocName] = useState('');
  const [locLat, setLocLat] = useState('');
  const [locLng, setLocLng] = useState('');
  const [locRadius, setLocRadius] = useState('150');

  const [showAddUser, setShowAddUser] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newDept, setNewDept] = useState('Operations');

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

  const handleCreateLocation = async () => {
    const lat = parseFloat(locLat);
    const lng = parseFloat(locLng);
    const radius = parseFloat(locRadius) || 150;
    if (!locName.trim() || isNaN(lat) || isNaN(lng)) {
      Alert.alert('Invalid Input', 'Enter location name, latitude, and longitude.');
      return;
    }
    try {
      await adminMobileService.createLocation({
        name: locName.trim(),
        latitude: lat,
        longitude: lng,
        allowed_radius_meters: radius,
        location_type: 'OFFICE',
      });
      setShowAddLocation(false);
      setLocName('');
      setLocLat('');
      setLocLng('');
      await loadData();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not create location');
    }
  };

  const handleCreateUser = async () => {
    if (!newName.trim() || !newEmail.trim() || !newPassword.trim()) {
      Alert.alert('Invalid Input', 'Enter full name, email, and password.');
      return;
    }
    try {
      await adminMobileService.createUser({
        name: newName.trim(),
        email: newEmail.trim().toLowerCase(),
        password: newPassword,
        role: 'EMPLOYEE',
        department: newDept.trim() || 'Operations',
      });
      setShowAddUser(false);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      await loadData();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not create employee');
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
                <TouchableOpacity style={styles.addBtn} onPress={() => setShowAddLocation(true)}>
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
                  <Text style={styles.cardMeta}>
                    {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)} · {loc.location_type || 'OFFICE'}
                  </Text>
                </View>
              ))}
            </>
          )}

          {active === 'users' && (
            <>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>Employees & Users ({users.length})</Text>
                <TouchableOpacity style={styles.addBtn} onPress={() => setShowAddUser(true)}>
                  <Plus size={14} color="#FFFFFF" />
                  <Text style={styles.addBtnText}>Add User</Text>
                </TouchableOpacity>
              </View>
              {users.map((u) => (
                <View key={u.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{u.full_name}</Text>
                      <Text style={styles.cardSub}>
                        {u.email} · {u.role}
                      </Text>
                    </View>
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

      {/* Add Location Modal */}
      <Modal visible={showAddLocation} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>Add Geofence Location</Text>
              <TouchableOpacity onPress={() => setShowAddLocation(false)}>
                <X size={20} color="#14123A" />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.input}
              placeholder="Site Name (e.g. Chambal Office)"
              value={locName}
              onChangeText={setLocName}
            />
            <TextInput
              style={styles.input}
              placeholder="Latitude (e.g. 26.4912)"
              keyboardType="numeric"
              value={locLat}
              onChangeText={setLocLat}
            />
            <TextInput
              style={styles.input}
              placeholder="Longitude (e.g. 77.9912)"
              keyboardType="numeric"
              value={locLng}
              onChangeText={setLocLng}
            />
            <TextInput
              style={styles.input}
              placeholder="Radius in meters (e.g. 150)"
              keyboardType="numeric"
              value={locRadius}
              onChangeText={setLocRadius}
            />
            <TouchableOpacity style={styles.submitBtn} onPress={handleCreateLocation}>
              <Text style={styles.submitBtnText}>Create Location</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Add Employee Modal */}
      <Modal visible={showAddUser} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>Add Employee</Text>
              <TouchableOpacity onPress={() => setShowAddUser(false)}>
                <X size={20} color="#14123A" />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.input}
              placeholder="Full Name"
              value={newName}
              onChangeText={setNewName}
            />
            <TextInput
              style={styles.input}
              placeholder="Email Address"
              autoCapitalize="none"
              keyboardType="email-address"
              value={newEmail}
              onChangeText={setNewEmail}
            />
            <TextInput
              style={styles.input}
              placeholder="Password"
              secureTextEntry
              value={newPassword}
              onChangeText={setNewPassword}
            />
            <TextInput
              style={styles.input}
              placeholder="Department"
              value={newDept}
              onChangeText={setNewDept}
            />
            <TouchableOpacity style={styles.submitBtn} onPress={handleCreateUser}>
              <Text style={styles.submitBtnText}>Create Employee</Text>
            </TouchableOpacity>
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
  cardTitle: { fontSize: 14, fontWeight: '800', color: '#14123A', flex: 1 },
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
  submitBtn: {
    backgroundColor: '#4338CA',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
