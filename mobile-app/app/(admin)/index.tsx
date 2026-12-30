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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Bell,
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  MapPin,
  X,
  ArrowRight,
} from 'lucide-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { adminMobileService, AdminSummaryReport } from '../../src/services/admin';
import { apiRequest } from '../../src/services/api';
import { Checkin, NotificationItem } from '../../src/types';
import { formatLocalTime } from '../../src/utils/date';

export default function AdminOverviewScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [summary, setSummary] = useState<AdminSummaryReport | null>(null);
  const [recentCheckins, setRecentCheckins] = useState<Checkin[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [showAlertsModal, setShowAlertsModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [sum, chk, notifData] = await Promise.all([
        adminMobileService.getSummary(),
        adminMobileService.getCheckins(),
        apiRequest<NotificationItem[]>('/notifications'),
      ]);
      setSummary(sum);
      setRecentCheckins((chk.items || []).slice(0, 8));
      setNotifications(notifData || []);
    } catch (e: any) {
      Alert.alert('Sync Error', e?.message || 'Could not load overview data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 20000);
    return () => clearInterval(timer);
  }, [loadData]);

  const handleQuickAction = async (id: number, decision: 'VERIFIED' | 'REJECTED') => {
    try {
      await adminMobileService.reviewCheckin(id, decision);
      await loadData();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to update check-in');
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const pendingCount = (summary as any)?.pending_review ?? (summary as any)?.pending_reviews ?? recentCheckins.filter((c) => c.verification_status === 'PENDING_REVIEW').length;
  const verifiedCount = (summary as any)?.verified_today ?? recentCheckins.filter((c) => c.verification_status === 'VERIFIED').length;
  const rejectedCount = (summary as any)?.rejected_today ?? recentCheckins.filter((c) => c.verification_status === 'REJECTED').length;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.topHeader}>
        <View>
          <Text style={styles.headerTitle}>GeoAttend Admin</Text>
          <Text style={styles.headerSub}>Welcome, {user?.name || 'Super Admin'}</Text>
        </View>
        <TouchableOpacity style={styles.bellBtn} onPress={() => setShowAlertsModal(true)}>
          <Bell size={20} color="#14123A" />
          {unreadCount > 0 && (
            <View style={styles.badgeDot}>
              <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
            </View>
          )}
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
          <LinearGradient colors={['#14123A', '#4338CA']} style={styles.heroCard}>
            <Text style={styles.heroLabel}>TODAY'S WORKFORCE SNAPSHOT</Text>
            <Text style={styles.heroTitle}>
              {summary?.present_today ?? 0} / {summary?.total_employees ?? 0} Checked In
            </Text>
            <Text style={styles.heroSub}>
              {pendingCount} pending review · {summary?.late_today ?? 0} late ·{' '}
              {summary?.on_leave_today ?? 0} on leave
            </Text>
            <View style={styles.heroActions}>
              <TouchableOpacity
                style={styles.heroPrimaryBtn}
                onPress={() => router.push('/(admin)/attendance' as any)}
              >
                <Text style={styles.heroPrimaryText}>Review Attendance</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.heroSecondaryBtn}
                onPress={() => router.push('/(admin)/livemap' as any)}
              >
                <MapPin size={14} color="#FFFFFF" />
                <Text style={styles.heroSecondaryText}>Live Map</Text>
              </TouchableOpacity>
            </View>
          </LinearGradient>

          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <View style={[styles.statIcon, { backgroundColor: '#EEF2FF' }]}>
                <Users size={18} color="#4338CA" />
              </View>
              <Text style={styles.statVal}>{summary?.total_employees ?? 0}</Text>
              <Text style={styles.statLbl}>Employees</Text>
            </View>

            <View style={styles.statCard}>
              <View style={[styles.statIcon, { backgroundColor: '#ECFDF5' }]}>
                <CheckCircle2 size={18} color="#10B981" />
              </View>
              <Text style={styles.statVal}>{verifiedCount}</Text>
              <Text style={styles.statLbl}>Verified</Text>
            </View>

            <View style={styles.statCard}>
              <View style={[styles.statIcon, { backgroundColor: '#FFFBEB' }]}>
                <Clock size={18} color="#F59E0B" />
              </View>
              <Text style={styles.statVal}>{pendingCount}</Text>
              <Text style={styles.statLbl}>Pending</Text>
            </View>

            <View style={styles.statCard}>
              <View style={[styles.statIcon, { backgroundColor: '#FFF1F2' }]}>
                <XCircle size={18} color="#F43F5E" />
              </View>
              <Text style={styles.statVal}>{rejectedCount}</Text>
              <Text style={styles.statLbl}>Rejected</Text>
            </View>
          </View>

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Check-Ins</Text>
            <TouchableOpacity
              style={styles.seeAllBtn}
              onPress={() => router.push('/(admin)/attendance' as any)}
            >
              <Text style={styles.seeAllText}>See All</Text>
              <ArrowRight size={14} color="#4338CA" />
            </TouchableOpacity>
          </View>

          {recentCheckins.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>No check-ins recorded today.</Text>
            </View>
          ) : (
            recentCheckins.map((c) => (
              <View key={c.id} style={styles.listCard}>
                <View style={styles.listRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.empName}>{(c as any).user_name || `User #${c.user_id}`}</Text>
                    <Text style={styles.empMeta}>
                      {c.location_name || 'Assigned Site'} · {c.attendance_mode} ·{' '}
                      {formatLocalTime(c.captured_at)}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statusPill,
                      c.verification_status === 'VERIFIED'
                        ? styles.pillGreen
                        : c.verification_status === 'REJECTED'
                        ? styles.pillRed
                        : styles.pillAmber,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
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
                </View>

                {c.verification_status === 'PENDING_REVIEW' && (
                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={[styles.actionBtn, styles.approveBtn]}
                      onPress={() => handleQuickAction(c.id, 'VERIFIED')}
                    >
                      <ShieldCheck size={14} color="#047857" />
                      <Text style={styles.approveText}>Approve</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.actionBtn, styles.rejectBtn]}
                      onPress={() => handleQuickAction(c.id, 'REJECTED')}
                    >
                      <XCircle size={14} color="#BE123C" />
                      <Text style={styles.rejectText}>Reject</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))
          )}
        </ScrollView>
      )}

      <Modal visible={showAlertsModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Geofence & Admin Alerts</Text>
              <TouchableOpacity onPress={() => setShowAlertsModal(false)}>
                <X size={20} color="#14123A" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 400 }}>
              {notifications.length === 0 ? (
                <Text style={styles.emptyText}>No alerts yet.</Text>
              ) : (
                notifications.map((n, idx) => (
                  <View key={n.id || idx} style={styles.alertItem}>
                    <Text style={styles.alertTitle}>{n.title}</Text>
                    <Text style={styles.alertMsg}>{n.message}</Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F4F5FC' },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#14123A' },
  headerSub: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: '#E11D48',
    borderRadius: 999,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { padding: 16, paddingBottom: 32, gap: 14 },
  heroCard: { borderRadius: 20, padding: 18 },
  heroLabel: { fontSize: 10, fontWeight: '800', color: '#A5B4FC', letterSpacing: 1 },
  heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', marginTop: 4 },
  heroSub: { fontSize: 12, color: '#E0E7FF', marginTop: 4 },
  heroActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  heroPrimaryBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  heroPrimaryText: { color: '#3730A3', fontSize: 12, fontWeight: '800' },
  heroSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  heroSecondaryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: {
    width: '48.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  statVal: { fontSize: 22, fontWeight: '800', color: '#14123A' },
  statLbl: { fontSize: 12, fontWeight: '600', color: '#64748B', marginTop: 2 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#14123A' },
  seeAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  seeAllText: { fontSize: 13, fontWeight: '700', color: '#4338CA' },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyText: { color: '#64748B', fontSize: 13, fontWeight: '600' },
  listCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  empName: { fontSize: 14, fontWeight: '800', color: '#14123A' },
  empMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  statusPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  pillGreen: { backgroundColor: '#ECFDF5' },
  pillRed: { backgroundColor: '#FFF1F2' },
  pillAmber: { backgroundColor: '#FFFBEB' },
  statusText: { fontSize: 10, fontWeight: '800' },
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
  approveBtn: { backgroundColor: '#ECFDF5' },
  rejectBtn: { backgroundColor: '#FFF1F2' },
  approveText: { color: '#047857', fontSize: 12, fontWeight: '700' },
  rejectText: { color: '#BE123C', fontSize: 12, fontWeight: '700' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'flex-end',
  },
  modalBox: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: '#14123A' },
  alertItem: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  alertTitle: { fontSize: 13, fontWeight: '800', color: '#14123A' },
  alertMsg: { fontSize: 12, color: '#475569', marginTop: 2 },
});
