import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { apiRequest } from '../../src/services/api';
import { authService } from '../../src/services/auth';
import { Checkin, AttendanceRecord, LeaveRequest, LeaveType } from '../../src/types';

export default function HistoryScreen() {
  const [tab, setTab] = useState<'checkins' | 'records' | 'leaves'>('checkins');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [history, setHistory] = useState<Checkin[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);

  // Leave form
  const [showLeaveForm, setShowLeaveForm] = useState(false);
  const [leaveType, setLeaveType] = useState<LeaveType>('CASUAL');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [reason, setReason] = useState('');

  const fetchAll = useCallback(async () => {
    try {
      const [cRes, rRes, lRes] = await Promise.all([
        apiRequest<{ items: Checkin[] }>('/checkins/me?limit=50', { requiresAuth: true }),
        authService.getMyRecords().catch(() => [] as AttendanceRecord[]),
        authService.getMyLeaves().catch(() => [] as LeaveRequest[]),
      ]);
      setHistory(cRes.items || []);
      setRecords(rRes);
      setLeaves(lRes);
    } catch {
      // ignore
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchAll();
    }, [fetchAll])
  );

  const handleApplyLeave = async () => {
    if (!reason.trim()) {
      Alert.alert('Reason Required', 'Please provide a brief reason for your leave request.');
      return;
    }
    try {
      await authService.submitLeave({
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        reason: reason.trim(),
      });
      setReason('');
      setShowLeaveForm(false);
      Alert.alert('Submitted', 'Your leave request has been sent to the administrator.');
      fetchAll();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not submit leave request.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              setIsRefreshing(true);
              fetchAll();
            }}
            tintColor="#38bdf8"
          />
        }
      >
        <Text style={styles.title}>Attendance & Leaves</Text>

        {/* Sub-tabs */}
        <View style={styles.tabRow}>
          {(['checkins', 'records', 'leaves'] as const).map((t) => (
            <TouchableOpacity
              key={t}
              onPress={() => setTab(t)}
              style={[styles.tabBtn, tab === t && styles.tabBtnActive]}
            >
              <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
                {t === 'checkins' ? 'Check-Ins' : t === 'records' ? 'Work Hours' : 'Leaves'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {isLoading ? (
          <ActivityIndicator size="large" color="#38bdf8" style={{ marginTop: 30 }} />
        ) : tab === 'checkins' ? (
          history.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>No check-in records yet.</Text>
            </View>
          ) : (
            history.map((item) => (
              <View key={item.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{item.location_name || 'Assigned Site'}</Text>
                  <Text
                    style={[
                      styles.badge,
                      {
                        color:
                          item.verification_status === 'VERIFIED'
                            ? '#4ade80'
                            : item.verification_status === 'REJECTED'
                            ? '#f87171'
                            : '#fde047',
                      },
                    ]}
                  >
                    {item.verification_status}
                  </Text>
                </View>
                <Text style={styles.meta}>
                  {new Date(item.captured_at).toLocaleString()} • {item.attendance_mode || 'OFFICE'}
                  {item.is_late ? ` • Late ${item.late_minutes}m` : ''}
                </Text>
                <Text style={styles.meta}>
                  GPS: ±{item.accuracy_meters.toFixed(1)}m • {item.latitude.toFixed(4)},{' '}
                  {item.longitude.toFixed(4)}
                </Text>
                {item.review_notes && <Text style={styles.notes}>{item.review_notes}</Text>}
              </View>
            ))
          )
        ) : tab === 'records' ? (
          records.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>No daily work-hour records yet.</Text>
            </View>
          ) : (
            records.map((r) => (
              <View key={r.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{r.work_date}</Text>
                  <Text style={styles.badge}>{r.status}</Text>
                </View>
                <Text style={styles.meta}>
                  Mode: {r.attendance_mode} • Hours: {(r.working_minutes / 60).toFixed(2)} hrs (
                  {r.working_minutes}m)
                </Text>
                {r.missing_checkout && (
                  <Text style={{ color: '#fbbf24', fontSize: 12, marginTop: 4 }}>
                    ⚠️ Missing check-out
                  </Text>
                )}
              </View>
            ))
          )
        ) : (
          <View style={{ gap: 12 }}>
            <TouchableOpacity
              style={styles.applyBtn}
              onPress={() => setShowLeaveForm(!showLeaveForm)}
            >
              <Text style={styles.applyBtnText}>
                {showLeaveForm ? 'Close Form' : '+ Request Leave'}
              </Text>
            </TouchableOpacity>

            {showLeaveForm && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>New Leave Request</Text>
                <View style={styles.tabRow}>
                  {(['CASUAL', 'SICK', 'ANNUAL', 'WORK_FROM_HOME'] as LeaveType[]).map((lt) => (
                    <TouchableOpacity
                      key={lt}
                      onPress={() => setLeaveType(lt)}
                      style={[styles.tabBtn, leaveType === lt && styles.tabBtnActive]}
                    >
                      <Text style={[styles.tabText, leaveType === lt && styles.tabTextActive]}>
                        {lt.replace(/_/g, ' ')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  style={styles.input}
                  value={startDate}
                  onChangeText={setStartDate}
                  placeholder="Start Date (YYYY-MM-DD)"
                  placeholderTextColor="#64748b"
                />
                <TextInput
                  style={styles.input}
                  value={endDate}
                  onChangeText={setEndDate}
                  placeholder="End Date (YYYY-MM-DD)"
                  placeholderTextColor="#64748b"
                />
                <TextInput
                  style={styles.input}
                  value={reason}
                  onChangeText={setReason}
                  placeholder="Reason for leave..."
                  placeholderTextColor="#64748b"
                />
                <TouchableOpacity style={styles.applyBtn} onPress={handleApplyLeave}>
                  <Text style={styles.applyBtnText}>Submit Request</Text>
                </TouchableOpacity>
              </View>
            )}

            {leaves.map((l) => (
              <View key={l.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{l.leave_type.replace(/_/g, ' ')}</Text>
                  <Text style={styles.badge}>{l.status}</Text>
                </View>
                <Text style={styles.meta}>
                  {l.start_date} &rarr; {l.end_date}
                </Text>
                <Text style={styles.notes}>{l.reason}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F4F5FC' },
  container: { padding: 20, gap: 12 },
  title: { fontSize: 24, fontWeight: '800', color: '#14123A' },
  tabRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabBtnActive: { backgroundColor: '#EEF2FF', borderColor: '#4338CA' },
  tabText: { color: '#64748B', fontSize: 11, fontWeight: '700' },
  tabTextActive: { color: '#4338CA' },
  emptyCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 20, alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0' },
  emptyText: { color: '#64748B', fontSize: 13 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
    shadowColor: '#14123A',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { color: '#14123A', fontSize: 15, fontWeight: '800' },
  badge: { color: '#4338CA', fontSize: 11, fontWeight: '800' },
  meta: { color: '#475569', fontSize: 12 },
  notes: { color: '#64748B', fontSize: 12, marginTop: 2 },
  applyBtn: {
    backgroundColor: '#4338CA',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  applyBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  input: {
    backgroundColor: '#F4F5FC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    color: '#14123A',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
});
