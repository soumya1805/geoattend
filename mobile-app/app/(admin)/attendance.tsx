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
  Alert,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CheckCircle2,
  XCircle,
  MapPin,
  AlertTriangle,
  X,
  Clock,
  ChevronRight,
  Download,
} from 'lucide-react-native';
import { adminMobileService } from '../../src/services/admin';
import { Checkin } from '../../src/types';
import { formatLocalTime, formatLocalDateTime } from '../../src/utils/date';

interface EmployeePopupDetail {
  name: string;
  email?: string;
  siteName: string;
  mode: string;
  workDate: string;
  checkinTime?: string;
  checkoutTime?: string;
  workingMinutes?: number;
  status: string;
  isLate?: boolean;
  lateMinutes?: number;
  notes?: string;
}

export default function AdminAttendanceScreen() {
  const [tab, setTab] = useState<'submissions' | 'records'>('submissions');
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<EmployeePopupDetail | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [chk, rec] = await Promise.all([
        adminMobileService.getCheckins(),
        adminMobileService.getRecords(),
      ]);
      setCheckins(chk.items || []);
      setRecords(rec || []);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not load attendance data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleReview = async (id: number, decision: 'VERIFIED' | 'REJECTED') => {
    try {
      await adminMobileService.reviewCheckin(id, decision);
      await loadData();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to update check-in');
    }
  };

  const openCheckinPopup = (c: Checkin) => {
    const matched =
      records.find(
        (r) =>
          r.user_id === c.user_id &&
          (c.captured_at ? r.work_date === c.captured_at.slice(0, 10) : true)
      ) || records.find((r) => r.user_id === c.user_id);

    setSelectedDetail({
      name: (c as any).user_name || `User #${c.user_id}`,
      email: (c as any).user_email,
      siteName: c.location_name || matched?.location_name || 'Not Assigned',
      mode: c.attendance_mode || 'OFFICE',
      workDate: matched?.work_date || formatLocalDateTime(c.captured_at).split(',')[0],
      checkinTime: matched?.checkin_time || c.captured_at,
      checkoutTime: matched?.checkout_time || c.checkout?.server_received_at,
      workingMinutes: matched?.working_minutes,
      status: c.verification_status.replace('_', ' '),
      isLate: c.is_late,
      lateMinutes: c.late_minutes,
      notes: matched?.notes,
    });
  };

  const openRecordPopup = (r: any) => {
    setSelectedDetail({
      name: r.user_name || `User #${r.user_id}`,
      email: r.user_email || r.department,
      siteName: r.location_name || 'Not Assigned',
      mode: r.attendance_mode || 'OFFICE',
      workDate: r.work_date,
      checkinTime: r.checkin_time,
      checkoutTime: r.checkout_time,
      workingMinutes: r.working_minutes,
      status: r.status || 'PRESENT',
      isLate: r.is_late,
      lateMinutes: r.late_minutes,
      notes: r.notes,
    });
  };

  const handleExportCsv = async () => {
    try {
      let csv = '';
      if (tab === 'records') {
        if (records.length === 0) {
          Alert.alert('No Data', 'No daily attendance records to export.');
          return;
        }
        const headers = 'Date,Employee,Site,Mode,Status,Check-In,Check-Out,Working Mins,Out-of-Geofence';
        const rows = records.map((r) =>
          [
            r.work_date,
            `"${(r.user_name || `User #${r.user_id}`).replace(/"/g, '""')}"`,
            `"${(r.location_name || '-').replace(/"/g, '""')}"`,
            r.attendance_mode || 'OFFICE',
            r.status || 'PRESENT',
            r.checkin_time ? formatLocalTime(r.checkin_time) : '-',
            r.checkout_time ? formatLocalTime(r.checkout_time) : 'Open',
            r.working_minutes ?? 0,
            `"${(r.notes || '').replace(/"/g, '""')}"`,
          ].join(',')
        );
        csv = [headers, ...rows].join('\n');
      } else {
        if (checkins.length === 0) {
          Alert.alert('No Data', 'No check-in submissions to export.');
          return;
        }
        const headers = 'ID,Employee,Site,Mode,Status,Captured At,Distance(m)';
        const rows = checkins.map((c) =>
          [
            c.id,
            `"${((c as any).user_name || `User #${c.user_id}`).replace(/"/g, '""')}"`,
            `"${(c.location_name || '-').replace(/"/g, '""')}"`,
            c.attendance_mode || 'OFFICE',
            c.verification_status,
            formatLocalDateTime(c.captured_at),
            c.distance_meters != null ? Math.round(c.distance_meters) : '-',
          ].join(',')
        );
        csv = [headers, ...rows].join('\n');
      }

      await Share.share({
        title: `GeoAttend_${tab}_${new Date().toISOString().slice(0, 10)}.csv`,
        message: csv,
      });
    } catch (e: any) {
      Alert.alert('Export Error', e?.message || 'Could not export attendance CSV');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Attendance</Text>
          <Text style={styles.headerSub}>Tap any employee name for full site & geofence details</Text>
        </View>
        <TouchableOpacity style={styles.exportBtn} onPress={handleExportCsv}>
          <Download size={14} color="#FFFFFF" />
          <Text style={styles.exportBtnText}>CSV</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.segmentWrap}>
        <TouchableOpacity
          style={[styles.segmentBtn, tab === 'submissions' && styles.segmentActive]}
          onPress={() => setTab('submissions')}
        >
          <Text style={[styles.segmentText, tab === 'submissions' && styles.segmentTextActive]}>
            Submissions ({checkins.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segmentBtn, tab === 'records' && styles.segmentActive]}
          onPress={() => setTab('records')}
        >
          <Text style={[styles.segmentText, tab === 'records' && styles.segmentTextActive]}>
            Daily Hours ({records.length})
          </Text>
        </TouchableOpacity>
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
          {tab === 'submissions' ? (
            checkins.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>No check-in submissions found.</Text>
              </View>
            ) : (
              checkins.map((c) => (
                <View key={c.id} style={styles.card}>
                  <TouchableOpacity style={styles.cardTop} onPress={() => openCheckinPopup(c)}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.nameRow}>
                        <Text style={styles.empNameLink}>{(c as any).user_name || `User #${c.user_id}`}</Text>
                        <ChevronRight size={15} color="#4338CA" />
                      </View>
                      <Text style={styles.empMeta}>
                        {c.location_name || 'Assigned Site'} · {c.attendance_mode} ·{' '}
                        {formatLocalTime(c.captured_at)}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.pill,
                        c.verification_status === 'VERIFIED'
                          ? { backgroundColor: '#ECFDF5' }
                          : c.verification_status === 'REJECTED'
                          ? { backgroundColor: '#FFF1F2' }
                          : { backgroundColor: '#FFFBEB' },
                      ]}
                    >
                      <Text
                        style={[
                          styles.pillText,
                          c.verification_status === 'VERIFIED'
                            ? { color: '#047857' }
                            : c.verification_status === 'REJECTED'
                            ? { color: '#BE123C' }
                            : { color: '#B45309' },
                        ]}
                      >
                        {c.verification_status.replace('_', ' ')}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  {c.verification_status === 'PENDING_REVIEW' && (
                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: '#ECFDF5' }]}
                        onPress={() => handleReview(c.id, 'VERIFIED')}
                      >
                        <CheckCircle2 size={14} color="#047857" />
                        <Text style={[styles.actionText, { color: '#047857' }]}>Approve</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: '#FFF1F2' }]}
                        onPress={() => handleReview(c.id, 'REJECTED')}
                      >
                        <XCircle size={14} color="#BE123C" />
                        <Text style={[styles.actionText, { color: '#BE123C' }]}>Reject</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              ))
            )
          ) : records.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>No daily attendance records found.</Text>
            </View>
          ) : (
            records.map((r) => (
              <TouchableOpacity key={r.id} style={styles.card} onPress={() => openRecordPopup(r)}>
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.nameRow}>
                      <Text style={styles.empNameLink}>{r.user_name || `User #${r.user_id}`}</Text>
                      <ChevronRight size={15} color="#4338CA" />
                    </View>
                    <Text style={styles.empMeta}>
                      {r.location_name || 'Assigned Site'} · {r.work_date}
                    </Text>
                    <Text style={styles.timeMeta}>
                      In: {r.checkin_time ? formatLocalTime(r.checkin_time) : '—'} · Out:{' '}
                      {r.checkout_time ? formatLocalTime(r.checkout_time) : 'Open'}
                    </Text>
                  </View>
                  <View style={styles.hoursBadge}>
                    <Clock size={12} color="#4338CA" />
                    <Text style={styles.hoursText}>
                      {r.working_minutes > 0 ? `${(r.working_minutes / 60).toFixed(1)}h` : '—'}
                    </Text>
                  </View>
                </View>
                {!!r.notes && (
                  <View style={styles.outNoteBox}>
                    <AlertTriangle size={12} color="#BE123C" />
                    <Text style={styles.outNoteText} numberOfLines={2}>
                      {r.notes}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      )}

      {/* Employee Attendance Detail Pop-up Modal */}
      <Modal visible={!!selectedDetail} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalName}>{selectedDetail?.name}</Text>
                {!!selectedDetail?.email && (
                  <Text style={styles.modalEmail}>{selectedDetail.email}</Text>
                )}
              </View>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => setSelectedDetail(null)}
              >
                <X size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <View style={styles.siteBanner}>
                <MapPin size={18} color="#4338CA" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.siteLabel}>WORK SITE</Text>
                  <Text style={styles.siteValue}>{selectedDetail?.siteName}</Text>
                </View>
                <View style={styles.modeTag}>
                  <Text style={styles.modeText}>{selectedDetail?.mode}</Text>
                </View>
              </View>

              <View style={styles.timeGrid}>
                <View style={[styles.timeBox, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
                  <Text style={[styles.timeBoxLabel, { color: '#047857' }]}>CHECK-IN</Text>
                  <Text style={styles.timeBoxVal}>
                    {selectedDetail?.checkinTime ? formatLocalTime(selectedDetail.checkinTime) : '—'}
                  </Text>
                  {selectedDetail?.isLate && (
                    <Text style={styles.lateTag}>Late {selectedDetail.lateMinutes}m</Text>
                  )}
                </View>

                <View style={[styles.timeBox, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                  <Text style={[styles.timeBoxLabel, { color: '#1D4ED8' }]}>CHECK-OUT</Text>
                  <Text style={styles.timeBoxVal}>
                    {selectedDetail?.checkoutTime
                      ? formatLocalTime(selectedDetail.checkoutTime)
                      : 'Not checked out'}
                  </Text>
                  {selectedDetail?.workingMinutes ? (
                    <Text style={styles.hoursSub}>
                      {(selectedDetail.workingMinutes / 60).toFixed(2)} hrs
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={styles.geofenceBox}>
                <View style={styles.geofenceHeader}>
                  <AlertTriangle size={15} color="#BE123C" />
                  <Text style={styles.geofenceTitle}>OUT-OF-GEOFENCE INTERVALS</Text>
                </View>
                {selectedDetail?.notes ? (
                  selectedDetail.notes
                    .split(/[;\n]+/)
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .map((line, i) => (
                      <View key={i} style={styles.intervalPill}>
                        <Text style={styles.intervalText}>{line}</Text>
                      </View>
                    ))
                ) : (
                  <Text style={styles.noExitText}>No out-of-geofence exits recorded.</Text>
                )}
              </View>

              <View style={styles.modalFooter}>
                <Text style={styles.footerDate}>Date: {selectedDetail?.workDate}</Text>
                <Text style={styles.footerStatus}>Status: {selectedDetail?.status}</Text>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F4F5FC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#4338CA',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  exportBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#14123A' },
  headerSub: { fontSize: 12, color: '#64748B', fontWeight: '600', marginTop: 1 },
  segmentWrap: {
    flexDirection: 'row',
    margin: 16,
    marginBottom: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 14,
    padding: 4,
  },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  segmentActive: { backgroundColor: '#FFFFFF' },
  segmentText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  segmentTextActive: { color: '#4338CA' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { padding: 16, paddingTop: 8, paddingBottom: 32, gap: 10 },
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
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  empNameLink: { fontSize: 15, fontWeight: '800', color: '#4338CA' },
  empMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  timeMeta: { fontSize: 12, color: '#14123A', fontWeight: '600', marginTop: 3 },
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  pillText: { fontSize: 10, fontWeight: '800' },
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
  hoursBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  hoursText: { fontSize: 12, fontWeight: '800', color: '#4338CA' },
  outNoteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    backgroundColor: '#FFF1F2',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  outNoteText: { flex: 1, fontSize: 11, fontWeight: '700', color: '#BE123C' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.6)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    overflow: 'hidden',
  },
  modalHeader: {
    backgroundColor: '#4338CA',
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalName: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  modalEmail: { fontSize: 12, color: '#E0E7FF', marginTop: 2 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: { padding: 16, gap: 12 },
  siteBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  siteLabel: { fontSize: 10, fontWeight: '800', color: '#64748B' },
  siteValue: { fontSize: 14, fontWeight: '800', color: '#14123A' },
  modeTag: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  modeText: { fontSize: 10, fontWeight: '800', color: '#4338CA' },
  timeGrid: { flexDirection: 'row', gap: 10 },
  timeBox: {
    flex: 1,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  timeBoxLabel: { fontSize: 10, fontWeight: '800' },
  timeBoxVal: { fontSize: 15, fontWeight: '800', color: '#14123A', marginTop: 3 },
  lateTag: { fontSize: 11, fontWeight: '700', color: '#D97706', marginTop: 2 },
  hoursSub: { fontSize: 11, fontWeight: '700', color: '#475569', marginTop: 2 },
  geofenceBox: {
    backgroundColor: '#FFF1F2',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FECDD3',
    gap: 6,
  },
  geofenceHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  geofenceTitle: { fontSize: 11, fontWeight: '800', color: '#BE123C' },
  intervalPill: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECDD3',
  },
  intervalText: { fontSize: 12, fontWeight: '700', color: '#9F1239' },
  noExitText: { fontSize: 12, color: '#475569', fontWeight: '600' },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  footerDate: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  footerStatus: { fontSize: 12, color: '#14123A', fontWeight: '800' },
});
