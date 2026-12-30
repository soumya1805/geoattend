import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Image,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { MapPin, RefreshCw, Plus, Minus, Navigation, Radio } from 'lucide-react-native';
import { adminMobileService, LiveEmployeePos } from '../../src/services/admin';
import { Location, Checkin } from '../../src/types';
import { formatLocalTime } from '../../src/utils/date';

const MAP_HEIGHT = 310;
const TILE_SIZE = 256;

interface MapMarker {
  id: string;
  userId: number;
  name: string;
  latitude: number;
  longitude: number;
  locationName?: string;
  isInside?: boolean;
  distanceMeters?: number;
  lastUpdated?: string;
  source: 'live' | 'checkin';
}

function latLngToWorld(lat: number, lng: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * n * TILE_SIZE;
  const clampedLat = Math.max(-85, Math.min(85, lat));
  const latRad = (clampedLat * Math.PI) / 180;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n * TILE_SIZE;
  return { x, y };
}

export default function AdminLiveMapScreen() {
  const [livePositions, setLivePositions] = useState<LiveEmployeePos[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [zoom, setZoom] = useState(15);
  const [center, setCenter] = useState<{ lat: number; lng: number }>({ lat: 26.49, lng: 77.99 });
  const [selectedMarker, setSelectedMarker] = useState<MapMarker | null>(null);

  const mapWidth = Dimensions.get('window').width - 32;

  const loadData = useCallback(async () => {
    try {
      const [pos, locs, chk] = await Promise.all([
        adminMobileService.getLivePositions(),
        adminMobileService.getLocations(),
        adminMobileService.getCheckins(),
      ]);
      setLivePositions(pos || []);
      setLocations(locs || []);
      setCheckins(chk.items || []);

      if (pos && pos.length > 0) {
        setCenter((prev) =>
          prev.lat === 26.49 && prev.lng === 77.99
            ? { lat: pos[0].latitude, lng: pos[0].longitude }
            : prev
        );
      } else if (locs && locs.length > 0) {
        setCenter((prev) =>
          prev.lat === 26.49 && prev.lng === 77.99
            ? { lat: locs[0].latitude, lng: locs[0].longitude }
            : prev
        );
      }
    } catch {
      // keep previous state on transient network error
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 15000);
    return () => clearInterval(timer);
  }, [loadData]);

  const markers: MapMarker[] = useMemo(() => {
    const map = new Map<number, MapMarker>();
    livePositions.forEach((p) => {
      map.set(p.user_id, {
        id: `live-${p.user_id}`,
        userId: p.user_id,
        name: p.user_name,
        latitude: p.latitude,
        longitude: p.longitude,
        locationName: (p as any).location_name,
        isInside: (p as any).is_inside_geofence ?? (p as any).is_inside ?? true,
        distanceMeters: (p as any).distance_from_geofence,
        lastUpdated: p.last_updated,
        source: 'live',
      });
    });

    // Also include today's checked-in employees who don't have a recent live ping
    const todayPrefix = new Date().toISOString().slice(0, 10);
    checkins.forEach((c) => {
      if (!map.has(c.user_id) && c.latitude && c.longitude && c.captured_at?.startsWith(todayPrefix)) {
        map.set(c.user_id, {
          id: `chk-${c.id}`,
          userId: c.user_id,
          name: (c as any).user_name || `User #${c.user_id}`,
          latitude: c.latitude,
          longitude: c.longitude,
          locationName: c.location_name,
          isInside: c.verification_status !== 'REJECTED',
          distanceMeters: c.distance_meters ?? undefined,
          lastUpdated: c.captured_at,
          source: 'checkin',
        });
      }
    });

    return Array.from(map.values());
  }, [livePositions, checkins]);

  const centerWorld = latLngToWorld(center.lat, center.lng, zoom);
  const topLeftX = centerWorld.x - mapWidth / 2;
  const topLeftY = centerWorld.y - MAP_HEIGHT / 2;

  const minTileX = Math.floor(topLeftX / TILE_SIZE);
  const maxTileX = Math.floor((topLeftX + mapWidth) / TILE_SIZE);
  const minTileY = Math.floor(topLeftY / TILE_SIZE);
  const maxTileY = Math.floor((topLeftY + MAP_HEIGHT) / TILE_SIZE);
  const maxTileIndex = Math.pow(2, zoom) - 1;

  const tiles: { x: number; y: number; left: number; top: number }[] = [];
  for (let tx = minTileX; tx <= maxTileX; tx++) {
    for (let ty = minTileY; ty <= maxTileY; ty++) {
      if (ty < 0 || ty > maxTileIndex) continue;
      const wrappedX = ((tx % (maxTileIndex + 1)) + (maxTileIndex + 1)) % (maxTileIndex + 1);
      tiles.push({
        x: wrappedX,
        y: ty,
        left: tx * TILE_SIZE - topLeftX,
        top: ty * TILE_SIZE - topLeftY,
      });
    }
  }

  const metersPerPixel =
    (156543.03392 * Math.cos((center.lat * Math.PI) / 180)) / Math.pow(2, zoom);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Live Workforce Map</Text>
          <Text style={styles.headerSub}>
            {markers.length} active/checked-in · {locations.length} geofence zones
          </Text>
        </View>
        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={() => {
            setRefreshing(true);
            loadData();
          }}
        >
          <RefreshCw size={18} color="#4338CA" />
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
          {/* Real OpenStreetMap Tile Viewport with Geofences & Employee Pins */}
          <View style={[styles.mapCard, { width: mapWidth, height: MAP_HEIGHT }]}>
            {tiles.map((t, idx) => (
              <Image
                key={`${zoom}-${t.x}-${t.y}-${idx}`}
                source={{
                  uri: `https://tile.openstreetmap.org/${zoom}/${t.x}/${t.y}.png`,
                  headers: { 'User-Agent': 'GeoAttendMobile/2.0' },
                }}
                style={{
                  position: 'absolute',
                  left: t.left,
                  top: t.top,
                  width: TILE_SIZE,
                  height: TILE_SIZE,
                }}
              />
            ))}

            <Svg width={mapWidth} height={MAP_HEIGHT} style={StyleSheet.absoluteFill} pointerEvents="none">
              {locations.map((loc) => {
                const pt = latLngToWorld(loc.latitude, loc.longitude, zoom);
                const cx = pt.x - topLeftX;
                const cy = pt.y - topLeftY;
                const radiusPx = Math.max(12, loc.allowed_radius_meters / metersPerPixel);
                return (
                  <SvgCircle
                    key={loc.id}
                    cx={cx}
                    cy={cy}
                    r={radiusPx}
                    fill="rgba(67, 56, 202, 0.16)"
                    stroke="#4338CA"
                    strokeWidth={2}
                  />
                );
              })}
            </Svg>

            {/* Location Center Labels */}
            {locations.map((loc) => {
              const pt = latLngToWorld(loc.latitude, loc.longitude, zoom);
              const left = pt.x - topLeftX;
              const top = pt.y - topLeftY;
              if (left < -40 || left > mapWidth + 40 || top < -40 || top > MAP_HEIGHT + 40) return null;
              return (
                <View
                  key={`loc-${loc.id}`}
                  style={[styles.sitePin, { left: left - 8, top: top - 8 }]}
                />
              );
            })}

            {/* Employee Markers */}
            {markers.map((m) => {
              const pt = latLngToWorld(m.latitude, m.longitude, zoom);
              const left = pt.x - topLeftX;
              const top = pt.y - topLeftY;
              if (left < -20 || left > mapWidth + 20 || top < -20 || top > MAP_HEIGHT + 20) return null;
              const isSelected = selectedMarker?.id === m.id;
              return (
                <TouchableOpacity
                  key={m.id}
                  style={[
                    styles.empPin,
                    {
                      left: left - 16,
                      top: top - 16,
                      backgroundColor: m.isInside ? '#10B981' : '#E11D48',
                      borderColor: isSelected ? '#14123A' : '#FFFFFF',
                      transform: [{ scale: isSelected ? 1.15 : 1 }],
                    },
                  ]}
                  onPress={() => setSelectedMarker(m)}
                >
                  <Text style={styles.empPinText}>{m.name.slice(0, 2).toUpperCase()}</Text>
                </TouchableOpacity>
              );
            })}

            {/* Zoom Controls */}
            <View style={styles.zoomControls}>
              <TouchableOpacity
                style={styles.zoomBtn}
                onPress={() => setZoom((z) => Math.min(18, z + 1))}
              >
                <Plus size={16} color="#14123A" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.zoomBtn}
                onPress={() => setZoom((z) => Math.max(11, z - 1))}
              >
                <Minus size={16} color="#14123A" />
              </TouchableOpacity>
            </View>
          </View>

          {selectedMarker && (
            <View style={styles.selectedCard}>
              <View style={styles.selectedRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.selectedName}>{selectedMarker.name}</Text>
                  <Text style={styles.selectedSub}>
                    {selectedMarker.locationName || 'Assigned Site'} ·{' '}
                    {selectedMarker.lastUpdated ? formatLocalTime(selectedMarker.lastUpdated) : 'Live'}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    { backgroundColor: selectedMarker.isInside ? '#ECFDF5' : '#FFF1F2' },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '800',
                      color: selectedMarker.isInside ? '#047857' : '#BE123C',
                    }}
                  >
                    {selectedMarker.isInside ? 'INSIDE ZONE' : 'OUT OF ZONE'}
                  </Text>
                </View>
              </View>
            </View>
          )}

          {/* Zone Quick Focus Pills */}
          {locations.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.zoneBar}>
              {locations.map((loc) => (
                <TouchableOpacity
                  key={loc.id}
                  style={styles.zonePill}
                  onPress={() => setCenter({ lat: loc.latitude, lng: loc.longitude })}
                >
                  <Navigation size={12} color="#4338CA" />
                  <Text style={styles.zonePillText}>{loc.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          <Text style={styles.sectionTitle}>Checked-In & Tracked Employees ({markers.length})</Text>
          {markers.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>No employees checked in or actively tracked right now.</Text>
            </View>
          ) : (
            markers.map((m) => (
              <TouchableOpacity
                key={m.id}
                style={styles.empCard}
                onPress={() => {
                  setCenter({ lat: m.latitude, lng: m.longitude });
                  setSelectedMarker(m);
                }}
              >
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: m.isInside ? '#10B981' : '#E11D48' },
                  ]}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.empName}>{m.name}</Text>
                  <Text style={styles.empMeta}>
                    {m.locationName || 'Site'} ·{' '}
                    {m.source === 'live' ? 'Live GPS' : 'Checked In'} ·{' '}
                    {m.lastUpdated ? formatLocalTime(m.lastUpdated) : '—'}
                  </Text>
                </View>
                <View style={styles.focusTag}>
                  <Radio size={12} color="#4338CA" />
                  <Text style={styles.focusText}>Locate</Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F4F5FC' },
  header: {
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
  refreshBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { padding: 16, paddingBottom: 32, gap: 12 },
  mapCard: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  sitePin: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#4338CA',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  empPin: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  empPinText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  zoomControls: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    gap: 6,
  },
  zoomBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  selectedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#4338CA',
  },
  selectedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  selectedName: { fontSize: 15, fontWeight: '800', color: '#14123A' },
  selectedSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  zoneBar: { gap: 8, paddingVertical: 2 },
  zonePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  zonePillText: { fontSize: 12, fontWeight: '700', color: '#14123A' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#14123A', marginTop: 4 },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyText: { color: '#64748B', fontSize: 13, fontWeight: '600', textAlign: 'center' },
  empCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  empName: { fontSize: 14, fontWeight: '800', color: '#14123A' },
  empMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  focusTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  focusText: { fontSize: 11, fontWeight: '700', color: '#4338CA' },
});
