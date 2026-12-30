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
import { useRouter, useFocusEffect } from 'expo-router';
import {
  ShieldCheck,
  AlertTriangle,
  MapPin,
  CheckCircle2,
  XCircle,
  Plus,
  Users,
  Briefcase,
  LogOut,
  BarChart3,
  Clock,
  Navigation,
  CalendarOff,
  FileSearch,
  LayoutDashboard,
} from 'lucide-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { authService } from '../../src/services/auth';
import {
  adminMobileService,
  AdminSummaryReport,
  AnalyticsSummary,
  AuditLogItem,
  LiveEmployeePos,
} from '../../src/services/admin';
import { AttendanceRecord, Checkin, FieldVisit, LeaveRequest, Location, NotificationItem, User } from '../../src/types';
import { formatLocalDateTime, formatLocalTime } from '../../src/utils/date';

type ModuleKey =
  | 'overview'
  | 'livemap'
  | 'attendance'
  | 'fieldvisits'
  | 'analytics'
  | 'locations'
  | 'users'
  | 'leaves'
  | 'audit';

export default function SuperAdminPortalScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [activeModule, setActiveModule] = useState<ModuleKey>('overview');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [summary, setSummary] = useState<AdminSummaryReport | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [livePositions, setLivePositions] = useState<LiveEmployeePos[]>([]);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [checkinFilter, setCheckinFilter] = useState<'ALL' | 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED'>('ALL');
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [visits, setVisits] = useState<FieldVisit[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const seenAlertIdsRef = useRef<Set<number>>(new Set());

  // Forms
  const [siteSearch, setSiteSearch] = useState('');
  const [siteName, setSiteName] = useState('');
  const [siteRadius, setSiteRadius] = useState('150');
  const [assignSiteId, setAssignSiteId] = useState<number | null>(null);
  const [assignUserId, setAssignUserId] = useState<number | null>(null);
  const [assignDate, setAssignDate] = useState(new Date().toISOString().split('T')[0]);
  const [assignEndDate, setAssignEndDate] = useState('');

  const [visitTitle, setVisitTitle] = useState('');
  const [visitClient, setVisitClient] = useState('');
  const [visitPlace, setVisitPlace] = useState('');
  const [visitDate, setVisitDate] = useState(new Date().toISOString().split('T')[0]);

  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empPassword, setEmpPassword] = useState('');

  const loadAll = useCallback(async () => {
    if (user?.role !== 'ADMIN') return;
    try {
      const [rep, ana, live, chk, rec, lvs, locs, usrs, vis, aud, notifs] = await Promise.all([
        adminMobileService.getSummary(),
        adminMobileService.getAnalytics(14).catch(() => null),
        adminMobileService.getLivePositions().catch(() => [] as LiveEmployeePos[]),
        adminMobileService.getCheckins(checkinFilter).catch(() => ({ items: [], total: 0 })),
        adminMobileService.getRecords().catch(() => [] as AttendanceRecord[]),
        adminMobileService.getAllLeaves().catch(() => [] as LeaveRequest[]),
        adminMobileService.getLocations().catch(() => [] as Location[]),
        adminMobileService.getUsers().catch(() => [] as User[]),
        adminMobileService.getFieldVisits().catch(() => [] as FieldVisit[]),
        adminMobileService.getAuditLogs().catch(() => [] as AuditLogItem[]),
        authService.getNotifications().catch(() => [] as NotificationItem[]),
      ]);
      setSummary(rep);
      setAnalytics(ana);
      setLivePositions(live);
      setCheckins(chk.items || []);
      setRecords(rec);
      setLeaves(lvs);
      setLocations(locs);
      setUsers(usrs);
      setVisits(vis);
      setAuditLogs(aud);
      setNotifications(notifs);

      const exitNotifs = notifs.filter((n) => !n.is_read && n.category === 'GEOFENCE' && n.title.includes('EXIT'));
      for (const n of exitNotifs) {
        if (!seenAlertIdsRef.current.has(n.id)) {
          seenAlertIdsRef.current.add(n.id);
          Alert.alert(n.title, n.message);
          break;
        }
      }
    } catch (err: any) {
      Alert.alert('Admin Sync Error', err?.message || 'Could not load admin data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.role, checkinFilter]);

  useFocusEffect(
    useCallback(() => {
      loadAll();
      const id = setInterval(loadAll, 20000);
      return () => clearInterval(id);
    }, [loadAll])
  );

  const handleSignOut = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  const resolvePlace = async (query: string) => {
    const saved = locations.find((l) => l.name.toLowerCase().includes(query.trim().toLowerCase()));
    if (saved) return { lat: saved.latitude, lon: saved.longitude, address: saved.address || saved.name };
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=1&q=${encodeURIComponent(query.trim())}`
    );
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) throw new Error('Location not found. Try a clearer name.');
    return { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon), address: data[0].display_name as string };
  };

  const modules: Array<{ key: ModuleKey; label: string; Icon: any }> = [
    { key: 'overview', label: 'Overview', Icon: LayoutDashboard },
    { key: 'livemap', label: 'Live Map', Icon: Navigation },
    { key: 'attendance', label: 'Attendance', Icon: Clock },
    { key: 'fieldvisits', label: 'Field Visits', Icon: Briefcase },
    { key: 'analytics', label: 'Analytics', Icon: BarChart3 },
    { key: 'locations', label: 'Locations', Icon: MapPin },
    { key: 'users', label: 'Employees', Icon: Users },
    { key: 'leaves', label: 'Leaves', Icon: CalendarOff },
    { key: 'audit', label: 'Audit Logs', Icon: FileSearch },
  ];

  const outsideEmployees = livePositions.filter((p) => !p.inside_location_id || p.geofence_event === 'EXIT');

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Deep Navy Top Header matching Web Admin */}
      <View style={styles.topHeader}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={styles.logoBox}>
            <ShieldCheck size={20} color="#34D399" />
          </View>
          <View>
            <Text style={styles.headerTitle}>GeoAttend Super Admin</Text>
            <Text style={styles.headerSub}>{user?.email}</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.logoutPill} onPress={handleSignOut}>
          <LogOut size={16} color="#FCA5A5" />
          <Text style={styles.logoutPillText}>Sign Out</Text>
        </TouchableOpacity>
      </View>

      {/* Horizontal Module Bar (all 9 web pages) */}
      <View style={styles.moduleBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, gap: 8 }}>
          {modules.map(({ key, label, Icon }) => {
            const active = activeModule === key;
            return (
              <TouchableOpacity
                key={key}
                style={[styles.modPill, active && styles.modPillActive]}
                onPress={() => setActiveModule(key)}
              >
                <Icon size={14} color={active ? '#FFFFFF' : '#4338CA'} />
                <Text style={[styles.modPillText, active && { color: '#FFFFFF' }]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadAll();
            }}
            tintColor="#4338CA"
          />
        }
      >
        {loading ? (
          <ActivityIndicator color="#4338CA" size="large" style={{ marginVertical: 40 }} />
        ) : (
          <>
            {outsideEmployees.length > 0 && (
              <View style={styles.alertBanner}>
                <AlertTriangle size={18} color="#DC2626" />
                <Text style={styles.alertText}>
                  Out of Geofence Alert: {outsideEmployees.map((e) => e.user_name).join(', ')}
                </Text>
              </View>
            )}

            {activeModule === 'overview' && (
              <>
                <View style={styles.heroCard}>
                  <Text style={styles.heroTitle}>
                    {summary?.present_today ?? 0} of {summary?.total_employees ?? users.length} on site or working
                  </Text>
                  <Text style={styles.heroSub}>
                    {summary?.pending_review_checkins ?? 0} check-ins waiting for review
                  </Text>
                </View>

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
                  <Text style={styles.cardTitle}>Live Geofence Notifications</Text>
                  {notifications.filter((n) => n.category === 'GEOFENCE').slice(0, 6).map((n) => (
                    <View key={n.id} style={styles.rowItem}>
                      <Text style={styles.rowTitle}>{n.title}</Text>
                      <Text style={styles.subText}>{n.message}</Text>
                      <Text style={styles.timeText}>{formatLocalTime(n.created_at)}</Text>
                    </View>
                  ))}
                  {notifications.filter((n) => n.category === 'GEOFENCE').length === 0 && (
                    <Text style={styles.subText}>No geofence exit alerts recorded today.</Text>
                  )}
                </View>
              </>
            )}

            {activeModule === 'livemap' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Active Tracked Employees ({livePositions.length})</Text>
                {livePositions.length === 0 ? (
                  <Text style={styles.subText}>No live location pings yet.</Text>
                ) : (
                  livePositions.map((p) => {
                    const inside = Boolean(p.inside_location_id);
                    return (
                      <View key={p.user_id} style={styles.rowItem}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.rowTitle}>{p.user_name}</Text>
                          <Text style={[styles.statusTag, { color: inside ? '#059669' : '#DC2626' }]}>
                            {inside ? 'INSIDE' : 'OUTSIDE'}
                          </Text>
                        </View>
                        <Text style={styles.subText}>
                          {p.inside_location_name || `${p.latitude.toFixed(4)}, ${p.longitude.toFixed(4)}`} • ±{p.accuracy_meters.toFixed(0)}m
                        </Text>
                        <Text style={styles.timeText}>Updated {formatLocalTime(p.last_updated)}</Text>
                      </View>
                    );
                  })
                )}
              </View>
            )}

            {activeModule === 'attendance' && (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.pillRow}>
                    {(['ALL', 'PENDING_REVIEW', 'VERIFIED', 'REJECTED'] as const).map((st) => (
                      <TouchableOpacity
                        key={st}
                        style={[styles.modPill, checkinFilter === st && styles.modPillActive]}
                        onPress={() => setCheckinFilter(st)}
                      >
                        <Text style={[styles.modPillText, checkinFilter === st && { color: '#FFFFFF' }]}>
                          {st.replace('_', ' ')}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Attendance Submissions ({checkins.length})</Text>
                  {checkins.map((c) => (
                    <View key={c.id} style={styles.rowItem}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.rowTitle}>{(c as any).user_name || `User #${c.user_id}`}</Text>
                        <Text style={styles.statusTag}>{c.verification_status}</Text>
                      </View>
                      <Text style={styles.subText}>
                        {(c as any).location_name || `Site #${c.location_id}`} • {c.attendance_mode} • {formatLocalDateTime(c.captured_at)}
                      </Text>
                      {c.verification_status === 'PENDING_REVIEW' && (
                        <View style={styles.actionRow}>
                          <TouchableOpacity
                            style={styles.approveBtn}
                            onPress={async () => {
                              await adminMobileService.reviewCheckin(c.id, 'VERIFIED', 'Approved via Super Admin App');
                              loadAll();
                            }}
                          >
                            <CheckCircle2 size={14} color="#059669" />
                            <Text style={styles.approveText}>Approve</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.rejectBtn}
                            onPress={async () => {
                              await adminMobileService.reviewCheckin(c.id, 'REJECTED', 'Rejected via Super Admin App');
                              loadAll();
                            }}
                          >
                            <XCircle size={14} color="#DC2626" />
                            <Text style={styles.rejectText}>Reject</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  ))}
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Daily Work Hours & Exit Logs ({records.length})</Text>
                  {records.slice(0, 10).map((r) => (
                    <View key={r.id} style={styles.rowItem}>
                      <Text style={styles.rowTitle}>{(r as any).user_name || `Record #${r.id}`} • {r.work_date}</Text>
                      <Text style={styles.subText}>
                        {(r.working_minutes / 60).toFixed(2)} hrs • {r.status}
                      </Text>
                      {(r as any).notes ? (
                        <Text style={{ fontSize: 11, color: '#DC2626', fontWeight: '700', marginTop: 2 }}>
                          {(r as any).notes}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              </>
            )}

            {activeModule === 'fieldvisits' && (
              <>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Assign New Field Visit</Text>
                  <TextInput style={styles.input} value={visitTitle} onChangeText={setVisitTitle} placeholder="Visit Title" placeholderTextColor="#94A3B8" />
                  <TextInput style={styles.input} value={visitClient} onChangeText={setVisitClient} placeholder="Client Name" placeholderTextColor="#94A3B8" />
                  <TextInput style={styles.input} value={visitPlace} onChangeText={setVisitPlace} placeholder="Location (e.g. Sarojini Nagar)" placeholderTextColor="#94A3B8" />
                  <TextInput style={styles.input} value={visitDate} onChangeText={setVisitDate} placeholder="Date (YYYY-MM-DD)" placeholderTextColor="#94A3B8" />
                  <View style={styles.chipWrap}>
                    {users.filter((u) => u.is_active).map((u) => (
                      <TouchableOpacity
                        key={u.id}
                        style={[styles.chip, assignUserId === u.id && styles.chipActive]}
                        onPress={() => setAssignUserId(u.id)}
                      >
                        <Text style={[styles.chipText, assignUserId === u.id && { color: '#FFFFFF' }]}>{u.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={async () => {
                      if (!visitTitle.trim() || !visitClient.trim() || !visitPlace.trim() || !assignUserId) {
                        Alert.alert('Missing Fields', 'Fill all fields and pick an employee.');
                        return;
                      }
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
                      Alert.alert('Created', 'Field visit assigned!');
                      loadAll();
                    }}
                  >
                    <Briefcase size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Create & Notify</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Field Visits ({visits.length})</Text>
                  {visits.map((v) => (
                    <View key={v.id} style={styles.rowItem}>
                      <Text style={styles.rowTitle}>{v.title} — {v.client_name}</Text>
                      <Text style={styles.subText}>{(v as any).assigned_user_name || 'Assigned'} • {v.scheduled_date} • {v.status}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}

            {activeModule === 'analytics' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Workforce Analytics (14 Days)</Text>
                <View style={styles.kpiGrid}>
                  <View style={styles.kpiCard}>
                    <Text style={styles.kpiVal}>{analytics?.monthly_attendance_percentage?.toFixed(0) ?? 0}%</Text>
                    <Text style={styles.kpiLbl}>Attendance Rate</Text>
                  </View>
                  <View style={styles.kpiCard}>
                    <Text style={styles.kpiVal}>{analytics?.average_working_hours?.toFixed(1) ?? 0}h</Text>
                    <Text style={styles.kpiLbl}>Avg Work Hours</Text>
                  </View>
                </View>
                {analytics?.mode_breakdown?.map((m) => (
                  <View key={m.mode} style={styles.rowItem}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.rowTitle}>{m.mode}</Text>
                      <Text style={styles.statusTag}>{m.count} check-ins</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {activeModule === 'locations' && (
              <>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Add New Geofence Site</Text>
                  <TextInput style={styles.input} value={siteSearch} onChangeText={setSiteSearch} placeholder="Search place (e.g. Sarojini Nagar)" placeholderTextColor="#94A3B8" />
                  <TextInput style={styles.input} value={siteName} onChangeText={setSiteName} placeholder="Site Name" placeholderTextColor="#94A3B8" />
                  <TextInput style={styles.input} value={siteRadius} onChangeText={setSiteRadius} keyboardType="numeric" placeholder="Radius (m)" placeholderTextColor="#94A3B8" />
                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={async () => {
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
                      Alert.alert('Created', 'Site added!');
                      loadAll();
                    }}
                  >
                    <Plus size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Create Site</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Assign Employee (Single Day / Date Range)</Text>
                  <View style={styles.chipWrap}>
                    {locations.map((loc) => (
                      <TouchableOpacity key={loc.id} style={[styles.chip, assignSiteId === loc.id && styles.chipActive]} onPress={() => setAssignSiteId(loc.id)}>
                        <Text style={[styles.chipText, assignSiteId === loc.id && { color: '#FFFFFF' }]}>{loc.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <View style={styles.chipWrap}>
                    {users.filter((u) => u.is_active).map((u) => (
                      <TouchableOpacity key={u.id} style={[styles.chip, assignUserId === u.id && styles.chipActive]} onPress={() => setAssignUserId(u.id)}>
                        <Text style={[styles.chipText, assignUserId === u.id && { color: '#FFFFFF' }]}>{u.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput style={styles.input} value={assignDate} onChangeText={setAssignDate} placeholder="From Date (YYYY-MM-DD)" placeholderTextColor="#94A3B8" />
                  <TextInput style={styles.input} value={assignEndDate} onChangeText={setAssignEndDate} placeholder="To Date (optional)" placeholderTextColor="#94A3B8" />
                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={async () => {
                      if (!assignSiteId || !assignUserId) return Alert.alert('Select both', 'Pick a site and employee.');
                      await adminMobileService.assignLocation(assignUserId, assignSiteId, assignDate || undefined, assignEndDate || assignDate || undefined);
                      Alert.alert('Assigned', 'Location assigned!');
                    }}
                  >
                    <Text style={styles.primaryBtnText}>Assign Location</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {activeModule === 'users' && (
              <>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Add New Employee</Text>
                  <TextInput style={styles.input} value={empName} onChangeText={setEmpName} placeholder="Full Name" placeholderTextColor="#94A3B8" />
                  <TextInput style={styles.input} value={empEmail} onChangeText={setEmpEmail} placeholder="Work Email" autoCapitalize="none" placeholderTextColor="#94A3B8" />
                  <TextInput style={styles.input} value={empPassword} onChangeText={setEmpPassword} placeholder="Password (8+ chars)" secureTextEntry placeholderTextColor="#94A3B8" />
                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={async () => {
                      await adminMobileService.createUser({ name: empName.trim(), email: empEmail.trim().toLowerCase(), password: empPassword, role: 'EMPLOYEE' });
                      setEmpName('');
                      setEmpEmail('');
                      setEmpPassword('');
                      Alert.alert('Created', 'Employee added!');
                      loadAll();
                    }}
                  >
                    <Users size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Create Employee</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Employee Directory ({users.length})</Text>
                  {users.map((u) => (
                    <View key={u.id} style={styles.rowItem}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.rowTitle}>{u.name} ({u.role})</Text>
                        <TouchableOpacity
                          onPress={async () => {
                            await adminMobileService.toggleUserActive(u.id, !u.is_active);
                            loadAll();
                          }}
                        >
                          <Text style={[styles.statusTag, { color: u.is_active ? '#059669' : '#DC2626' }]}>
                            {u.is_active ? 'Active' : 'Inactive'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                      <Text style={styles.subText}>{u.email}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}

            {activeModule === 'leaves' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Leave Requests ({leaves.length})</Text>
                {leaves.map((l) => (
                  <View key={l.id} style={styles.rowItem}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.rowTitle}>{(l as any).user_name || `Leave #${l.id}`} ({l.leave_type})</Text>
                      <Text style={styles.statusTag}>{l.status}</Text>
                    </View>
                    <Text style={styles.subText}>{l.start_date} to {l.end_date}: {l.reason}</Text>
                    {l.status === 'PENDING' && (
                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          style={styles.approveBtn}
                          onPress={async () => {
                            await adminMobileService.reviewLeave(l.id, 'APPROVED');
                            loadAll();
                          }}
                        >
                          <Text style={styles.approveText}>Approve</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.rejectBtn}
                          onPress={async () => {
                            await adminMobileService.reviewLeave(l.id, 'REJECTED');
                            loadAll();
                          }}
                        >
                          <Text style={styles.rejectText}>Reject</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}

            {activeModule === 'audit' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Audit Logs ({auditLogs.length})</Text>
                {auditLogs.map((a) => (
                  <View key={a.id} style={styles.rowItem}>
                    <Text style={styles.rowTitle}>{a.action}</Text>
                    <Text style={styles.subText}>{a.details || a.target_type}</Text>
                    <Text style={styles.timeText}>{formatLocalDateTime(a.created_at)}</Text>
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F4F5FC' },
  topHeader: {
    backgroundColor: '#14123A',
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logoBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#1E1B4B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  headerSub: { color: '#CBD5E1', fontSize: 11 },
  logoutPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(239,68,68,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  logoutPillText: { color: '#FCA5A5', fontSize: 11, fontWeight: '700' },
  moduleBar: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingVertical: 10,
  },
  pillRow: { flexDirection: 'row', gap: 8 },
  modPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  modPillActive: { backgroundColor: '#4338CA' },
  modPillText: { fontSize: 12, fontWeight: '700', color: '#4338CA' },
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  heroCard: {
    backgroundColor: '#14123A',
    borderRadius: 18,
    padding: 18,
  },
  heroTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  heroSub: { color: '#CBD5E1', fontSize: 12, marginTop: 4 },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 14,
    padding: 12,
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
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowTitle: { fontSize: 13, fontWeight: '700', color: '#14123A' },
  subText: { fontSize: 12, color: '#64748B', marginTop: 2 },
  timeText: { fontSize: 10, color: '#4338CA', marginTop: 2, fontWeight: '600' },
  statusTag: { fontSize: 11, fontWeight: '800', color: '#4338CA' },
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
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#EEF2FF',
  },
  chipActive: { backgroundColor: '#4338CA' },
  chipText: { fontSize: 11, fontWeight: '700', color: '#4338CA' },
});
