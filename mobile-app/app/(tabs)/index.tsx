import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Linking,
  Switch,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import * as ExpoLocation from 'expo-location';
import { useAuth } from '../../src/context/AuthContext';
import { authService } from '../../src/services/auth';
import {
  Location,
  CoordinateCheckResponse,
  TodayStatusResponse,
  AttendanceMode,
} from '../../src/types';

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [assignedLocations, setAssignedLocations] = useState<Location[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<Location | null>(null);
  const [selectedMode, setSelectedMode] = useState<AttendanceMode>('OFFICE');
  const [todayStatus, setTodayStatus] = useState<TodayStatusResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [isCheckingGps, setIsCheckingGps] = useState(false);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [checkResult, setCheckResult] = useState<CoordinateCheckResponse | null>(null);
  const [lastCheckTime, setLastCheckTime] = useState<string | null>(null);
  const [currentCoords, setCurrentCoords] = useState<{
    latitude: number;
    longitude: number;
    accuracy: number;
    isMock: boolean;
  } | null>(null);

  // Authorized shift location tracking toggle (only active when checked in)
  const [shiftTrackingOn, setShiftTrackingOn] = useState(false);
  const trackingTimerRef = useRef<any>(null);

  const allowedModes: AttendanceMode[] = ((user?.allowed_attendance_modes || 'OFFICE,FIELD,REMOTE')
    .split(',')
    .map((m) => m.trim().toUpperCase())
    .filter((m) => m === 'OFFICE' || m === 'FIELD' || m === 'REMOTE') as AttendanceMode[]);

  const loadDashboard = async () => {
    try {
      const [locs, status] = await Promise.all([
        authService.getAssignedLocations(),
        authService.getTodayStatus().catch(() => null),
      ]);
      setAssignedLocations(locs);
      if (locs.length > 0 && !selectedLocation) {
        setSelectedLocation(locs[0]);
      }
      setTodayStatus(status);
    } catch (err: any) {
      Alert.alert('Unable to load data', err.message || 'Check server connection.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadDashboard();
    }, [])
  );

  // Periodic shift location pings only while checked in and explicitly enabled
  useEffect(() => {
    if (trackingTimerRef.current) {
      clearInterval(trackingTimerRef.current);
      trackingTimerRef.current = null;
    }

    if (!shiftTrackingOn || !todayStatus?.is_checked_in || todayStatus?.is_checked_out) {
      return;
    }

    const sendPing = async () => {
      try {
        const perm = await ExpoLocation.getForegroundPermissionsAsync();
        if (perm.status !== 'granted') return;
        const pos = await ExpoLocation.getCurrentPositionAsync({
          accuracy: ExpoLocation.Accuracy.Balanced,
        });
        await authService.sendLocationPing({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy_meters: pos.coords.accuracy || 15.0,
          speed_mps: pos.coords.speed,
          is_mock_location: Boolean((pos as any).mocked),
        });
      } catch {
        // Ignore transient background ping failures
      }
    };

    sendPing();
    trackingTimerRef.current = setInterval(sendPing, 60000);

    return () => {
      if (trackingTimerRef.current) {
        clearInterval(trackingTimerRef.current);
        trackingTimerRef.current = null;
      }
    };
  }, [shiftTrackingOn, todayStatus?.is_checked_in, todayStatus?.is_checked_out]);

  const acquireGps = async () => {
    const perm = await ExpoLocation.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') {
      if (!perm.canAskAgain) {
        Alert.alert(
          'Location Permission Blocked',
          'Please enable Location permission in Android Settings so GeoAttend can verify your check-in.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() },
          ]
        );
      } else {
        Alert.alert(
          'Location Permission Required',
          'GeoAttend requires foreground location permission to verify your attendance coordinates.'
        );
      }
      return null;
    }

    const locationReading = await ExpoLocation.getCurrentPositionAsync({
      accuracy: ExpoLocation.Accuracy.High,
    });
    const isMock = Boolean((locationReading as any).mocked);
    return {
      latitude: locationReading.coords.latitude,
      longitude: locationReading.coords.longitude,
      accuracy: locationReading.coords.accuracy || 10.0,
      isMock,
    };
  };

  const handleVerifyLocation = async () => {
    if (!selectedLocation) {
      Alert.alert('No Location Selected', 'You have no assigned work location for check-in.');
      return;
    }

    setIsCheckingGps(true);
    try {
      const gps = await acquireGps();
      if (!gps) return;

      setCurrentCoords(gps);
      const result = await authService.checkLocationCoordinates(selectedLocation.id, {
        latitude: gps.latitude,
        longitude: gps.longitude,
        accuracy_meters: gps.accuracy,
        is_mock_location: gps.isMock,
      });

      setCheckResult(result);
      setLastCheckTime(new Date().toLocaleTimeString());
    } catch (err: any) {
      Alert.alert('Location Check Failed', err.message || 'Could not acquire GPS reading.');
    } finally {
      setIsCheckingGps(false);
    }
  };

  const handleProceedToCamera = () => {
    if (!selectedLocation || !currentCoords) {
      Alert.alert('Verify Location First', 'Tap "Verify GPS Position" before capturing your check-in selfie.');
      return;
    }
    if (!checkResult?.is_eligible && selectedMode !== 'REMOTE') {
      Alert.alert(
        'Outside Geofence',
        'You must be within the permitted perimeter (or select Remote Mode if authorized) to check in.'
      );
      return;
    }

    router.push({
      pathname: '/checkin/camera',
      params: {
        purpose: 'checkin',
        locationId: selectedLocation.id.toString(),
        locationName: selectedLocation.name,
        latitude: currentCoords.latitude.toString(),
        longitude: currentCoords.longitude.toString(),
        accuracy: currentCoords.accuracy.toString(),
        attendanceMode: selectedMode,
        isMockLocation: String(currentCoords.isMock),
      },
    });
  };

  const handleCheckout = async () => {
    Alert.alert('Confirm Check-Out', 'Record your shift check-out now using current GPS?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Check Out',
        onPress: async () => {
          try {
            setIsCheckingOut(true);
            const gps = await acquireGps();
            if (!gps) return;
            await authService.checkout({
              checkin_id: todayStatus?.active_checkin?.id,
              latitude: gps.latitude,
              longitude: gps.longitude,
              accuracy_meters: gps.accuracy,
              is_mock_location: gps.isMock,
            });
            setShiftTrackingOn(false);
            Alert.alert('Checked Out', 'Your check-out and daily working hours have been recorded.');
            loadDashboard();
          } catch (err: any) {
            Alert.alert('Check-Out Failed', err.message || 'Could not record check-out.');
          } finally {
            setIsCheckingOut(false);
          }
        },
      },
    ]);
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
              loadDashboard();
            }}
            tintColor="#38bdf8"
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Welcome back,</Text>
            <Text style={styles.userName}>{user?.name || 'Employee'}</Text>
            <Text style={styles.shiftText}>
              Shift: {user?.shift_start_time || '09:00'} - {user?.shift_end_time || '18:00'}
            </Text>
          </View>
          <View style={styles.roleBadge}>
            <Text style={styles.roleText}>{user?.department || user?.role || 'STAFF'}</Text>
          </View>
        </View>

        {/* Missing Previous Checkout Warning */}
        {todayStatus?.has_missing_previous_checkout && (
          <View style={styles.warningBanner}>
            <Text style={styles.warningTitle}>⚠️ Missing Check-Out Detected</Text>
            <Text style={styles.warningText}>
              Unclosed attendance on: {todayStatus.missing_checkout_dates.join(', ')}
            </Text>
          </View>
        )}

        {/* Today's Status & Check-Out Card */}
        {todayStatus && (
          <View style={styles.card}>
            <View style={styles.statusHeader}>
              <Text style={styles.cardSectionTitle}>Today&apos;s Attendance</Text>
              <Text style={styles.statusPill}>
                {todayStatus.is_checked_out
                  ? '✅ COMPLETED'
                  : todayStatus.is_checked_in
                  ? '🟢 ACTIVE SHIFT'
                  : '⏳ NOT CHECKED IN'}
              </Text>
            </View>

            {todayStatus.is_checked_in ? (
              <View style={{ gap: 8 }}>
                <Text style={styles.metaText}>
                  Checked in at:{' '}
                  {todayStatus.active_checkin
                    ? new Date(todayStatus.active_checkin.server_received_at).toLocaleTimeString()
                    : '-'}
                  {'  '}• Elapsed: {(todayStatus.elapsed_working_minutes / 60).toFixed(1)} hrs (
                  {todayStatus.elapsed_working_minutes} min)
                </Text>

                {!todayStatus.is_checked_out && (
                  <>
                    <View style={styles.trackingRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.trackingTitle}>Authorized Shift Tracking</Text>
                        <Text style={styles.trackingDesc}>
                          Share periodic GPS pings while on shift (stops automatically at check-out).
                        </Text>
                      </View>
                      <Switch
                        value={shiftTrackingOn}
                        onValueChange={setShiftTrackingOn}
                        trackColor={{ false: '#334155', true: '#0284c7' }}
                        thumbColor={shiftTrackingOn ? '#38bdf8' : '#94a3b8'}
                      />
                    </View>

                    <TouchableOpacity
                      style={styles.checkoutBtn}
                      onPress={handleCheckout}
                      disabled={isCheckingOut}
                    >
                      {isCheckingOut ? (
                        <ActivityIndicator color="#ffffff" />
                      ) : (
                        <Text style={styles.checkoutBtnText}>⏹️ Check Out & End Shift</Text>
                      )}
                    </TouchableOpacity>
                  </>
                )}
              </View>
            ) : (
              <Text style={styles.metaText}>Select your mode and verify GPS below to clock in.</Text>
            )}
          </View>
        )}

        {/* Attendance Mode Selector */}
        <View style={styles.card}>
          <Text style={styles.cardSectionTitle}>Attendance Mode</Text>
          <View style={styles.modeRow}>
            {(['OFFICE', 'FIELD', 'REMOTE'] as AttendanceMode[]).map((mode) => {
              const enabled = allowedModes.includes(mode);
              const active = selectedMode === mode;
              return (
                <TouchableOpacity
                  key={mode}
                  disabled={!enabled}
                  onPress={() => {
                    setSelectedMode(mode);
                    setCheckResult(null);
                  }}
                  style={[
                    styles.modeChip,
                    active && styles.modeChipActive,
                    !enabled && { opacity: 0.35 },
                  ]}
                >
                  <Text style={[styles.modeChipText, active && styles.modeChipTextActive]}>
                    {mode}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Assigned Location & GPS Check Card */}
        <View style={styles.card}>
          <Text style={styles.cardSectionTitle}>Assigned Work Location</Text>

          {isLoading ? (
            <ActivityIndicator color="#38bdf8" style={{ marginVertical: 14 }} />
          ) : assignedLocations.length === 0 ? (
            <View style={styles.unassignedBox}>
              <Text style={styles.unassignedTitle}>No Assigned Location</Text>
              <Text style={styles.unassignedDesc}>
                Contact your administrator to assign you to an office or remote site.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
                {assignedLocations.map((loc) => {
                  const isSel = selectedLocation?.id === loc.id;
                  return (
                    <TouchableOpacity
                      key={loc.id}
                      onPress={() => {
                        setSelectedLocation(loc);
                        setCheckResult(null);
                      }}
                      style={[styles.locPill, isSel && styles.locPillActive]}
                    >
                      <Text style={[styles.locPillText, isSel && styles.locPillTextActive]}>
                        {loc.name} ({loc.allowed_radius_meters}m)
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <TouchableOpacity
                style={styles.gpsBtn}
                onPress={handleVerifyLocation}
                disabled={isCheckingGps}
              >
                {isCheckingGps ? (
                  <ActivityIndicator color="#0f172a" />
                ) : (
                  <Text style={styles.gpsBtnText}>📍 Verify GPS Position</Text>
                )}
              </TouchableOpacity>

              {checkResult && (
                <View
                  style={[
                    styles.resultBox,
                    checkResult.is_eligible ? styles.resultOk : styles.resultBad,
                  ]}
                >
                  <Text style={styles.resultTitle}>
                    {checkResult.is_eligible ? '✅ Within Geofence' : '⚠️ Perimeter Check'}
                  </Text>
                  <Text style={styles.resultDesc}>{checkResult.message}</Text>
                  <Text style={styles.resultMeta}>
                    Distance: {checkResult.distance_meters.toFixed(1)}m • Accuracy: ±
                    {checkResult.accuracy_meters.toFixed(1)}m • Checked: {lastCheckTime}
                  </Text>
                </View>
              )}

              <TouchableOpacity
                style={[
                  styles.cameraBtn,
                  !currentCoords && { opacity: 0.45 },
                ]}
                onPress={handleProceedToCamera}
                disabled={!currentCoords}
              >
                <Text style={styles.cameraBtnText}>📸 Capture Selfie & Check In</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#0f172a' },
  container: { padding: 20, gap: 14 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greeting: { color: '#94a3b8', fontSize: 13 },
  userName: { color: '#ffffff', fontSize: 22, fontWeight: '800' },
  shiftText: { color: '#38bdf8', fontSize: 12, marginTop: 2, fontWeight: '600' },
  roleBadge: {
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderColor: 'rgba(56, 189, 248, 0.35)',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  roleText: { color: '#38bdf8', fontSize: 11, fontWeight: '800' },
  warningBanner: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderWidth: 1,
    borderColor: '#f59e0b',
    borderRadius: 14,
    padding: 12,
  },
  warningTitle: { color: '#fbbf24', fontWeight: '800', fontSize: 13 },
  warningText: { color: '#fde68a', fontSize: 12, marginTop: 2 },
  card: {
    backgroundColor: '#1e293b',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  statusHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardSectionTitle: { color: '#ffffff', fontSize: 15, fontWeight: '800', marginBottom: 8 },
  statusPill: { color: '#4ade80', fontSize: 11, fontWeight: '800' },
  metaText: { color: '#cbd5e1', fontSize: 12 },
  trackingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 10,
    gap: 10,
    marginTop: 4,
  },
  trackingTitle: { color: '#f8fafc', fontSize: 12, fontWeight: '700' },
  trackingDesc: { color: '#94a3b8', fontSize: 11, marginTop: 2 },
  checkoutBtn: {
    backgroundColor: '#ef4444',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  checkoutBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 14 },
  modeRow: { flexDirection: 'row', gap: 8 },
  modeChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  modeChipActive: { backgroundColor: 'rgba(56, 189, 248, 0.15)', borderColor: '#38bdf8' },
  modeChipText: { color: '#94a3b8', fontSize: 12, fontWeight: '700' },
  modeChipTextActive: { color: '#38bdf8' },
  unassignedBox: { padding: 12, backgroundColor: '#0f172a', borderRadius: 12 },
  unassignedTitle: { color: '#fbbf24', fontWeight: '700', fontSize: 14 },
  unassignedDesc: { color: '#94a3b8', fontSize: 12, marginTop: 4 },
  locPill: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  locPillActive: { borderColor: '#38bdf8', backgroundColor: 'rgba(56, 189, 248, 0.15)' },
  locPillText: { color: '#cbd5e1', fontSize: 12, fontWeight: '600' },
  locPillTextActive: { color: '#38bdf8' },
  gpsBtn: {
    backgroundColor: '#38bdf8',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  gpsBtnText: { color: '#0f172a', fontWeight: '800', fontSize: 14 },
  resultBox: { borderRadius: 12, padding: 12, borderWidth: 1 },
  resultOk: { backgroundColor: 'rgba(34, 197, 94, 0.12)', borderColor: '#22c55e' },
  resultBad: { backgroundColor: 'rgba(245, 158, 11, 0.12)', borderColor: '#f59e0b' },
  resultTitle: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
  resultDesc: { color: '#e2e8f0', fontSize: 12, marginTop: 4 },
  resultMeta: { color: '#94a3b8', fontSize: 11, marginTop: 4 },
  cameraBtn: {
    backgroundColor: '#22c55e',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  cameraBtnText: { color: '#052e16', fontWeight: '800', fontSize: 15 },
});
