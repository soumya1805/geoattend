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
import { AvatarSvg, ModeIllustrationSvg } from '../../src/components/Illustrations';
import { formatLocalTime } from '../../src/utils/date';
import { MapPin, Building2, Briefcase, Laptop, Bell, CheckCircle2, AlertCircle, Clock, LogOut, Sparkles } from 'lucide-react-native';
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

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  })();

  const isInside = checkResult ? checkResult.is_eligible : null;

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
            tintColor="#4338CA"
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <AvatarSvg size={44} />
            <View>
              <Text style={styles.greetingSub}>{greeting}</Text>
              <Text style={styles.userName}>{user?.name || 'Employee'}</Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.bellBtn}
            onPress={() => router.push('/(tabs)/history')}
          >
            <Bell size={20} color="#14123A" />
          </TouchableOpacity>
        </View>

        <View style={styles.modeCardWrap}>
          {(['OFFICE', 'FIELD', 'REMOTE'] as AttendanceMode[]).map((mode) => {
            const active = selectedMode === mode;
            const label = mode === 'OFFICE' ? 'Office' : mode === 'FIELD' ? 'Field' : 'Remote';
            return (
              <TouchableOpacity
                key={mode}
                style={[styles.modeItem, active && styles.modeItemActive]}
                onPress={() => setSelectedMode(mode)}
                activeOpacity={0.85}
              >
                <ModeIllustrationSvg mode={mode} />
                <Text style={[styles.modeLabel, active && styles.modeLabelActive]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.mapCard}>
          <View style={styles.mapCanvas}>
            <View style={styles.geofenceCircle}>
              <View style={styles.mapPinWrap}>
                <AvatarSvg size={32} />
              </View>
            </View>
          </View>

          <View style={styles.mapFooter}>
            <View style={{ flex: 1 }}>
              <Text style={styles.siteTitle}>
                {selectedLocation?.name || 'No location assigned'}
              </Text>
              <Text style={styles.siteMeta}>
                {checkResult
                  ? `${checkResult.distance_meters.toFixed(0)} m from centre · accuracy ${checkResult.accuracy_meters.toFixed(0)} m`
                  : selectedLocation
                  ? `Radius ${selectedLocation.allowed_radius_meters} m · Tap Check in to verify GPS`
                  : 'Ask admin to assign a site'}
              </Text>
            </View>
            <View
              style={[
                styles.statusPill,
                isInside === true
                  ? styles.pillInside
                  : isInside === false
                  ? styles.pillOutside
                  : styles.pillNeutral,
              ]}
            >
              {isInside === false ? (
                <AlertCircle size={14} color="#DC2626" />
              ) : (
                <CheckCircle2 size={14} color="#059669" />
              )}
              <Text
                style={[
                  styles.statusPillText,
                  { color: isInside === false ? '#DC2626' : '#059669' },
                ]}
              >
                {isInside === true ? 'Inside' : isInside === false ? 'Outside' : 'Ready'}
              </Text>
            </View>
          </View>
        </View>

        {todayStatus?.is_checked_in && !todayStatus?.is_checked_out ? (
          <View style={styles.activeShiftBox}>
            <View style={styles.trackingRow}>
              <Text style={styles.trackingText}>Live shift tracking</Text>
              <Switch
                value={shiftTrackingOn}
                onValueChange={setShiftTrackingOn}
                trackColor={{ false: '#CBD5E1', true: '#34D399' }}
                thumbColor="#FFFFFF"
              />
            </View>
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: '#EF4444' }]}
              onPress={handleCheckout}
              disabled={isCheckingOut}
            >
              {isCheckingOut ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <View style={styles.primaryBtnInner}>
                  <LogOut size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Check out</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={async () => {
              if (!currentCoords) {
                await handleVerifyLocation();
              } else {
                handleProceedToCamera();
              }
            }}
            disabled={isCheckingGps || !selectedLocation}
            activeOpacity={0.85}
          >
            {isCheckingGps ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <View style={styles.primaryBtnInner}>
                <MapPin size={20} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>
                  {currentCoords ? 'Capture Selfie & Check in' : 'Check in'}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        )}

        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <Clock size={18} color="#4338CA" />
            <Text style={styles.summaryValue}>
              {todayStatus?.active_checkin?.server_received_at
                ? formatLocalTime(todayStatus.active_checkin.server_received_at)
                : '--:--'}
            </Text>
            <Text style={styles.summaryLabel}>Check in</Text>
          </View>

          <View style={styles.summaryCard}>
            <LogOut size={18} color="#D97706" />
            <Text style={styles.summaryValue}>
              {todayStatus?.is_checked_out ? 'Done' : '--:--'}
            </Text>
            <Text style={styles.summaryLabel}>Check out</Text>
          </View>

          <View style={styles.summaryCard}>
            <CheckCircle2 size={18} color="#059669" />
            <Text style={styles.summaryValue}>
              {todayStatus?.elapsed_working_minutes
                ? `${Math.floor(todayStatus.elapsed_working_minutes / 60)}h ${todayStatus.elapsed_working_minutes % 60}m`
                : '0h 00m'}
            </Text>
            <Text style={styles.summaryLabel}>Hours</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F4F5FC' },
  container: { padding: 20, paddingBottom: 32 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  greetingSub: { fontSize: 12, color: '#64748B', fontWeight: '500' },
  userName: { fontSize: 18, fontWeight: '800', color: '#14123A' },
  bellBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#14123A',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  modeCardWrap: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 8,
    gap: 8,
    marginBottom: 16,
    shadowColor: '#14123A',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  modeItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  modeItemActive: { backgroundColor: '#EEF2FF', borderColor: '#4338CA' },
  modeLabel: { fontSize: 12, fontWeight: '600', color: '#475569', marginTop: 6 },
  modeLabelActive: { color: '#14123A', fontWeight: '800' },
  mapCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    overflow: 'hidden',
    marginBottom: 16,
    shadowColor: '#14123A',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  mapCanvas: {
    height: 150,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  geofenceCircle: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#4338CA',
    backgroundColor: 'rgba(67, 56, 202, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapPinWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#4338CA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapFooter: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  siteTitle: { fontSize: 15, fontWeight: '800', color: '#14123A' },
  siteMeta: { fontSize: 11, color: '#64748B', marginTop: 2 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  pillInside: { backgroundColor: '#D1FAE5' },
  pillOutside: { backgroundColor: '#FEE2E2' },
  pillNeutral: { backgroundColor: '#E0E7FF' },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  activeShiftBox: { gap: 10, marginBottom: 16 },
  trackingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  trackingText: { fontSize: 13, fontWeight: '700', color: '#14123A' },
  primaryBtn: {
    backgroundColor: '#4338CA',
    borderRadius: 18,
    minHeight: 54,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#4338CA',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  primaryBtnInner: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  summaryRow: { flexDirection: 'row', gap: 10 },
  summaryCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    shadowColor: '#14123A',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  summaryValue: { fontSize: 15, fontWeight: '800', color: '#14123A', marginTop: 8 },
  summaryLabel: { fontSize: 11, color: '#64748B', marginTop: 2 },
});
