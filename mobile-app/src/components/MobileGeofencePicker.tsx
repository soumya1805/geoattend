import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Image,
  Dimensions,
  ActivityIndicator,
  Pressable,
} from 'react-native';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { Search, Plus, Minus, MapPin } from 'lucide-react-native';

const MAP_HEIGHT = 210;
const TILE_SIZE = 256;

function latLngToWorld(lat: number, lng: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * n * TILE_SIZE;
  const clampedLat = Math.max(-85, Math.min(85, lat));
  const latRad = (clampedLat * Math.PI) / 180;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n * TILE_SIZE;
  return { x, y };
}

function worldToLatLng(worldX: number, worldY: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const lng = (worldX / (n * TILE_SIZE)) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * worldY) / (n * TILE_SIZE))));
  const lat = (latRad * 180) / Math.PI;
  return { lat, lng };
}

interface Props {
  latitude: number;
  longitude: number;
  radiusMeters: number;
  onChange: (lat: number, lng: number, radius?: number, address?: string, placeName?: string) => void;
}

export function MobileGeofencePicker({ latitude, longitude, radiusMeters, onChange }: Props) {
  const [zoom, setZoom] = useState(16);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Array<{ display_name: string; lat: string; lon: string }>>([]);

  const safeLat = isNaN(latitude) ? 26.49 : latitude;
  const safeLng = isNaN(longitude) ? 77.99 : longitude;
  const safeRadius = isNaN(radiusMeters) || radiusMeters < 10 ? 100 : radiusMeters;

  const mapWidth = Dimensions.get('window').width - 72;
  const centerWorld = latLngToWorld(safeLat, safeLng, zoom);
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
    (156543.03392 * Math.cos((safeLat * Math.PI) / 180)) / Math.pow(2, zoom);
  const radiusPx = Math.max(10, Math.min(180, safeRadius / metersPerPixel));

  const handleSearch = async () => {
    if (!query.trim()) return;
    try {
      setSearching(true);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=4&q=${encodeURIComponent(query.trim())}`,
        { headers: { 'User-Agent': 'GeoAttendMobile/2.0' } }
      );
      const data = await res.json();
      setResults(Array.isArray(data) ? data : []);
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleMapTap = (e: any) => {
    const { locationX, locationY } = e.nativeEvent;
    const tappedWorldX = topLeftX + locationX;
    const tappedWorldY = topLeftY + locationY;
    const coords = worldToLatLng(tappedWorldX, tappedWorldY, zoom);
    onChange(Number(coords.lat.toFixed(6)), Number(coords.lng.toFixed(6)), safeRadius);
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Search Place or Tap Map to Drop Pin & Draw Geofence</Text>
      <View style={styles.searchRow}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search office, city, area..."
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={handleSearch}
        />
        <TouchableOpacity style={styles.searchBtn} onPress={handleSearch} disabled={searching}>
          {searching ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Search size={15} color="#FFFFFF" />
          )}
        </TouchableOpacity>
      </View>

      {results.length > 0 && (
        <View style={styles.resultsBox}>
          {results.map((r, idx) => (
            <TouchableOpacity
              key={idx}
              style={styles.resultItem}
              onPress={() => {
                onChange(
                  Number(parseFloat(r.lat).toFixed(6)),
                  Number(parseFloat(r.lon).toFixed(6)),
                  safeRadius,
                  r.display_name,
                  r.display_name.split(',')[0].trim()
                );
                setResults([]);
              }}
            >
              <Text style={styles.resultText} numberOfLines={2}>
                {r.display_name}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <Pressable style={[styles.mapBox, { width: mapWidth, height: MAP_HEIGHT }]} onPress={handleMapTap}>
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
          <SvgCircle
            cx={mapWidth / 2}
            cy={MAP_HEIGHT / 2}
            r={radiusPx}
            fill="rgba(67, 56, 202, 0.22)"
            stroke="#4338CA"
            strokeWidth={2.5}
          />
        </Svg>

        <View
          pointerEvents="none"
          style={[
            styles.pinBadge,
            { left: mapWidth / 2 - 14, top: MAP_HEIGHT / 2 - 28 },
          ]}
        >
          <MapPin size={22} color="#E11D48" />
        </View>

        <View style={styles.zoomWrap}>
          <TouchableOpacity style={styles.zoomBtn} onPress={() => setZoom((z) => Math.min(18, z + 1))}>
            <Plus size={14} color="#14123A" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.zoomBtn} onPress={() => setZoom((z) => Math.max(11, z - 1))}>
            <Minus size={14} color="#14123A" />
          </TouchableOpacity>
        </View>
      </Pressable>

      <View style={styles.presetRow}>
        {[50, 100, 200, 500, 1000].map((r) => (
          <TouchableOpacity
            key={r}
            style={[styles.presetBtn, safeRadius === r && styles.presetActive]}
            onPress={() => onChange(safeLat, safeLng, r)}
          >
            <Text style={[styles.presetText, safeRadius === r && styles.presetTextActive]}>{r}m</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: { fontSize: 11, fontWeight: '700', color: '#4338CA' },
  searchRow: { flexDirection: 'row', gap: 6 },
  searchInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 12,
    backgroundColor: '#F8FAFC',
    color: '#14123A',
  },
  searchBtn: {
    backgroundColor: '#4338CA',
    borderRadius: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultsBox: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    maxHeight: 110,
  },
  resultItem: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  resultText: { fontSize: 11, color: '#14123A' },
  mapBox: {
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignSelf: 'center',
  },
  pinBadge: { position: 'absolute', width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  zoomWrap: { position: 'absolute', right: 8, bottom: 8, gap: 4 },
  zoomBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  presetRow: { flexDirection: 'row', gap: 6, justifyContent: 'space-between' },
  presetBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
  },
  presetActive: { backgroundColor: '#4338CA' },
  presetText: { fontSize: 11, fontWeight: '700', color: '#4338CA' },
  presetTextActive: { color: '#FFFFFF' },
});
