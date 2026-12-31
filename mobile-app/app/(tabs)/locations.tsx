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
  Modal,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import * as ExpoLocation from 'expo-location';
import { Camera, MapPin, Clock, Plus, X, CheckCircle2 } from 'lucide-react-native';
import { authService } from '../../src/services/auth';
import { Location, FieldVisit } from '../../src/types';

export default function LocationsScreen() {
  const router = useRouter();
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectableSites, setSelectableSites] = useState<Location[]>([]);
  const [visits, setVisits] = useState<FieldVisit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Employee Self-Log Field Site Modal
  const [showFieldModal, setShowFieldModal] = useState(false);
  const [selectedSiteId, setSelectedSiteId] = useState<number | null>(null);
  const [customSiteName, setCustomSiteName] = useState('');
  const [durationText, setDurationText] = useState('10:00 AM - 12:00 PM (2 hrs)');
  const [fieldNotes, setFieldNotes] = useState('');
  const [isCapturingGps, setIsCapturingGps] = useState(false);

  const fetchAll = async () => {
    try {
      const [locs, sites, v] = await Promise.all([
        authService.getAssignedLocations(),
        authService.getSelectableFieldSites().catch(() => [] as Location[]),
        authService.getMyFieldVisits().catch(() => [] as FieldVisit[]),
      ]);
      setLocations(locs);
      setSelectableSites(sites);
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

  const handleSelfLogFieldVisit = async () => {
    const picked = selectableSites.find((s) => s.id === selectedSiteId);
    const siteName = (customSiteName.trim() || picked?.name || '').trim();
    if (!siteName) {
      Alert.alert('Select Site', 'Please select a field site or type the site name (e.g. Lajpat Nagar Site).');
      return;
    }
    if (!durationText.trim()) {
      Alert.alert('Enter Duration', 'Please enter how long you worked at this site.');
      return;
    }

    try {
      setIsCapturingGps(true);
      const perm = await ExpoLocation.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Permission Required', 'Location permission is needed to log your field site visit.');
        return;
      }
      const pos = await ExpoLocation.getCurrentPositionAsync({ accuracy: ExpoLocation.Accuracy.High });
      setShowFieldModal(false);
      router.push({
        pathname: '/checkin/camera',
        params: {
          purpose: 'field_visit_self',
          locationId: picked ? String(picked.id) : '',
          locationName: siteName,
          durationText: durationText.trim(),
          notes: fieldNotes.trim(),
          latitude: String(pos.coords.latitude),
          longitude: String(pos.coords.longitude),
          accuracy: String(pos.coords.accuracy || 15),
          isMockLocation: String(Boolean((pos as any).mocked)),
        },
      });
    } catch (err: any) {
      Alert.alert('GPS Error', err.message || 'Could not acquire GPS coordinates.');
    } finally {
      setIsCapturingGps(false);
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
            tintColor="#4338CA"
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Sites & Field Visits</Text>
            <Text style={styles.subtitle}>
              Log multiple field sites per day with duration & live photo
            </Text>
          </View>
          <TouchableOpacity
            style={styles.logFieldBtn}
            onPress={() => {
              setSelectedSiteId(selectableSites[0]?.id ?? null);
              setCustomSiteName('');
              setFieldNotes('');
              setShowFieldModal(true);
            }}
          >
            <Plus size={15} color="#FFFFFF" />
            <Text style={styles.logFieldBtnText}>Log Site</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.quickFieldBanner}
          onPress={() => {
            setSelectedSiteId(selectableSites[0]?.id ?? null);
            setCustomSiteName('');
            setFieldNotes('');
            setShowFieldModal(true);
          }}
        >
          <View style={styles.bannerIcon}>
            <Camera size={20} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTitle}>Working in the Field Today?</Text>
            <Text style={styles.bannerSub}>
              Select your current site, enter duration & capture live photo (log multiple sites in a day)
            </Text>
          </View>
        </TouchableOpacity>

        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator color="#4338CA" size="large" />
          </View>
        ) : (
          <>
            <Text style={styles.sectionHeader}>Assigned Work Sites ({locations.length})</Text>
            {locations.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No Locations Assigned</Text>
                <Text style={styles.emptyDesc}>
                  Ask your administrator to assign your account to an office or use "Log Site" above for field work.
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
              Field Visits History ({visits.length})
            </Text>
            {visits.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyDesc}>No field visits logged yet. Tap "Log Site" above when you visit a site.</Text>
              </View>
            ) : (
              visits.map((v) => (
                <View key={v.id} style={styles.locationCard}>
                  <View style={styles.locHeader}>
                    <Text style={styles.locTypeBadge}>{v.status}</Text>
                    <Text style={styles.locMeta}>{v.scheduled_date}</Text>
                  </View>
                  <Text style={styles.locTitle}>{v.title}</Text>
                  <Text style={styles.locClient}>Site: {v.client_name}</Text>
                  {!!v.notes && <Text style={styles.locAddress}>{v.notes}</Text>}
                  <Text style={styles.locMeta}>
                    GPS: {v.latitude.toFixed(4)}, {v.longitude.toFixed(4)}
                  </Text>

                  {v.status === 'PENDING' && (
                    <TouchableOpacity style={styles.visitBtn} onPress={() => handleStartVisit(v)}>
                      <Text style={styles.visitBtnText}>Start Visit (GPS + Selfie)</Text>
                    </TouchableOpacity>
                  )}
                  {v.status === 'IN_PROGRESS' && (
                    <TouchableOpacity
                      style={[styles.visitBtn, { backgroundColor: '#10B981' }]}
                      onPress={() => handleCompleteVisit(v)}
                    >
                      <Text style={styles.visitBtnText}>Mark Visit Completed</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>

      {/* Self-Log Field Site Visit Modal */}
      <Modal visible={showFieldModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Log Field Site Visit</Text>
              <TouchableOpacity onPress={() => setShowFieldModal(false)}>
                <X size={20} color="#14123A" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 12 }}>
              {selectableSites.length > 0 && (
                <View style={{ gap: 6 }}>
                  <Text style={styles.fieldLabel}>1. Select Admin-Added Site (Optional)</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {selectableSites.map((s) => {
                      const active = selectedSiteId === s.id && !customSiteName.trim();
                      return (
                        <TouchableOpacity
                          key={s.id}
                          style={[styles.siteChip, active && styles.siteChipActive]}
                          onPress={() => {
                            setSelectedSiteId(s.id);
                            setCustomSiteName('');
                          }}
                        >
                          <MapPin size={12} color={active ? '#FFFFFF' : '#4338CA'} />
                          <Text style={[styles.siteChipText, active && styles.siteChipTextActive]}>
                            {s.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}

              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLabel}>Or Enter Custom Site Name</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Lajpat Nagar Site"
                  value={customSiteName}
                  onChangeText={setCustomSiteName}
                />
              </View>

              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLabel}>2. Work Duration at This Site</Text>
                <View style={styles.durationPresets}>
                  {['1 hr', '2 hrs', '3 hrs', '4 hrs'].map((d) => (
                    <TouchableOpacity
                      key={d}
                      style={[styles.durChip, durationText.includes(d) && styles.durChipActive]}
                      onPress={() => setDurationText(d)}
                    >
                      <Clock size={11} color={durationText.includes(d) ? '#FFFFFF' : '#4338CA'} />
                      <Text style={[styles.durChipText, durationText.includes(d) && styles.durChipTextActive]}>
                        {d}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 10:00 AM - 12:00 PM (2 hrs)"
                  value={durationText}
                  onChangeText={setDurationText}
                />
              </View>

              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLabel}>Work Notes (Optional)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="What work was completed at this site?"
                  value={fieldNotes}
                  onChangeText={setFieldNotes}
                />
              </View>

              <TouchableOpacity
                style={styles.captureBtn}
                disabled={isCapturingGps}
                onPress={handleSelfLogFieldVisit}
              >
                {isCapturingGps ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <CheckCircle2 size={16} color="#FFFFFF" />
                    <Text style={styles.captureBtnText}>Capture Live Photo & Save Site</Text>
                  </>
                )}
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
  container: { padding: 20, gap: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontSize: 23, fontWeight: '800', color: '#14123A' },
  subtitle: { fontSize: 12, color: '#64748B', marginTop: 2 },
  logFieldBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#4338CA',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 12,
  },
  logFieldBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  quickFieldBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: 18,
    padding: 14,
  },
  bannerIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#4338CA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTitle: { fontSize: 14, fontWeight: '800', color: '#14123A' },
  bannerSub: { fontSize: 11, color: '#475569', marginTop: 2 },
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
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#14123A' },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#14123A' },
  siteChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#EEF2FF',
  },
  siteChipActive: { backgroundColor: '#4338CA' },
  siteChipText: { fontSize: 12, fontWeight: '700', color: '#4338CA' },
  siteChipTextActive: { color: '#FFFFFF' },
  durationPresets: { flexDirection: 'row', gap: 6 },
  durChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#EEF2FF',
  },
  durChipActive: { backgroundColor: '#4338CA' },
  durChipText: { fontSize: 11, fontWeight: '700', color: '#4338CA' },
  durChipTextActive: { color: '#FFFFFF' },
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
  captureBtn: {
    backgroundColor: '#4338CA',
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  captureBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
