import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { ShieldCheck, AlertTriangle, MapPin, CheckCircle2, XCircle, Plus, Users, Briefcase } from 'lucide-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { authService } from '../../src/services/auth';
import { adminMobileService, AdminSummaryReport, LiveEmployeePos } from '../../src/services/admin';
import { Checkin, FieldVisit, LeaveRequest, Location, NotificationItem, User } from '../../src/types';
import { formatLocalTime } from '../../src/utils/date';

type AdminTab = 'overview' | 'approvals' | 'sites' | 'visits' | 'team';

export default function SuperAdminScreen() {
  const { user } = useAuth();
  const [section, setSection] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [summary, setSummary] = useState<AdminSummaryReport | null>(null);
  const [livePositions, setLivePositions] = useState<LiveEmployeePos[]>([]);
  const [pendingCheckins, setPendingCheckins] = useState<Checkin[]>([]);
  const [pendingLeaves, setPendingLeaves] = useState<LeaveRequest[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [visits, setVisits] = useState<FieldVisit[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const seenAlertIdsRef = useRef<Set<number>>(new Set());

  // Quick Site Form
  const [siteSearch, setSiteSearch] = useState('');
  const [siteName, setSiteName] = useState('');
  const [siteRadius, setSiteRadius] = useState('150');
  const [assignSiteId, setAssignSiteId] = useState<number | null>(null);
  const [assignUserId, setAssignUserId] = useState<number | null>(null);
  const [assignDate, setAssignDate] = useState(new Date().toISOString().split('T')[0]);
  const [assignEndDate, setAssignEndDate] = useState('');

  // Quick Field Visit Form
  const [visitTitle, setVisitTitle] = useState('');
  const [visitClient, setVisitClient] = useState('');
  const [visitPlace, setVisitPlace] = useState('');
  const [visitDate, setVisitDate] = useState(new Date().toISOString().split('T')[0]);

  // Quick Add Employee Form
  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empPassword, setEmpPassword] = useState('');

  const loadAdminData = useCallback(async () => {
    if (user?.role !== 'ADMIN') return;
    try {
      const [rep, live, chk, lvs, locs, usrs, vis, notifs] = await Promise.all([
        adminMobileService.getSummary(),
        adminMobileService.getLivePositions().catch(() => [] as LiveEmployeePos[]),
        adminMobileService.getCheckins('PENDING_REVIEW').catch(() => ({ items: [], total: 0 })),
        adminMobileService.getPendingLeaves().catch(() => [] as LeaveRequest[]),
        adminMobileService.getLocations().catch(() => [] as Location[]),
        adminMobileService.getUsers().catch(() => [] as User[]),
        adminMobileService.getFieldVisits().catch(() => [] as FieldVisit[]),
        authService.getNotifications().catch(() => [] as NotificationItem[]),
      ]);
      setSummary(rep);
      setLivePositions(live);
      setPendingCheckins(chk.items || []);
      setPendingLeaves(lvs);
      setLocations(locs);
      setUsers(usrs);
      setVisits(vis);
      setNotifications(notifs);

      // Pop live alert if a new unread GEOFENCE EXIT notification arrives
      const exitNotifs = notifs.filter((n) => !n.is_read && n.category === 'GEOFENCE' && n.title.includes('EXIT'));
      for (const n of exitNotifs) {
        if (!seenAlertIdsRef.current.has(n.id)) {
          seenAlertIdsRef.current.add(n.id);
          Alert.alert(n.title, n.message);
          break;
        }
      }
    } catch (err: any) {
      Alert.alert('Admin Sync Error', err?.message || 'Failed to load admin data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.role]);

  useFocusEffect(
    useCallback(() => {
      loadAdminData();
      const id = setInterval(loadAdminData, 20000);
      return () => clearInterval(id);
    }, [loadAdminData])
  );

  if (user?.role !== 'ADMIN') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerBox}>
          <Text style={styles.title}>Admin Access Only</Text>
          <Text style={styles.subText}>Sign in with an ADMIN account to manage your workforce.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const resolvePlace = async (query: string) => {
    const saved = locations.find((l) => l.name.toLowerCase().includes(query.trim().toLowerCase()));
    if (saved) return { lat: saved.latitude, lon: saved.longitude, address: saved.address || saved.name };
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=1&q=${encodeURIComponent(query.trim())}`
    );
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) throw new Error('Location not found. Try a more specific area name.');
    return { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon), address: data[0].display_name as string };
  };

  const handleCreateSite = async () => {
    if (!siteSearch.trim() && !siteName.trim()) {
      Alert.alert('Missing Info', 'Enter a place name to search (e.g. Sarojini Nagar).');
      return;
    }
    try {
      const geo = await resolvePlace(siteSearch || siteName);
      await adminMobileService.createLocation({
        name: siteName.trim() || siteSearch.trim(),
        latitude: geo.lat,
        longitude: geo.lon,
        allowed_radius_meters: parseFloat(siteRadius) || 150,
        location_type: 'OFFICE',
        address: geo.address,
      });
      setSiteSearch('');
      setSiteName('');
      Alert.alert('Site Created', 'New geofence site added.');
      loadAdminData();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not create site.');
    }
  };

  const handleAssignSite = async () => {
    if (!assignSiteId || !assignUserId) {
      Alert.alert('Select Site & Employee', 'Tap a site and an employee first.');
      return;
    }
    try {
      await adminMobileService.assignLocation(
        assignUserId,
        assignSiteId,
        assignDate || undefined,
        assignEndDate || assignDate || undefined
      );
      Alert.alert('Assigned', 'Employee assigned to site for selected date(s).');
      loadAdminData();
    } catch (e: any) {
      Alert.alert('Assign Failed', e.message || 'Could not assign.');
    }
  };

  const handleCreateVisit = async () => {
    if (!visitTitle.trim() || !visitClient.trim() || !visitPlace.trim() || !assignUserId) {
      Alert.alert('Missing Fields', 'Fill title, client, location, and select an employee.');
      return;
    }
    try {
      const geo = await resolvePlace(visitPlace);
      await adminMobileService.createFieldVisit({
        title: visitTitle.trim(),
        client_name: visitClient.trim(),
        address: geo.address,
        latitude: geo.lat,
        longitude: geo.lon,
        allowed_radius_meters: 150,
        assigned_user_id: assignUserId,
        scheduled_date: visitDate,
      });
      setVisitTitle('');
      setVisitClient('');
      setVisitPlace('');
      Alert.alert('Field Visit Assigned', 'Employee has been notified.');
      loadAdminData();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not create field visit.');
    }
  };

  const handleAddEmployee = async () => {
    if (!empName.trim() || !empEmail.trim() || empPassword.length < 8) {
      Alert.alert('Invalid Input', 'Name, valid email, and password (8+ chars) required.');
      return;
    }
    try {
      await adminMobileService.createUser({
        name: empName.trim(),
        email: empEmail.trim().toLowerCase(),
        password: empPassword,
        role: 'EMPLOYEE',
      });
      setEmpName('');
      setEmpEmail('');
      setEmpPassword('');
      Alert.alert('Employee Created', 'Employee can now sign in on the app.');
      loadAdminData();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not create employee.');
    }
  };

  const outsideEmployees = livePositions.filter((p) => !p.inside_location_id || p.geofence_event === 'EXIT');

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadAdminData();
            }}
            tintColor="#4338CA"
          />
        }
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Super Admin</Text>
            <Text style={styles.subText}>Full workforce control from your phone</Text>
          </View>
          <View style={styles.adminBadge}>
            <ShieldCheck size={14} color="#4338CA" />
            <Text style={styles.adminBadgeText}>ADMIN</Text>
          </View>
        </View>

        {/* Sub-Navigation Pills */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
          <View style={styles.pillRow}>
            {(
              [
                ['overview', 'Overview'],
                ['approvals', `Approvals (${pendingCheckins.length + pendingLeaves.length})`],
                ['sites', 'Sites'],
                ['visits', 'Visits'],
                ['team', 'Team'],
              ] as Array<[AdminTab, string]>
            ).map(([key, label]) => (
              <TouchableOpacity
                key={key}
                style={[styles.navPill, section === key && styles.navPillActive]}
                onPress={() => setSection(key)}
              >
                <Text style={[styles.navPillText, section === key && styles.navPillTextActive]}>
                  {label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        {loading ? (
          <ActivityIndicator color="#4338CA" style={{ marginVertical: 40 }} />
        ) : (
          <>
            {section === 'overview' && (
              <>
                {outsideEmployees.length > 0 && (
                  <View style={styles.alertBanner}>
                    <AlertTriangle size={18} color="#DC2626" />
                    <Text style={styles.alertText}>
                      Out of Geofence: {outsideEmployees.map((e) => e.user_name).join(', ')}
                    </Text>
                  </View>
                )}

                <View style={styles.kpiGrid}>
                  <View style={styles.kpiCard}>
                    <Text style={styles.kpiVal}>{summary?.total_employees ?? 0}</Text>
                    <Text style={styles.kpiLbl}>Total Staff</Text>
                  </View>
                  <View style={styles.kpiCard}>
                    <Text style={[styles.kpiVal, { color: '#059669' }]}>{summary?.present_today ?? 0}</Text>
                    <Text style={styles.kpiLbl}>Present</Text>
                  </View>
                  <View style={styles.kpiCard}>
                    <Text style={[styles.kpiVal, { color: '#D97706' }]}>{summary?.pending_review_checkins ?? 0}</Text>
                    <Text style={styles.kpiLbl}>Pending</Text>
                  </View>
                  <View style={styles.kpiCard}>
                    <Text style={[styles.kpiVal, { color: '#DC2626' }]}>{summary?.absent_today ?? 0}</Text>
                    <Text style={styles.kpiLbl}>Absent</Text>
                  </View>
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Live Geofence Alerts ({notifications.filter((n) => n.category === 'GEOFENCE').length})</Text>
                  {notifications.filter((n) => n.category === 'GEOFENCE').slice(0, 5).map((n) => (
                    <View key={n.id} style={styles.rowItem}>
                      <Text style={styles.rowTitle}>{n.title}</Text>
                      <Text style={styles.subText}>{n.message}</Text>
                      <Text style={styles.timeText}>{formatLocalTime(n.created_at)}</Text>
                    </View>
                  ))}
                  {notifications.filter((n) => n.category === 'GEOFENCE').length === 0 && (
                    <Text style={styles.subText}>No geofence exit alerts today.</Text>
                  )}
                </View>
              </>
            )}

            {section === 'approvals' && (
              <>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Pending Check-Ins ({pendingCheckins.length})</Text>
                  {pendingCheckins.length === 0 ? (
                    <Text style={styles.subText}>All check-ins reviewed.</Text>
                  ) : (
                    pendingCheckins.map((c) => (
                      <View key={c.id} style={styles.rowItem}>
                        <Text style={styles.rowTitle}>{(c as any).user_name || `User #${c.user_id}`}</Text>
                        <Text style={styles.subText}>
                          {c.location_name} • {c.attendance_mode} • ±{c.accuracy_meters.toFixed(0)}m
                        </Text>
                        <View style={styles.actionRow}>
                          <TouchableOpacity
                            style={styles.approveBtn}
                            onPress={async () => {
                              await adminMobileService.reviewCheckin(c.id, 'VERIFIED', 'Approved via Mobile Admin');
                              loadAdminData();
                            }}
                          >
                            <CheckCircle2 size={14} color="#059669" />
                            <Text style={styles.approveText}>Approve</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.rejectBtn}
                            onPress={async () => {
                              await adminMobileService.reviewCheckin(c.id, 'REJECTED', 'Rejected via Mobile Admin');
                              loadAdminData();
                            }}
                          >
                            <XCircle size={14} color="#DC2626" />
                            <Text style={styles.rejectText}>Reject</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))
                  )}
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Pending Leaves ({pendingLeaves.length})</Text>
                  {pendingLeaves.length === 0 ? (
                    <Text style={styles.subText}>No pending leave requests.</Text>
                  ) : (
                    pendingLeaves.map((l) => (
                      <View key={l.id} style={styles.rowItem}>
                        <Text style={styles.rowTitle}>{(l as any).user_name || `Leave #${l.id}`} ({l.leave_type})</Text>
                        <Text style={styles.subText}>{l.start_date} to {l.end_date}: {l.reason}</Text>
                        <View style={styles.actionRow}>
                          <TouchableOpacity
                            style={styles.approveBtn}
                            onPress={async () => {
                              await adminMobileService.reviewLeave(l.id, 'APPROVED');
                              loadAdminData();
                            }}
                          >
                            <Text style={styles.approveText}>Approve</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.rejectBtn}
                            onPress={async () => {
                              await adminMobileService.reviewLeave(l.id, 'REJECTED');
                              loadAdminData();
                            }}
                          >
                            <Text style={styles.rejectText}>Reject</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              </>
            )}

            {section === 'sites' && (
              <>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Add New Geofence Site</Text>
                  <TextInput
                    style={styles.input}
                    value={siteSearch}
                    onChangeText={setSiteSearch}
                    placeholder="Search place (e.g. Sarojini Nagar, Delhi)"
                    placeholderTextColor="#94A3B8"
                  />
                  <TextInput
                    style={styles.input}
                    value={siteName}
                    onChangeText={setSiteName}
                    placeholder="Site Display Name (e.g. HQ)"
                    placeholderTextColor="#94A3B8"
                  />
                  <TextInput
                    style={styles.input}
                    value={siteRadius}
                    onChangeText={setSiteRadius}
                    keyboardType="numeric"
                    placeholder="Radius in meters (e.g. 150)"
                    placeholderTextColor="#94A3B8"
                  />
                  <TouchableOpacity style={styles.primaryBtn} onPress={handleCreateSite}>
                    <Plus size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Create Site</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Assign Employee to Site (Date / Range)</Text>
                  <Text style={styles.label}>Tap Site:</Text>
                  <View style={styles.chipWrap}>
                    {locations.map((loc) => (
                      <TouchableOpacity
                        key={loc.id}
                        style={[styles.chip, assignSiteId === loc.id && styles.chipActive]}
                        onPress={() => setAssignSiteId(loc.id)}
                      >
                        <MapPin size={12} color={assignSiteId === loc.id ? '#FFFFFF' : '#4338CA'} />
                        <Text style={[styles.chipText, assignSiteId === loc.id && { color: '#FFFFFF' }]}>
                          {loc.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text style={styles.label}>Tap Employee:</Text>
                  <View style={styles.chipWrap}>
                    {users.filter((u) => u.is_active).map((u) => (
                      <TouchableOpacity
                        key={u.id}
                        style={[styles.chip, assignUserId === u.id && styles.chipActive]}
                        onPress={() => setAssignUserId(u.id)}
                      >
                        <Text style={[styles.chipText, assignUserId === u.id && { color: '#FFFFFF' }]}>
                          {u.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput
                    style={styles.input}
                    value={assignDate}
                    onChangeText={setAssignDate}
                    placeholder="Start Date (YYYY-MM-DD)"
                    placeholderTextColor="#94A3B8"
                  />
                  <TextInput
                    style={styles.input}
                    value={assignEndDate}
                    onChangeText={setAssignEndDate}
                    placeholder="End Date (optional, YYYY-MM-DD)"
                    placeholderTextColor="#94A3B8"
                  />
                  <TouchableOpacity style={styles.primaryBtn} onPress={handleAssignSite}>
                    <Text style={styles.primaryBtnText}>Assign Site</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {section === 'visits' && (
              <>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Assign Field Visit</Text>
                  <TextInput
                    style={styles.input}
                    value={visitTitle}
                    onChangeText={setVisitTitle}
                    placeholder="Visit Title (e.g. Site AMC)"
                    placeholderTextColor="#94A3B8"
                  />
                  <TextInput
                    style={styles.input}
                    value={visitClient}
                    onChangeText={setVisitClient}
                    placeholder="Client Name"
                    placeholderTextColor="#94A3B8"
                  />
                  <TextInput
                    style={styles.input}
                    value={visitPlace}
                    onChangeText={setVisitPlace}
                    placeholder="Location Name (e.g. Sarojini Nagar)"
                    placeholderTextColor="#94A3B8"
                  />
                  <TextInput
                    style={styles.input}
                    value={visitDate}
                    onChangeText={setVisitDate}
                    placeholder="Date (YYYY-MM-DD)"
                    placeholderTextColor="#94A3B8"
                  />
                  <Text style={styles.label}>Select Employee:</Text>
                  <View style={styles.chipWrap}>
                    {users.filter((u) => u.is_active).map((u) => (
                      <TouchableOpacity
                        key={u.id}
                        style={[styles.chip, assignUserId === u.id && styles.chipActive]}
                        onPress={() => setAssignUserId(u.id)}
                      >
                        <Text style={[styles.chipText, assignUserId === u.id && { color: '#FFFFFF' }]}>
                          {u.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TouchableOpacity style={styles.primaryBtn} onPress={handleCreateVisit}>
                    <Briefcase size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Create & Notify</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Recent Field Visits ({visits.length})</Text>
                  {visits.slice(0, 6).map((v) => (
                    <View key={v.id} style={styles.rowItem}>
                      <Text style={styles.rowTitle}>{v.title} — {v.client_name}</Text>
                      <Text style={styles.subText}>{(v as any).assigned_user_name || `Visit #${v.id}`} • {v.scheduled_date} • {v.status}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}

            {section === 'team' && (
              <>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Add New Employee</Text>
                  <TextInput
                    style={styles.input}
                    value={empName}
                    onChangeText={setEmpName}
                    placeholder="Full Name"
                    placeholderTextColor="#94A3B8"
                  />
                  <TextInput
                    style={styles.input}
                    value={empEmail}
                    onChangeText={setEmpEmail}
                    placeholder="Work Email"
                    autoCapitalize="none"
                    placeholderTextColor="#94A3B8"
                  />
                  <TextInput
                    style={styles.input}
                    value={empPassword}
                    onChangeText={setEmpPassword}
                    placeholder="Password (min 8 chars)"
                    secureTextEntry
                    placeholderTextColor="#94A3B8"
                  />
                  <TouchableOpacity style={styles.primaryBtn} onPress={handleAddEmployee}>
                    <Users size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Create Employee</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Employees ({users.length})</Text>
                  {users.map((u) => (
                    <View key={u.id} style={styles.rowItem}>
                      <Text style={styles.rowTitle}>{u.name} ({u.role})</Text>
                      <Text style={styles.subText}>{u.email} • {u.is_active ? 'Active' : 'Inactive'}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F4F5FC' },
  container: { padding: 20, gap: 14, paddingBottom: 32 },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: '#14123A' },
  subText: { fontSize: 12, color: '#64748B', marginTop: 2 },
  adminBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  adminBadgeText: { fontSize: 11, fontWeight: '800', color: '#4338CA' },
  pillRow: { flexDirection: 'row', gap: 8 },
  navPill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
  },
  navPillActive: { backgroundColor: '#4338CA', borderColor: '#4338CA' },
  navPillText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  navPillTextActive: { color: '#FFFFFF' },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 16,
    padding: 14,
  },
  alertText: { flex: 1, color: '#DC2626', fontSize: 12, fontWeight: '700' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  kpiVal: { fontSize: 22, fontWeight: '800', color: '#14123A' },
  kpiLbl: { fontSize: 11, color: '#64748B', marginTop: 2, fontWeight: '600' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: '#14123A' },
  rowItem: { borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 10 },
  rowTitle: { fontSize: 13, fontWeight: '700', color: '#14123A' },
  timeText: { fontSize: 10, color: '#4338CA', marginTop: 2, fontWeight: '600' },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  approveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#D1FAE5',
    paddingVertical: 8,
    borderRadius: 10,
  },
  approveText: { fontSize: 12, fontWeight: '700', color: '#059669' },
  rejectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#FEE2E2',
    paddingVertical: 8,
    borderRadius: 10,
  },
  rejectText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
  input: {
    backgroundColor: '#F4F5FC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    color: '#14123A',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#4338CA',
    borderRadius: 12,
    paddingVertical: 12,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  label: { fontSize: 11, fontWeight: '700', color: '#475569' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#EEF2FF',
  },
  chipActive: { backgroundColor: '#4338CA' },
  chipText: { fontSize: 11, fontWeight: '700', color: '#4338CA' },
});
