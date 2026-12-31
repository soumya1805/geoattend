import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Image,
  Dimensions,
  ActivityIndicator,
  PanResponder,
} from 'react-native';
import Svg, {
  Circle as SvgCircle,
  Polygon as SvgPolygon,
  Polyline as SvgPolyline,
} from 'react-native-svg';
import { Search, Plus, Minus, MapPin, Pencil, RotateCcw, Check } from 'lucide-react-native';

const MAP_HEIGHT = 240;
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

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

interface Props {
  latitude: number;
  longitude: number;
  radiusMeters: number;
  onDrawStateChange?: (isDrawing: boolean) => void;
  onChange: (lat: number, lng: number, radius?: number, address?: string, placeName?: string) => void;
}

export function MobileGeofencePicker({
  latitude,
  longitude,
  radiusMeters,
  onDrawStateChange,
  onChange,
}: Props) {
  const [mode, setMode] = useState<'PIN' | 'DRAW'>('PIN');
  const [zoom, setZoom] = useState(16);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Array<{ display_name: string; lat: string; lon: string }>>([]);
  const [polyPoints, setPolyPoints] = useState<Array<{ lat: number; lng: number }>>([]);

  const safeLat = isNaN(latitude) ? 26.4912 : latitude;
  const safeLng = isNaN(longitude) ? 77.9912 : longitude;
  const safeRadius = isNaN(radiusMeters) || radiusMeters < 15 ? 100 : radiusMeters;

  const [viewCenter, setViewCenter] = useState<{ lat: number; lng: number }>({
    lat: safeLat,
    lng: safeLng,
  });
  const skipViewSyncRef = useRef(false);

  useEffect(() => {
    if (skipViewSyncRef.current) {
      skipViewSyncRef.current = false;
      return;
    }
    setViewCenter({ lat: safeLat, lng: safeLng });
  }, [safeLat, safeLng]);

  const mapWidth = Dimensions.get('window').width - 72;
  const centerWorld = latLngToWorld(viewCenter.lat, viewCenter.lng, zoom);
  const topLeftX = centerWorld.x - mapWidth / 2;
  const topLeftY = centerWorld.y - MAP_HEIGHT / 2;

  const stateRef = useRef({
    mode,
    zoom,
    topLeftX,
    topLeftY,
    safeLat,
    safeLng,
    safeRadius,
    onChange,
    onDrawStateChange,
  });
  stateRef.current = {
    mode,
    zoom,
    topLeftX,
    topLeftY,
    safeLat,
    safeLng,
    safeRadius,
    onChange,
    onDrawStateChange,
  };

  const strokeRef = useRef<Array<{ lat: number; lng: number }>>([]);
  const startPixelRef = useRef<{ x: number; y: number } | null>(null);
  const lastPixelRef = useRef<{ x: number; y: number } | null>(null);
  const didDragRef = useRef(false);

  const applyPolygon = (pts: Array<{ lat: number; lng: number }>) => {
    if (pts.length < 3) return;
    const avgLat = pts.reduce((acc, p) => acc + p.lat, 0) / pts.length;
    const avgLng = pts.reduce((acc, p) => acc + p.lng, 0) / pts.length;
    const maxDist = Math.max(...pts.map((p) => haversineMeters(avgLat, avgLng, p.lat, p.lng)));
    const computedRadius = Math.max(15, Math.round(maxDist));
    skipViewSyncRef.current = true;
    stateRef.current.onChange(Number(avgLat.toFixed(6)), Number(avgLng.toFixed(6)), computedRadius);
  };

  // Dedicated box-only touch overlay PanResponder so locationX/Y are ALWAYS relative to mapBox (never child tiles)
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => stateRef.current.mode === 'DRAW',
      onMoveShouldSetPanResponderCapture: () => stateRef.current.mode === 'DRAW',
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        const clampedX = Math.max(0, Math.min(mapWidth, locationX));
        const clampedY = Math.max(0, Math.min(MAP_HEIGHT, locationY));
        const s = stateRef.current;
        const coords = worldToLatLng(s.topLeftX + clampedX, s.topLeftY + clampedY, s.zoom);

        if (s.mode === 'PIN') {
          skipViewSyncRef.current = true;
          s.onChange(Number(coords.lat.toFixed(6)), Number(coords.lng.toFixed(6)), s.safeRadius);
        } else {
          s.onDrawStateChange?.(true);
          startPixelRef.current = { x: clampedX, y: clampedY };
          lastPixelRef.current = { x: clampedX, y: clampedY };
          didDragRef.current = false;
        }
      },
      onPanResponderMove: (evt) => {
        const s = stateRef.current;
        if (s.mode !== 'DRAW') return;
        const { locationX, locationY } = evt.nativeEvent;
        const clampedX = Math.max(0, Math.min(mapWidth, locationX));
        const clampedY = Math.max(0, Math.min(MAP_HEIGHT, locationY));

        if (!didDragRef.current && startPixelRef.current) {
          const sdx = clampedX - startPixelRef.current.x;
          const sdy = clampedY - startPixelRef.current.y;
          if (sdx * sdx + sdy * sdy >= 100) {
            // Finger dragged >= 10px: start freehand stroke from start point
            didDragRef.current = true;
            const startCoords = worldToLatLng(
              s.topLeftX + startPixelRef.current.x,
              s.topLeftY + startPixelRef.current.y,
              s.zoom
            );
            strokeRef.current = [startCoords];
            setPolyPoints([startCoords]);
          } else {
            return;
          }
        }

        if (lastPixelRef.current) {
          const dx = clampedX - lastPixelRef.current.x;
          const dy = clampedY - lastPixelRef.current.y;
          if (dx * dx + dy * dy < 36) return;
        }
        lastPixelRef.current = { x: clampedX, y: clampedY };
        const coords = worldToLatLng(s.topLeftX + clampedX, s.topLeftY + clampedY, s.zoom);
        strokeRef.current = [...strokeRef.current, coords];
        setPolyPoints([...strokeRef.current]);
      },
      onPanResponderRelease: (evt) => {
        const s = stateRef.current;
        if (s.mode !== 'DRAW') return;
        s.onDrawStateChange?.(false);

        if (didDragRef.current) {
          // Freehand drag finished
          applyPolygon(strokeRef.current);
        } else {
          // Clean single-point tap (identical to laptop Pin/Polygon point click)
          const { locationX, locationY } = evt.nativeEvent;
          const clampedX = Math.max(0, Math.min(mapWidth, locationX));
          const clampedY = Math.max(0, Math.min(MAP_HEIGHT, locationY));
          const coords = worldToLatLng(s.topLeftX + clampedX, s.topLeftY + clampedY, s.zoom);
          setPolyPoints((prev) => {
            const next = [...prev, coords];
            strokeRef.current = next;
            return next;
          });
        }
        startPixelRef.current = null;
        lastPixelRef.current = null;
        didDragRef.current = false;
      },
      onPanResponderTerminate: () => {
        startPixelRef.current = null;
        lastPixelRef.current = null;
        didDragRef.current = false;
        stateRef.current.onDrawStateChange?.(false);
      },
    })
  ).current;

  const finishPolygon = () => {
    if (polyPoints.length < 3) return;
    applyPolygon(polyPoints);
    setPolyPoints([]);
    strokeRef.current = [];
    setMode('PIN');
  };

  const runSearch = async (qStr: string) => {
    const q = qStr.trim();
    if (q.length < 3) {
      setResults([]);
      return;
    }
    try {
      setSearching(true);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=4&q=${encodeURIComponent(q)}`,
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

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      runSearch(q);
    }, 450);
    return () => clearTimeout(timer);
  }, [query]);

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
    (156543.03392 * Math.cos((viewCenter.lat * Math.PI) / 180)) / Math.pow(2, zoom);
  const radiusPx = Math.max(10, Math.min(180, safeRadius / metersPerPixel));

  const pinWorld = latLngToWorld(safeLat, safeLng, zoom);
  const pinX = pinWorld.x - topLeftX;
  const pinY = pinWorld.y - topLeftY;

  const svgPoints = polyPoints
    .map((p) => {
      const w = latLngToWorld(p.lat, p.lng, zoom);
      return `${(w.x - topLeftX).toFixed(1)},${(w.y - topLeftY).toFixed(1)}`;
    })
    .join(' ');

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Search Location (Auto-fills GPS) & Draw Geofence</Text>
      <View style={styles.searchRow}>
        <TextInput
          style={styles.searchInput}
          placeholder="Type office, area, or city name..."
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => runSearch(query)}
        />
        <TouchableOpacity style={styles.searchBtn} onPress={() => runSearch(query)} disabled={searching}>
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
                const newLat = Number(parseFloat(r.lat).toFixed(6));
                const newLng = Number(parseFloat(r.lon).toFixed(6));
                setPolyPoints([]);
                strokeRef.current = [];
                setViewCenter({ lat: newLat, lng: newLng });
                onChange(
                  newLat,
                  newLng,
                  safeRadius,
                  r.display_name,
                  r.display_name.split(',')[0].trim()
                );
                setQuery(r.display_name.split(',')[0].trim());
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

      {/* Mode Switcher: Pin Drop vs Draw Area (identical to Laptop) */}
      <View style={styles.modeRow}>
        <TouchableOpacity
          style={[styles.modeBtn, mode === 'PIN' && styles.modeBtnActive]}
          onPress={() => {
            setMode('PIN');
            setPolyPoints([]);
            strokeRef.current = [];
            onDrawStateChange?.(false);
          }}
        >
          <MapPin size={13} color={mode === 'PIN' ? '#FFFFFF' : '#4338CA'} />
          <Text style={[styles.modeText, mode === 'PIN' && styles.modeTextActive]}>Pin Drop</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.modeBtn, mode === 'DRAW' && styles.modeBtnDrawActive]}
          onPress={() => setMode('DRAW')}
        >
          <Pencil size={13} color={mode === 'DRAW' ? '#FFFFFF' : '#047857'} />
          <Text
            style={[
              styles.modeText,
              mode === 'DRAW' && styles.modeTextActive,
              mode !== 'DRAW' && { color: '#047857' },
            ]}
          >
            Draw Area
          </Text>
        </TouchableOpacity>
        {mode === 'DRAW' && polyPoints.length >= 3 && (
          <TouchableOpacity style={styles.applyBtn} onPress={finishPolygon}>
            <Check size={13} color="#FFFFFF" />
            <Text style={styles.applyText}>Apply ({polyPoints.length})</Text>
          </TouchableOpacity>
        )}
        {polyPoints.length > 0 && (
          <TouchableOpacity
            style={styles.clearBtn}
            onPress={() => {
              setPolyPoints([]);
              strokeRef.current = [];
            }}
          >
            <RotateCcw size={13} color="#BE123C" />
          </TouchableOpacity>
        )}
      </View>

      <View style={[styles.mapBox, { width: mapWidth, height: MAP_HEIGHT }]}>
        {/* Visual Layers (pointerEvents="none" so they never intercept coordinates) */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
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

          <Svg width={mapWidth} height={MAP_HEIGHT} style={StyleSheet.absoluteFill}>
            <SvgCircle
              cx={pinX}
              cy={pinY}
              r={radiusPx}
              fill="rgba(14, 165, 233, 0.18)"
              stroke="#0284C7"
              strokeWidth={2}
            />
            {polyPoints.length >= 3 ? (
              <SvgPolygon
                points={svgPoints}
                fill="rgba(16, 185, 129, 0.24)"
                stroke="#10B981"
                strokeWidth={2.5}
              />
            ) : polyPoints.length >= 2 ? (
              <SvgPolyline points={svgPoints} fill="none" stroke="#10B981" strokeWidth={2.5} />
            ) : null}
            {polyPoints.map((p, idx) => {
              const w = latLngToWorld(p.lat, p.lng, zoom);
              return (
                <SvgCircle
                  key={idx}
                  cx={w.x - topLeftX}
                  cy={w.y - topLeftY}
                  r={4.5}
                  fill="#34D399"
                  stroke="#059669"
                  strokeWidth={1.5}
                />
              );
            })}
          </Svg>

          <View style={[styles.pinBadge, { left: pinX - 14, top: pinY - 28 }]}>
            <MapPin size={22} color="#E11D48" />
          </View>
        </View>

        {/* Dedicated Touch Overlay: coordinates are 100% locked to mapBox */}
        <View
          style={StyleSheet.absoluteFill}
          pointerEvents="box-only"
          {...panResponder.panHandlers}
        />

        {/* Zoom Controls sit above touch overlay */}
        <View style={styles.zoomWrap}>
          <TouchableOpacity style={styles.zoomBtn} onPress={() => setZoom((z) => Math.min(18, z + 1))}>
            <Plus size={14} color="#14123A" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.zoomBtn} onPress={() => setZoom((z) => Math.max(11, z - 1))}>
            <Minus size={14} color="#14123A" />
          </TouchableOpacity>
        </View>
      </View>

      <Text style={styles.hintText}>
        {mode === 'DRAW'
          ? 'Tap 3+ corners or drag smoothly, then tap Apply to set the boundary.'
          : 'Tap anywhere on the map to drop pin, or choose radius below:'}
      </Text>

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
  modeRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#EEF2FF',
  },
  modeBtnActive: { backgroundColor: '#4338CA' },
  modeBtnDrawActive: { backgroundColor: '#047857' },
  modeText: { fontSize: 11, fontWeight: '800', color: '#4338CA' },
  modeTextActive: { color: '#FFFFFF' },
  applyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#10B981',
  },
  applyText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  clearBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#FFF1F2',
  },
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
  hintText: { fontSize: 11, color: '#64748B', fontWeight: '600', textAlign: 'center' },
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
