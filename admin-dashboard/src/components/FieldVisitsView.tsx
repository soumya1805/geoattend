import React, { useEffect, useState } from 'react';
import { FieldVisit, FieldVisitStatus, Location, User } from '../types';
import {
  getAdminFieldVisits,
  createFieldVisit,
  updateFieldVisit,
  fetchPrivatePhotoBlobUrl,
} from '../services/api';
import {
  Briefcase,
  Plus,
  MapPin,
  Calendar,
  Camera,
  X,
  Loader2,
  CheckCircle2,
  Clock,
  XCircle,
  Search,
} from 'lucide-react';

interface Props {
  users: User[];
  locations?: Location[];
}

export const FieldVisitsView: React.FC<Props> = ({ users, locations = [] }) => {
  const [visits, setVisits] = useState<FieldVisit[]>([]);
  const [statusFilter, setStatusFilter] = useState<FieldVisitStatus | 'ALL'>('ALL');
  const [isLoading, setIsLoading] = useState(true);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radius, setRadius] = useState('150');
  const [assignedUserId, setAssignedUserId] = useState<number | ''>('');
  const [scheduledDate, setScheduledDate] = useState(new Date().toISOString().split('T')[0]);
  const [dateMode, setDateMode] = useState<'SINGLE' | 'RANGE'>('SINGLE');
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Place search autocomplete
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeResults, setPlaceResults] = useState<Array<{ display_name: string; lat: string; lon: string; isSaved?: boolean }>>([]);
  const [searchingPlace, setSearchingPlace] = useState(false);

  const handlePlaceSearch = async (query: string) => {
    setPlaceQuery(query);
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setPlaceResults([]);
      return;
    }

    const qLower = trimmed.toLowerCase();
    const savedMatches = locations
      .filter((loc) => loc.is_active && (loc.name.toLowerCase().includes(qLower) || (loc.address || '').toLowerCase().includes(qLower)))
      .slice(0, 4)
      .map((loc) => ({
        display_name: `${loc.name}${loc.address ? ` — ${loc.address}` : ''}`,
        lat: String(loc.latitude),
        lon: String(loc.longitude),
        isSaved: true,
      }));

    if (trimmed.length < 3) {
      setPlaceResults(savedMatches);
      return;
    }

    setSearchingPlace(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=5&q=${encodeURIComponent(trimmed)}`,
        { headers: { 'Accept-Language': 'en' } }
      );
      if (res.ok) {
        const data = await res.json();
        setPlaceResults([...savedMatches, ...(Array.isArray(data) ? data : [])]);
      } else {
        setPlaceResults(savedMatches);
      }
    } catch {
      setPlaceResults(savedMatches);
    } finally {
      setSearchingPlace(false);
    }
  };

  const selectPlace = (place: { display_name: string; lat: string; lon: string }) => {
    setAddress(place.display_name);
    setLatitude(parseFloat(place.lat).toFixed(6));
    setLongitude(parseFloat(place.lon).toFixed(6));
    setPlaceQuery(place.display_name);
    setPlaceResults([]);
  };

  // Photo preview modal
  const [previewTitle, setPreviewTitle] = useState<string | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const loadVisits = async () => {
    try {
      setIsLoading(true);
      const data = await getAdminFieldVisits(statusFilter === 'ALL' ? undefined : statusFilter);
      setVisits(data);
    } catch (err) {
      console.error('Failed to load field visits:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadVisits();
  }, [statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    let lat = parseFloat(latitude);
    let lon = parseFloat(longitude);
    const rad = parseFloat(radius);

    // Auto-resolve typed location if user didn't click a dropdown item
    if ((isNaN(lat) || isNaN(lon)) && placeQuery.trim().length >= 2) {
      const qLower = placeQuery.trim().toLowerCase();
      const saved = locations.find((l) => l.is_active && l.name.toLowerCase().includes(qLower));
      if (saved) {
        lat = saved.latitude;
        lon = saved.longitude;
      } else {
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=1&q=${encodeURIComponent(placeQuery.trim())}`
          );
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data) && data.length > 0) {
              lat = parseFloat(data[0].lat);
              lon = parseFloat(data[0].lon);
            }
          }
        } catch {
          // ignore
        }
      }
    }

    if (!assignedUserId || isNaN(lat) || isNaN(lon) || isNaN(rad)) {
      setFormError('Please select an employee and choose a valid location from search.');
      return;
    }

    try {
      setIsSubmitting(true);
      await createFieldVisit({
        title: title.trim(),
        client_name: clientName.trim(),
        address: address.trim() || undefined,
        latitude: lat,
        longitude: lon,
        allowed_radius_meters: rad,
        assigned_user_id: Number(assignedUserId),
        scheduled_date: scheduledDate,
        notes: notes.trim() || undefined,
      });
      setIsAddOpen(false);
      setTitle('');
      setClientName('');
      setAddress('');
      setLatitude('');
      setLongitude('');
      setNotes('');
      loadVisits();
    } catch (err: any) {
      setFormError(err.message || 'Failed to assign field visit.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const openPhoto = async (endpoint: string, label: string) => {
    setPreviewTitle(label);
    setPreviewLoading(true);
    setPreviewBlobUrl(null);
    try {
      const url = await fetchPrivatePhotoBlobUrl(endpoint);
      setPreviewBlobUrl(url);
    } catch (err: any) {
      alert(err.message || 'Failed to load visit photograph.');
      setPreviewTitle(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const closePreview = () => {
    if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
    setPreviewBlobUrl(null);
    setPreviewTitle(null);
  };

  const statusBadge = (s: FieldVisitStatus) => {
    switch (s) {
      case 'COMPLETED':
        return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30';
      case 'IN_PROGRESS':
        return 'bg-sky-500/10 text-sky-400 border-sky-500/30';
      case 'CANCELLED':
        return 'bg-rose-500/10 text-rose-500 border-rose-500/30';
      default:
        return 'bg-amber-500/10 text-amber-500 border-amber-500/30';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-sky-400" />
            <span>Field Visit Management</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Assign client site visits, monitor start/completion timestamps, and inspect proof photos
          </p>
        </div>

        <button
          onClick={() => setIsAddOpen(true)}
          className="px-4 py-2 bg-sky-500 hover:bg-sky-400 text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5 self-start"
        >
          <Plus className="w-4 h-4" />
          <span>Assign Field Visit</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {(['ALL', 'PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const).map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
              statusFilter === st
                ? 'bg-sky-500 text-white border-sky-500'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
            }`}
          >
            {st.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Visits Table */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
              <tr>
                <th className="px-5 py-3.5">Visit / Client</th>
                <th className="px-5 py-3.5">Assigned Employee</th>
                <th className="px-5 py-3.5">Scheduled & Timing</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Proof Photos & Notes</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-slate-400">
                    Loading field visits...
                  </td>
                </tr>
              ) : visits.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-slate-500">
                    No field visits found for this filter.
                  </td>
                </tr>
              ) : (
                visits.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-800/40">
                    <td className="px-5 py-3.5">
                      <p className="text-[13px] font-extrabold text-[#14123A] dark:text-white">{v.title}</p>
                      <p className="text-xs text-[#4338CA] dark:text-sky-400 font-bold">{v.client_name}</p>
                      <p className="text-[11px] text-slate-500 font-mono flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3" />
                        {v.latitude.toFixed(4)}, {v.longitude.toFixed(4)} ({v.allowed_radius_meters}m)
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-[13px] font-bold text-[#14123A] dark:text-white">{v.assigned_user_name || `User #${v.assigned_user_id}`}</p>
                      <p className="text-[11px] font-medium text-slate-500">{v.assigned_user_email}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-slate-300 flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        {v.scheduled_date}
                      </p>
                      {v.started_at && (
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          Started: {new Date(v.started_at).toLocaleTimeString()}
                        </p>
                      )}
                      {v.completed_at && (
                        <p className="text-[10px] text-emerald-500">
                          Done: {new Date(v.completed_at).toLocaleTimeString()}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge(v.status)}`}>
                        {v.status === 'COMPLETED' ? <CheckCircle2 className="w-3 h-3" /> : v.status === 'CANCELLED' ? <XCircle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                        {v.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 max-w-xs">
                      <div className="flex flex-wrap gap-1.5 mb-1">
                        {v.start_photo_url && (
                          <button
                            onClick={() => openPhoto(v.start_photo_url!, `${v.title} — Arrival Photo`)}
                            className="px-2 py-1 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20 text-[10px] font-semibold flex items-center gap-1"
                          >
                            <Camera className="w-3 h-3" /> Start Photo
                          </button>
                        )}
                        {v.completion_photo_url && (
                          <button
                            onClick={() => openPhoto(v.completion_photo_url!, `${v.title} — Completion Photo`)}
                            className="px-2 py-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-semibold flex items-center gap-1"
                          >
                            <Camera className="w-3 h-3" /> Completion Photo
                          </button>
                        )}
                      </div>
                      {v.notes && <p className="text-[11px] text-slate-400 whitespace-pre-line">{v.notes}</p>}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {v.status === 'PENDING' && (
                        <button
                          onClick={async () => {
                            await updateFieldVisit(v.id, 'CANCELLED');
                            loadVisits();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20 text-[11px] font-semibold hover:bg-rose-500/20"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assign Visit Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-white">Assign New Field Visit</h2>
              <button onClick={() => setIsAddOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            {formError && (
              <div className="mb-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
                {formError}
              </div>
            )}
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Visit Title</label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Site Audit"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Client Name</label>
                  <input
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="e.g. Acme Corp"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Assign Employee</label>
                  <select
                    required
                    value={assignedUserId}
                    onChange={(e) => setAssignedUserId(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  >
                    <option value="">Select employee...</option>
                    {users.filter((u) => u.is_active).map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-slate-400">
                      {dateMode === 'SINGLE' ? 'Scheduled Date' : 'Date Range'}
                    </label>
                    <div className="flex gap-1">
                      {(['SINGLE', 'RANGE'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setDateMode(m)}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                            dateMode === m
                              ? 'bg-sky-500/20 text-sky-400 border border-sky-500/40'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {m === 'SINGLE' ? 'Single' : 'Range'}
                        </button>
                      ))}
                    </div>
                  </div>
                  {dateMode === 'SINGLE' ? (
                    <input
                      type="date"
                      required
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                    />
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="date"
                        required
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className="w-full px-2 py-2 bg-slate-950 border border-slate-700 rounded-xl text-[11px] text-white"
                      />
                      <input
                        type="date"
                        required
                        min={scheduledDate}
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="w-full px-2 py-2 bg-slate-950 border border-slate-700 rounded-xl text-[11px] text-white"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 items-start">
                <div className="col-span-2 relative">
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Location (Search place name, e.g. Sarojini Nagar)
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      required={!latitude || !longitude}
                      value={placeQuery}
                      onChange={(e) => {
                        setLatitude('');
                        setLongitude('');
                        handlePlaceSearch(e.target.value);
                      }}
                      placeholder="Type area or address..."
                      className="w-full pl-8 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                    />
                    {searchingPlace && (
                      <Loader2 className="w-3.5 h-3.5 text-blue-400 animate-spin absolute right-3 top-2.5" />
                    )}
                  </div>
                  {latitude && longitude && (
                    <p className="text-[10px] text-emerald-400 mt-1">
                      ✓ Location locked ({latitude}, {longitude})
                    </p>
                  )}
                  {placeResults.length > 0 && (
                    <div className="absolute z-20 left-0 right-0 mt-1 bg-slate-950 border border-slate-700 rounded-xl shadow-xl max-h-40 overflow-y-auto">
                      {placeResults.map((place, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => selectPlace(place)}
                          className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-slate-800 border-b border-slate-800/60 last:border-b-0 flex items-start gap-2"
                        >
                          <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                          <span className="line-clamp-2">{place.display_name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Radius (m)</label>
                  <input
                    type="number"
                    required
                    value={radius}
                    onChange={(e) => setRadius(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Address / Instructions</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional visit instructions..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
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
                  <span>Create & Notify</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Photo Preview Modal */}
      {previewTitle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-white">{previewTitle}</h3>
              <button onClick={closePreview} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="aspect-[3/4] bg-slate-950 rounded-xl overflow-hidden flex items-center justify-center">
              {previewLoading ? (
                <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
              ) : previewBlobUrl ? (
                <img src={previewBlobUrl} alt={previewTitle} className="w-full h-full object-contain" />
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
