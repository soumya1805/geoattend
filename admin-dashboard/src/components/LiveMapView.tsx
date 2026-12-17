import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Location, LiveEmployeePosition, EmployeeLocationHistory } from '../types';
import { getLiveEmployeePositions, getEmployeeLocationTrail } from '../services/api';
import { Navigation, RefreshCw, AlertTriangle, Battery, Clock, MapPin } from 'lucide-react';

interface Props {
  locations: Location[];
}

export const LiveMapView: React.FC<Props> = ({ locations }) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [positions, setPositions] = useState<LiveEmployeePosition[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [trail, setTrail] = useState<EmployeeLocationHistory[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadPositions = async () => {
    try {
      setIsLoading(true);
      const data = await getLiveEmployeePositions();
      setPositions(data);
    } catch (err) {
      console.error('Failed to fetch live positions:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPositions();
    const timer = setInterval(loadPositions, 20000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!selectedUserId) {
      setTrail([]);
      return;
    }
    getEmployeeLocationTrail(selectedUserId)
      .then(setTrail)
      .catch(() => setTrail([]));
  }, [selectedUserId]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const defaultCenter: [number, number] =
      locations.length > 0
        ? [locations[0].latitude, locations[0].longitude]
        : positions.length > 0
        ? [positions[0].latitude, positions[0].longitude]
        : [28.6139, 77.209];

    const map = L.map(mapContainerRef.current).setView(defaultCenter, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: L.LatLngExpression[] = [];

    // Draw configured geofence locations
    locations.forEach((loc) => {
      const center: [number, number] = [loc.latitude, loc.longitude];
      boundsPoints.push(center);

      L.circle(center, {
        radius: loc.allowed_radius_meters,
        color: loc.is_active ? '#0ea5e9' : '#94a3b8',
        fillColor: loc.is_active ? '#38bdf8' : '#cbd5e1',
        fillOpacity: 0.15,
        weight: 2,
      })
        .bindPopup(
          `<b>${loc.name}</b><br/>Type: ${loc.location_type}<br/>Radius: ${loc.allowed_radius_meters}m`
        )
        .addTo(group);

      L.circleMarker(center, {
        radius: 6,
        color: '#0284c7',
        fillColor: '#0ea5e9',
        fillOpacity: 1,
      }).addTo(group);
    });

    // Draw live employee markers
    positions.forEach((pos) => {
      const point: [number, number] = [pos.latitude, pos.longitude];
      boundsPoints.push(point);

      const markerColor = pos.is_mock_location
        ? '#ef4444'
        : pos.inside_location_id
        ? '#10b981'
        : '#f59e0b';

      L.circleMarker(point, {
        radius: 9,
        color: '#ffffff',
        weight: 2,
        fillColor: markerColor,
        fillOpacity: 0.95,
      })
        .bindPopup(
          `<b>${pos.user_name}</b> (${pos.department || 'Staff'})<br/>` +
            `Status: ${pos.geofence_event || 'TRACKED'}<br/>` +
            `Accuracy: ±${pos.accuracy_meters.toFixed(1)}m<br/>` +
            `Updated: ${new Date(pos.last_updated).toLocaleTimeString()}`
        )
        .addTo(group);
    });

    // Draw trail polyline if an employee is selected
    if (trail.length > 1) {
      const latlngs: L.LatLngExpression[] = trail.map((t) => [t.latitude, t.longitude]);
      L.polyline(latlngs, { color: '#6366f1', weight: 3, dashArray: '5, 6' }).addTo(group);
    }

    if (boundsPoints.length > 0) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [40, 40], maxZoom: 16 });
    }
  }, [locations, positions, trail]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Navigation className="w-5 h-5 text-sky-400" />
            <span>Live Workforce Location Map</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Authorized employee GPS pings, configured geofences, and real-time entry/exit status
          </p>
        </div>
        <button
          onClick={loadPositions}
          disabled={isLoading}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl border border-slate-700 flex items-center gap-2 self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-sky-400' : ''}`} />
          <span>Refresh Live Map</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Map Canvas */}
        <div className="lg:col-span-2 bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div ref={mapContainerRef} className="w-full h-[500px] z-0" />
        </div>

        {/* Live Employee List */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-col max-h-[500px]">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <h2 className="text-sm font-bold text-white">Tracked Employees ({positions.length})</h2>
            {selectedUserId && (
              <button
                onClick={() => setSelectedUserId(null)}
                className="text-[11px] font-semibold text-sky-400 hover:text-sky-300"
              >
                Clear Trail
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60 mt-2">
            {positions.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No employee location pings recorded yet. Pings appear automatically when employees check in or enable authorized shift tracking.
              </div>
            ) : (
              positions.map((pos) => (
                <div
                  key={pos.user_id}
                  onClick={() => setSelectedUserId(pos.user_id)}
                  className={`py-3 px-2 rounded-xl cursor-pointer transition ${
                    selectedUserId === pos.user_id ? 'bg-sky-500/10' : 'hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-white">{pos.user_name}</p>
                      <p className="text-[11px] text-slate-400">{pos.department || pos.user_email}</p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        pos.is_mock_location
                          ? 'bg-rose-500/10 text-rose-500'
                          : pos.inside_location_id
                          ? 'bg-emerald-500/10 text-emerald-500'
                          : 'bg-amber-500/10 text-amber-500'
                      }`}
                    >
                      {pos.is_mock_location ? 'MOCK GPS' : pos.geofence_event || 'ACTIVE'}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-sky-400" />
                      {pos.inside_location_name || `${pos.latitude.toFixed(4)}, ${pos.longitude.toFixed(4)}`}
                    </span>
                    <span>±{pos.accuracy_meters.toFixed(0)}m</span>
                    {pos.battery_level !== null && pos.battery_level !== undefined && (
                      <span className="flex items-center gap-1">
                        <Battery className="w-3 h-3" />
                        {Math.round(pos.battery_level)}%
                      </span>
                    )}
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(pos.last_updated).toLocaleTimeString()}
                    </span>
                  </div>

                  {pos.is_mock_location && (
                    <div className="mt-1.5 flex items-center gap-1 text-[10px] text-rose-400 font-semibold">
                      <AlertTriangle className="w-3 h-3" />
                      <span>Simulated GPS / Anomaly detected</span>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
