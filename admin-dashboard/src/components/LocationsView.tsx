import React, { useState, useEffect } from 'react';
import { GeofenceMapPicker } from './GeofenceMapPicker';
import { Location, LocationType, User } from '../types';
import {
  MapPin,
  Plus,
  Edit2,
  Users as UsersIcon,
  CheckCircle2,
  XCircle,
  X,
  Loader2,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import {
  createAdminLocation,
  updateAdminLocation,
  assignUserToLocation,
  removeUserFromLocation,
  getLocationAssignedUsers,
} from '../services/api';

interface Props {
  locations: Location[];
  users: User[];
  onReloadLocations: () => void;
}

export const LocationsView: React.FC<Props> = ({ locations, users, onReloadLocations }) => {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<Location | null>(null);
  const [assignLocation, setAssignLocation] = useState<Location | null>(null);

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radiusMeters, setRadiusMeters] = useState('100');
  const [locationType, setLocationType] = useState<LocationType>('OFFICE');
  const [requireFaceMatch, setRequireFaceMatch] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [selectedUserId, setSelectedUserId] = useState<number | ''>('');
  const [assignMode, setAssignMode] = useState<'PERMANENT' | 'SINGLE' | 'RANGE'>('PERMANENT');
  const [assignStartDate, setAssignStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [assignEndDate, setAssignEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [assignedUsers, setAssignedUsers] = useState<User[]>([]);
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  // Place / Address search state
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeResults, setPlaceResults] = useState<Array<{ display_name: string; lat: string; lon: string }>>([]);
  const [isSearchingPlace, setIsSearchingPlace] = useState(false);

  const handleSearchPlace = async () => {
    if (!placeQuery.trim()) return;
    try {
      setIsSearchingPlace(true);
      setFormError(null);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(placeQuery.trim())}`
      );
      const data = await res.json();
      setPlaceResults(Array.isArray(data) ? data : []);
      if (!Array.isArray(data) || data.length === 0) {
        setFormError('No matching place found. Try adding city/area name.');
      }
    } catch {
      setFormError('Place search failed. Check your internet connection.');
    } finally {
      setIsSearchingPlace(false);
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setFormError('Geolocation is not supported by this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
      },
      () => setFormError('Could not read current browser location. Allow location access or use Place Search.')
    );
  };

  useEffect(() => {
    if (!assignLocation) {
      setAssignedUsers([]);
      return;
    }
    setAssignLoading(true);
    getLocationAssignedUsers(assignLocation.id)
      .then(setAssignedUsers)
      .catch(() => setAssignedUsers([]))
      .finally(() => setAssignLoading(false));
  }, [assignLocation]);

  const openAddModal = () => {
    setEditingLocation(null);
    setName('');
    setAddress('');
    setLatitude('');
    setLongitude('');
    setRadiusMeters('100');
    setLocationType('OFFICE');
    setRequireFaceMatch(false);
    setIsActive(true);
    setFormError(null);
    setIsAddOpen(true);
  };

  const openEditModal = (loc: Location) => {
    setIsAddOpen(false);
    setEditingLocation(loc);
    setName(loc.name);
    setAddress(loc.address || '');
    setLatitude(loc.latitude.toString());
    setLongitude(loc.longitude.toString());
    setRadiusMeters(loc.allowed_radius_meters.toString());
    setLocationType(loc.location_type || 'OFFICE');
    setRequireFaceMatch(Boolean(loc.require_face_match));
    setIsActive(loc.is_active);
    setFormError(null);
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const lat = parseFloat(latitude);
    const lon = parseFloat(longitude);
    const radius = parseFloat(radiusMeters);

    if (isNaN(lat) || isNaN(lon) || isNaN(radius)) {
      setFormError('Please enter valid numerical coordinates and radius.');
      return;
    }

    try {
      setIsSubmitting(true);
      if (editingLocation) {
        await updateAdminLocation(editingLocation.id, {
          name: name.trim(),
          address: address.trim() || undefined,
          latitude: lat,
          longitude: lon,
          allowed_radius_meters: radius,
          location_type: locationType,
          require_face_match: requireFaceMatch,
          is_active: isActive,
        });
        setEditingLocation(null);
      } else {
        await createAdminLocation({
          name: name.trim(),
          address: address.trim() || undefined,
          latitude: lat,
          longitude: lon,
          allowed_radius_meters: radius,
          location_type: locationType,
          require_face_match: requireFaceMatch,
          is_active: isActive,
        });
        setIsAddOpen(false);
      }
      onReloadLocations();
    } catch (err: any) {
      setFormError(err.message || 'Operation failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (loc: Location) => {
    try {
      await updateAdminLocation(loc.id, { is_active: !loc.is_active });
      onReloadLocations();
    } catch (err: any) {
      alert(`Error toggling location status: ${err.message}`);
    }
  };

  const handleAssignUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignLocation || !selectedUserId) return;
    setAssignError(null);
    try {
      const start = assignMode === 'PERMANENT' ? undefined : assignStartDate;
      const end = assignMode === 'PERMANENT' ? undefined : assignMode === 'SINGLE' ? assignStartDate : assignEndDate;
      await assignUserToLocation(Number(selectedUserId), assignLocation.id, start, end);
      setSelectedUserId('');
      const updated = await getLocationAssignedUsers(assignLocation.id);
      setAssignedUsers(updated);
      onReloadLocations();
    } catch (err: any) {
      setAssignError(err.message || 'Failed to assign user to location.');
    }
  };

  const handleUnassignUser = async (userId: number) => {
    if (!assignLocation) return;
    try {
      await removeUserFromLocation(userId, assignLocation.id);
      const updated = await getLocationAssignedUsers(assignLocation.id);
      setAssignedUsers(updated);
      onReloadLocations();
    } catch (err: any) {
      setAssignError(err.message || 'Failed to remove assignment.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">Locations & Geofence Management</h1>
          <p className="text-xs text-slate-400 mt-1">
            Configure office, field, and remote sites, GPS perimeters, face verification policies, and employee assignments
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition shadow-lg shadow-indigo-500/20 flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Location</span>
        </button>
      </div>

      {/* Locations Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {locations.map((loc) => {
          const mapUrl = `https://www.google.com/maps?q=${loc.latitude},${loc.longitude}`;
          return (
            <div
              key={loc.id}
              className={`p-5 rounded-2xl bg-slate-900/80 border transition flex flex-col justify-between ${
                loc.is_active ? 'border-slate-800' : 'border-slate-800/60 opacity-60'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-[#4338CA] dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-500/30">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-extrabold text-[#14123A] dark:text-white">{loc.name}</h2>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-[10px] text-slate-500 font-mono">ID #{loc.id}</span>
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/15 text-[#4338CA] dark:text-indigo-300 text-[9px] font-bold">
                          {loc.location_type || 'OFFICE'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      loc.is_active
                        ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {loc.is_active ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                    <span>{loc.is_active ? 'Active' : 'Inactive'}</span>
                  </span>
                </div>

                {loc.address && <p className="text-[11px] text-slate-400 mb-2">{loc.address}</p>}

                <div className="space-y-1.5 text-xs text-slate-300 py-2 border-y border-slate-800/80 my-3">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Allowed Perimeter:</span>
                    <span className="font-semibold text-white">{loc.allowed_radius_meters} m</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Assigned Staff:</span>
                    <span className="font-semibold text-sky-400">{loc.assigned_users_count ?? 0} employees</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Face Match Policy:</span>
                    <span className="font-semibold text-slate-200">{loc.require_face_match ? 'Required' : 'Optional'}</span>
                  </div>
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="text-slate-400">GPS Coords:</span>
                    <span>
                      {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}
                    </span>
                  </div>
                  <div className="pt-1">
                    <a
                      href={mapUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky-400 hover:text-sky-300 text-[11px] font-medium flex items-center gap-1"
                    >
                      <span>Preview Pin on Map</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  onClick={() => openEditModal(loc)}
                  className="flex-1 py-2 px-3 bg-indigo-50 hover:bg-indigo-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#4338CA] dark:text-sky-400 text-xs font-bold rounded-xl border border-indigo-200 dark:border-slate-700 transition flex items-center justify-center gap-1.5"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit / Draw</span>
                </button>

                <button
                  onClick={() => setAssignLocation(loc)}
                  className="py-2 px-3 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/10 dark:hover:bg-sky-500/20 text-sky-700 dark:text-sky-400 border border-sky-200 dark:border-sky-500/30 text-xs font-bold rounded-xl transition flex items-center gap-1.5"
                >
                  <UsersIcon className="w-3.5 h-3.5" />
                  <span>Assign</span>
                </button>

                <button
                  onClick={() => handleToggleActive(loc)}
                  className={`p-1.5 rounded-xl border text-xs font-semibold transition ${
                    loc.is_active
                      ? 'text-rose-400 hover:bg-rose-500/10 border-rose-500/30'
                      : 'text-emerald-400 hover:bg-emerald-500/10 border-emerald-500/30'
                  }`}
                  title={loc.is_active ? 'Deactivate location' : 'Activate location'}
                >
                  {loc.is_active ? <XCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Location Modal */}
      {(isAddOpen || editingLocation) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-[#14123A] dark:text-white">
                  {editingLocation ? 'Edit Location & Geofence' : 'Add New Location & Geofence'}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Search place or click/draw directly on the map to set pin & geofence perimeter
                </p>
              </div>
              <button
                onClick={() => {
                  setIsAddOpen(false);
                  setEditingLocation(null);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveLocation} className="space-y-3">
              {/* Auto-fill coordinates by Place / Address Search */}
              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-sky-400">
                    Search Place / Address (Auto-fills Lat & Lng)
                  </label>
                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    className="text-[10px] font-semibold text-emerald-400 hover:underline"
                  >
                    Use My Location
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    value={placeQuery}
                    onChange={(e) => setPlaceQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSearchPlace();
                      }
                    }}
                    placeholder="Type area, office, or city..."
                    className="flex-1 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={handleSearchPlace}
                    disabled={isSearchingPlace}
                    className="px-3 py-1.5 bg-sky-500 text-white text-xs font-bold rounded-lg"
                  >
                    {isSearchingPlace ? '...' : 'Search'}
                  </button>
                </div>
                {placeResults.length > 0 && (
                  <div className="max-h-32 overflow-y-auto divide-y divide-slate-800 border border-slate-800 rounded-lg bg-slate-900">
                    {placeResults.map((item, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setLatitude(parseFloat(item.lat).toFixed(6));
                          setLongitude(parseFloat(item.lon).toFixed(6));
                          setAddress(item.display_name);
                          if (!name.trim()) {
                            setName(item.display_name.split(',')[0].trim());
                          }
                          setPlaceResults([]);
                        }}
                        className="w-full text-left px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-sky-500/10"
                      >
                        {item.display_name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <GeofenceMapPicker
                latitude={latitude ? parseFloat(latitude) : null}
                longitude={longitude ? parseFloat(longitude) : null}
                radiusMeters={radiusMeters ? parseFloat(radiusMeters) : 100}
                onChange={(lat, lon, newRadius) => {
                  setLatitude(String(lat));
                  setLongitude(String(lon));
                  if (newRadius !== undefined) {
                    setRadiusMeters(String(newRadius));
                  }
                }}
              />

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Site Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. HQ Tech Park"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Attendance Mode</label>
                  <select
                    value={locationType}
                    onChange={(e) => setLocationType(e.target.value as LocationType)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  >
                    <option value="OFFICE">OFFICE (Fixed Geofence)</option>
                    <option value="FIELD">FIELD (Client Site)</option>
                    <option value="REMOTE">REMOTE (Policy Controlled)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Radius (meters)</label>
                  <input
                    type="number"
                    required
                    min={5}
                    max={50000}
                    value={radiusMeters}
                    onChange={(e) => setRadiusMeters(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Latitude</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    placeholder="28.6139"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Longitude</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    placeholder="77.2090"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Address (optional)</label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, City"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 pt-1">
                <input
                  type="checkbox"
                  checked={requireFaceMatch}
                  onChange={(e) => setRequireFaceMatch(e.target.checked)}
                />
                <span>Require Face Verification Match against Reference Photo</span>
              </label>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddOpen(false);
                    setEditingLocation(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Location</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign / Unassign Employees Modal */}
      {assignLocation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-white">Assign Employees</h2>
                <p className="text-[11px] text-slate-400">{assignLocation.name}</p>
              </div>
              <button onClick={() => setAssignLocation(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {assignError && (
              <div className="mb-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
                {assignError}
              </div>
            )}

            <form onSubmit={handleAssignUser} className="space-y-3 mb-4">
              <div className="flex gap-2">
                <select
                  required
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(Number(e.target.value))}
                  className="flex-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                >
                  <option value="">Select employee to assign...</option>
                  {users
                    .filter((u) => !assignedUsers.some((au) => au.id === u.id))
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.email})
                      </option>
                    ))}
                </select>
                <button type="submit" className="px-4 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 hover:from-sky-400 hover:to-indigo-400 text-white text-xs font-bold rounded-xl shadow-lg shadow-sky-500/20">
                  Assign
                </button>
              </div>

              <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
                {(['PERMANENT', 'SINGLE', 'RANGE'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setAssignMode(mode)}
                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                      assignMode === mode
                        ? 'bg-sky-500/20 text-sky-400 border border-sky-500/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {mode === 'PERMANENT' ? 'Permanent' : mode === 'SINGLE' ? 'Single Day' : 'Date Range'}
                  </button>
                ))}
              </div>

              {assignMode === 'SINGLE' && (
                <div>
                  <label className="block text-[10px] font-semibold text-slate-400 mb-1">Select Date</label>
                  <input
                    type="date"
                    required
                    value={assignStartDate}
                    onChange={(e) => setAssignStartDate(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  />
                </div>
              )}

              {assignMode === 'RANGE' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-400 mb-1">From Date</label>
                    <input
                      type="date"
                      required
                      value={assignStartDate}
                      onChange={(e) => setAssignStartDate(e.target.value)}
                      className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-400 mb-1">To Date</label>
                    <input
                      type="date"
                      required
                      min={assignStartDate}
                      value={assignEndDate}
                      onChange={(e) => setAssignEndDate(e.target.value)}
                      className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                    />
                  </div>
                </div>
              )}
            </form>

            <div className="border-t border-slate-800 pt-3">
              <p className="text-[11px] font-bold text-slate-400 uppercase mb-2">
                Currently Assigned ({assignedUsers.length})
              </p>
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/60">
                {assignLoading ? (
                  <p className="text-xs text-slate-400 py-4 text-center">Loading...</p>
                ) : assignedUsers.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">No employees assigned yet.</p>
                ) : (
                  assignedUsers.map((au) => (
                    <div key={au.id} className="py-2 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-semibold text-white">{au.name}</p>
                        <p className="text-[10px] text-slate-400">{au.email}</p>
                      </div>
                      <button
                        onClick={() => handleUnassignUser(au.id)}
                        className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10"
                        title="Unassign employee"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
