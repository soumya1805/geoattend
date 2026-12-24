import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import * as ExpoLocation from 'expo-location';
import { authService } from '../../src/services/auth';
import { Location, FieldVisit } from '../../src/types';

export default function LocationsScreen() {
  const router = useRouter();
  const [locations, setLocations] = useState<Location[]>([]);
  const [visits, setVisits] = useState<FieldVisit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchAll = async () => {
    try {
      const [locs, v] = await Promise.all([
        authService.getAssignedLocations(),
        authService.getMyFieldVisits().catch(() => [] as FieldVisit[]),
      ]);
      setLocations(locs);
      setVisits(v);
    } catch {
      // handled
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchAll();
    }, [])
  );

  const handleStartVisit = async (visit: FieldVisit) => {
    try {
      const perm = await ExpoLocation.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Permission Required', 'Location permission is needed to check in at client sites.');
        return;
      }
      const pos = await ExpoLocation.getCurrentPositionAsync({ accuracy: ExpoLocation.Accuracy.High });
      router.push({
        pathname: '/checkin/camera',
        params: {
          purpose: 'field_visit_start',
          visitId: String(visit.id),
          locationName: `${visit.client_name} (${visit.title})`,
          latitude: String(pos.coords.latitude),
          longitude: String(pos.coords.longitude),
          accuracy: String(pos.coords.accuracy || 15),
          isMockLocation: String(Boolean((pos as any).mocked)),
        },
      });
    } catch (err: any) {
      Alert.alert('GPS Error', err.message || 'Could not acquire GPS coordinates.');
    }
  };

  const handleCompleteVisit = async (visit: FieldVisit) => {
    try {
      const pos = await ExpoLocation.getCurrentPositionAsync({ accuracy: ExpoLocation.Accuracy.Balanced });
      await authService.completeFieldVisit(visit.id, {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        notes: 'Completed via mobile app',
      });
      Alert.alert('Visit Completed', `Field visit at ${visit.client_name} marked completed.`);
      fetchAll();
    } catch (err: any) {
      Alert.alert('Completion Failed', err.message || 'Could not complete field visit.');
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
        <View style={styles.header}>
          <Text style={styles.title}>Sites & Field Visits</Text>
          <Text style={styles.subtitle}>
            Assigned work perimeters and client field visit tasks
          </Text>
        </View>

        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator color="#38bdf8" size="large" />
          </View>
        ) : (
          <>
            <Text style={styles.sectionHeader}>Assigned Work Sites ({locations.length})</Text>
            {locations.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No Locations Assigned</Text>
                <Text style={styles.emptyDesc}>
                  Ask your administrator to assign your account to an office or remote site.
                </Text>
              </View>
            ) : (
              locations.map((loc) => (
                <View key={loc.id} style={styles.locationCard}>
                  <View style={styles.locHeader}>
                    <Text style={styles.locTypeBadge}>{loc.location_type || 'OFFICE'}</Text>
                    <Text style={styles.statusPillText}>{loc.is_active ? 'ACTIVE' : 'INACTIVE'}</Text>
                  </View>
                  <Text style={styles.locTitle}>{loc.name}</Text>
                  {loc.address && <Text style={styles.locAddress}>{loc.address}</Text>}
                  <Text style={styles.locMeta}>
                    Radius: {loc.allowed_radius_meters}m • {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}
                  </Text>
                </View>
              ))
            )}

            <Text style={[styles.sectionHeader, { marginTop: 18 }]}>
              Assigned Field Visits ({visits.length})
            </Text>
            {visits.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyDesc}>No client field visits assigned yet.</Text>
              </View>
            ) : (
              visits.map((v) => (
                <View key={v.id} style={styles.locationCard}>
                  <View style={styles.locHeader}>
                    <Text style={styles.locTypeBadge}>{v.status}</Text>
                    <Text style={styles.locMeta}>{v.scheduled_date}</Text>
                  </View>
                  <Text style={styles.locTitle}>{v.title}</Text>
                  <Text style={styles.locClient}>Client: {v.client_name}</Text>
                  <Text style={styles.locMeta}>
                    Radius: {v.allowed_radius_meters}m • {v.latitude.toFixed(4)}, {v.longitude.toFixed(4)}
                  </Text>

                  {v.status === 'PENDING' && (
                    <TouchableOpacity style={styles.visitBtn} onPress={() => handleStartVisit(v)}>
                      <Text style={styles.visitBtnText}>📸 Start Visit (GPS + Selfie)</Text>
                    </TouchableOpacity>
                  )}
                  {v.status === 'IN_PROGRESS' && (
                    <TouchableOpacity
                      style={[styles.visitBtn, { backgroundColor: '#22c55e' }]}
                      onPress={() => handleCompleteVisit(v)}
                    >
                      <Text style={[styles.visitBtnText, { color: '#052e16' }]}>✅ Mark Visit Completed</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F4F5FC' },
  container: { padding: 20, gap: 12 },
  header: { marginBottom: 8 },
  title: { fontSize: 24, fontWeight: '800', color: '#14123A' },
  subtitle: { fontSize: 13, color: '#64748B', marginTop: 4 },
  sectionHeader: { color: '#4338CA', fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  loadingContainer: { paddingVertical: 40, alignItems: 'center' },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: { color: '#14123A', fontSize: 15, fontWeight: '700', marginBottom: 4 },
  emptyDesc: { color: '#64748B', fontSize: 13 },
  locationCard: {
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
  locHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  locTypeBadge: {
    color: '#4338CA',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    fontSize: 10,
    fontWeight: '800',
  },
  statusPillText: { color: '#059669', fontSize: 11, fontWeight: '800' },
  locTitle: { color: '#14123A', fontSize: 16, fontWeight: '800' },
  locClient: { color: '#4338CA', fontSize: 13, fontWeight: '600' },
  locAddress: { color: '#475569', fontSize: 12 },
  locMeta: { color: '#64748B', fontSize: 12 },
  visitBtn: {
    backgroundColor: '#4338CA',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 6,
  },
  visitBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
});
