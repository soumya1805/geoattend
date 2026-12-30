import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Pencil, Check, RotateCcw } from 'lucide-react';

interface GeofenceMapPickerProps {
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
  onChange: (lat: number, lon: number, radiusMeters?: number) => void;
}

export const GeofenceMapPicker: React.FC<GeofenceMapPickerProps> = ({
  latitude,
  longitude,
  radiusMeters,
  onChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const skipNextPanRef = useRef(false);

  const [mode, setMode] = useState<'PIN' | 'DRAW'>('PIN');
  const [polyPoints, setPolyPoints] = useState<Array<[number, number]>>([]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialLat = latitude ?? 28.6139;
    const initialLon = longitude ?? 77.2090;

    const map = L.map(containerRef.current, {
      center: [initialLat, initialLon],
      zoom: latitude && longitude ? 16 : 12,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = layerGroup;

    // Fix Leaflet sizing inside modals
    setTimeout(() => map.invalidateSize(), 200);

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  // Handle map clicks & freehand pen drag for Pin-Drop or Draw-Area
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    let isDrawing = false;
    let strokePoints: Array<[number, number]> = [];
    let lastPoint: L.Point | null = null;

    if (mode === 'DRAW') {
      map.dragging.disable();
      map.scrollWheelZoom.disable();
      map.doubleClickZoom.disable();
      map.getContainer().style.cursor = 'crosshair';
      map.getContainer().style.touchAction = 'none';
    } else {
      map.dragging.enable();
      map.scrollWheelZoom.enable();
      map.doubleClickZoom.enable();
      map.getContainer().style.cursor = '';
      map.getContainer().style.touchAction = '';
    }

    const handleClick = (e: L.LeafletMouseEvent) => {
      if (mode === 'PIN') {
        const { lat, lng } = e.latlng;
        skipNextPanRef.current = true;
        onChange(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
      }
    };

    const handleMouseDown = (e: L.LeafletMouseEvent) => {
      if (mode !== 'DRAW') return;
      isDrawing = true;
      lastPoint = e.containerPoint;
      strokePoints = [[e.latlng.lat, e.latlng.lng]];
      setPolyPoints(strokePoints);
    };

    const handleMouseMove = (e: L.LeafletMouseEvent) => {
      if (mode !== 'DRAW' || !isDrawing) return;
      if (lastPoint && e.containerPoint.distanceTo(lastPoint) < 6) return;
      lastPoint = e.containerPoint;
      const pt: [number, number] = [e.latlng.lat, e.latlng.lng];
      strokePoints = [...strokePoints, pt];
      setPolyPoints(strokePoints);
    };

    const handleMouseUp = () => {
      if (mode !== 'DRAW' || !isDrawing) return;
      isDrawing = false;
      lastPoint = null;
      if (strokePoints.length >= 3) {
        const centerLat = strokePoints.reduce((acc, p) => acc + p[0], 0) / strokePoints.length;
        const centerLng = strokePoints.reduce((acc, p) => acc + p[1], 0) / strokePoints.length;
        const center = L.latLng(centerLat, centerLng);
        const maxDist = Math.max(
          ...strokePoints.map((p) => center.distanceTo(L.latLng(p[0], p[1])))
        );
        const computedRadius = Math.max(15, Math.round(maxDist));
        skipNextPanRef.current = true;
        onChange(Number(centerLat.toFixed(6)), Number(centerLng.toFixed(6)), computedRadius);
      }
    };

    map.on('click', handleClick);
    map.on('mousedown', handleMouseDown);
    map.on('mousemove', handleMouseMove);
    map.on('mouseup', handleMouseUp);
    return () => {
      map.dragging.enable();
      map.scrollWheelZoom.enable();
      map.doubleClickZoom.enable();
      map.getContainer().style.cursor = '';
      map.getContainer().style.touchAction = '';
      map.off('click', handleClick);
      map.off('mousedown', handleMouseDown);
      map.off('mousemove', handleMouseMove);
      map.off('mouseup', handleMouseUp);
    };
  }, [mode, onChange]);

  // Redraw marker, radius circle, and polygon whenever coordinates/points change
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    if (latitude !== null && longitude !== null && !isNaN(latitude) && !isNaN(longitude)) {
      L.circleMarker([latitude, longitude], {
        radius: 7,
        color: '#0284c7',
        fillColor: '#38bdf8',
        fillOpacity: 1,
        weight: 2,
      }).addTo(layer);

      L.circle([latitude, longitude], {
        radius: Math.max(5, radiusMeters || 100),
        color: '#0ea5e9',
        fillColor: '#0ea5e9',
        fillOpacity: 0.15,
        weight: 2,
      }).addTo(layer);
    }

    if (polyPoints.length > 0) {
      polyPoints.forEach(([plat, plng]) => {
        L.circleMarker([plat, plng], {
          radius: 5,
          color: '#10b981',
          fillColor: '#34d399',
          fillOpacity: 1,
          weight: 2,
        }).addTo(layer);
      });

      if (polyPoints.length >= 2) {
        L.polygon(polyPoints, {
          color: '#10b981',
          fillColor: '#10b981',
          fillOpacity: 0.2,
          weight: 2,
        }).addTo(layer);
      }
    }
  }, [latitude, longitude, radiusMeters, polyPoints]);

  // Pan map only when external search updates latitude/longitude (not during map click/draw)
  useEffect(() => {
    if (skipNextPanRef.current) {
      skipNextPanRef.current = false;
      return;
    }
    if (mapRef.current && latitude !== null && longitude !== null && !isNaN(latitude) && !isNaN(longitude)) {
      mapRef.current.setView([latitude, longitude], Math.max(mapRef.current.getZoom(), 15));
    }
  }, [latitude, longitude]);

  const finishPolygon = () => {
    if (polyPoints.length < 3) return;
    const centerLat = polyPoints.reduce((acc, p) => acc + p[0], 0) / polyPoints.length;
    const centerLng = polyPoints.reduce((acc, p) => acc + p[1], 0) / polyPoints.length;
    const center = L.latLng(centerLat, centerLng);
    const maxDist = Math.max(
      ...polyPoints.map((p) => center.distanceTo(L.latLng(p[0], p[1])))
    );
    const computedRadius = Math.max(10, Math.round(maxDist));
    onChange(Number(centerLat.toFixed(6)), Number(centerLng.toFixed(6)), computedRadius);
    setPolyPoints([]);
    setMode('PIN');
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          Interactive Map ({mode === 'PIN' ? 'Click map to drop pin' : 'Drag pen on map to draw geofence area'})
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setMode('PIN');
              setPolyPoints([]);
            }}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 border transition ${
              mode === 'PIN'
                ? 'bg-sky-500/20 text-sky-400 border-sky-500/40'
                : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
            }`}
          >
            <MapPin className="w-3 h-3" />
            Pin Drop
          </button>
          <button
            type="button"
            onClick={() => setMode('DRAW')}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 border transition ${
              mode === 'DRAW'
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
            }`}
          >
            <Pencil className="w-3 h-3" />
            Draw Area
          </button>
          {mode === 'DRAW' && polyPoints.length >= 3 && (
            <button
              type="button"
              onClick={finishPolygon}
              className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-500 text-white flex items-center gap-1"
            >
              <Check className="w-3 h-3" />
              Apply Area
            </button>
          )}
          {polyPoints.length > 0 && (
            <button
              type="button"
              onClick={() => setPolyPoints([])}
              className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-800 text-slate-300 flex items-center gap-1"
              title="Clear points"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      <div
        ref={containerRef}
        className="w-full h-48 rounded-xl overflow-hidden border border-slate-700 z-0"
      />
    </div>
  );
};
