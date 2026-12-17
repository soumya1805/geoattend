import React, { useState, useEffect } from 'react';
import { Checkin, VerificationStatus } from '../types';
import { fetchPrivatePhotoBlobUrl, reviewCheckin } from '../services/api';
import {
  X,
  MapPin,
  Calendar,
  Clock,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Loader2,
  ExternalLink,
  Info,
} from 'lucide-react';

interface Props {
  checkin: Checkin;
  onClose: () => void;
  onUpdated: (updated: Checkin) => void;
}

export const PhotoReviewModal: React.FC<Props> = ({ checkin, onClose, onUpdated }) => {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoLoading, setPhotoLoading] = useState(true);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [reviewNotes, setReviewNotes] = useState(checkin.review_notes || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    async function loadPhoto() {
      try {
        setPhotoLoading(true);
        setPhotoError(null);
        const url = await fetchPrivatePhotoBlobUrl(`/checkins/${checkin.id}/photo`);
        if (active) {
          createdUrl = url;
          setPhotoUrl(url);
        }
      } catch (err: any) {
        if (active) {
          setPhotoError(err.message || 'Unable to load photo from private storage.');
        }
      } finally {
        if (active) setPhotoLoading(false);
      }
    }

    loadPhoto();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [checkin.id]);

  const handleReview = async (newStatus: VerificationStatus) => {
    try {
      setIsSubmitting(true);
      setSubmitError(null);
      const updated = await reviewCheckin(checkin.id, newStatus, reviewNotes.trim() || undefined);
      onUpdated(updated);
      onClose();
    } catch (err: any) {
      setSubmitError(err.message || 'Failed to update review status.');
      setIsSubmitting(false);
    }
  };

  const mapUrl = `https://www.google.com/maps?q=${checkin.latitude},${checkin.longitude}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/50">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span>Attendance Verification Review</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold border border-slate-700 text-slate-300">
                ID #{checkin.id}
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Review photograph and verified GPS telemetry for {checkin.user_name || 'Employee'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Left: Private Photo Display */}
          <div className="flex flex-col">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Captured Verification Photograph
            </h3>
            <div className="relative aspect-[3/4] w-full bg-slate-950 rounded-xl overflow-hidden border border-slate-800 flex items-center justify-center">
              {photoLoading ? (
                <div className="flex flex-col items-center gap-2 text-slate-400">
                  <Loader2 className="w-8 h-8 animate-spin text-sky-400" />
                  <span className="text-xs">Decrypting private photograph...</span>
                </div>
              ) : photoError ? (
                <div className="p-4 text-center text-rose-400 text-xs">
                  <ShieldAlert className="w-8 h-8 mx-auto mb-2 text-rose-500" />
                  <p className="font-semibold">Photo Unavailable</p>
                  <p className="text-slate-500 mt-1">{photoError}</p>
                </div>
              ) : photoUrl ? (
                <img
                  src={photoUrl}
                  alt="Check-in selfie"
                  className="w-full h-full object-cover"
                />
              ) : null}

              <div className="absolute bottom-2 left-2 right-2 bg-slate-950/80 backdrop-blur-md px-3 py-2 rounded-lg border border-slate-800/80 text-[11px] text-slate-300 flex justify-between items-center">
                <span>📍 ±{checkin.accuracy_meters}m Accuracy</span>
                <span>📸 In-app Camera Shutter</span>
              </div>
            </div>
          </div>

          {/* Right: Telemetry & Review Actions */}
          <div className="flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              {/* Employee Info */}
              <div className="p-3.5 bg-slate-950/60 rounded-xl border border-slate-800">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                  Employee Details
                </span>
                <p className="text-sm font-bold text-white">{checkin.user_name || 'N/A'}</p>
                <p className="text-xs text-slate-400">{checkin.user_email}</p>
              </div>

              {/* Location & GPS */}
              <div className="p-3.5 bg-slate-950/60 rounded-xl border border-slate-800 space-y-2 text-xs">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                  Location & Telemetry
                </span>
                <div className="flex items-center justify-between text-slate-300">
                  <span className="flex items-center gap-1.5 text-slate-400">
                    <MapPin className="w-3.5 h-3.5 text-sky-400" /> Assigned Site:
                  </span>
                  <span className="font-semibold text-white">{checkin.location_name || 'Site'}</span>
                </div>
                <div className="flex items-center justify-between text-slate-300">
                  <span className="text-slate-400">Coordinates:</span>
                  <span className="font-mono text-slate-200">
                    {checkin.latitude.toFixed(6)}, {checkin.longitude.toFixed(6)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-300">
                  <span className="text-slate-400">GPS Accuracy:</span>
                  <span className={`font-semibold ${checkin.accuracy_meters <= 100 ? 'text-emerald-400' : 'text-amber-400'}`}>
                    ±{checkin.accuracy_meters.toFixed(1)} meters
                  </span>
                </div>
                <div className="pt-1">
                  <a
                    href={mapUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 font-medium"
                  >
                    <span>View Coordinates on Google Maps</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {/* Timestamps */}
              <div className="p-3.5 bg-slate-950/60 rounded-xl border border-slate-800 space-y-2 text-xs">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                  Verification Timestamps
                </span>
                <div className="flex items-center justify-between text-slate-300">
                  <span className="flex items-center gap-1.5 text-slate-400">
                    <Calendar className="w-3.5 h-3.5" /> Device Capture:
                  </span>
                  <span className="font-mono text-slate-200">
                    {new Date(checkin.captured_at).toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-300">
                  <span className="flex items-center gap-1.5 text-slate-400">
                    <Clock className="w-3.5 h-3.5" /> Server Receipt:
                  </span>
                  <span className="font-mono text-slate-200">
                    {new Date(checkin.server_received_at).toLocaleString()}
                  </span>
                </div>
              </div>

              {/* System Analysis / Review Notes */}
              {checkin.review_notes && (
                <div className="p-3.5 bg-sky-950/30 rounded-xl border border-sky-800/50 text-xs">
                  <span className="flex items-center gap-1 font-semibold text-sky-400 mb-1">
                    <Info className="w-3.5 h-3.5" /> Verification Notes & Analysis:
                  </span>
                  <p className="text-sky-200/90 leading-relaxed">{checkin.review_notes}</p>
                </div>
              )}

              {/* Notes Input for Review */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Administrative Review Note
                </label>
                <textarea
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="e.g. Employee verified in uniform at main reception entrance."
                  rows={2}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-xs focus:outline-none focus:border-sky-500 transition"
                />
              </div>

              {submitError && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                  {submitError}
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="pt-4 border-t border-slate-800 flex items-center gap-3">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleReview('VERIFIED')}
                className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-600/50 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/20"
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>Approve (Verified)</span>
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleReview('REJECTED')}
                className="flex-1 py-2.5 px-4 bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 disabled:opacity-50 font-bold text-xs rounded-xl transition flex items-center justify-center gap-1.5"
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <XCircle className="w-4 h-4" />
                )}
                <span>Reject Check-in</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
