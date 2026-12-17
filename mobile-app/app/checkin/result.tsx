import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { apiRequest } from '../../src/services/api';
import { Checkin } from '../../src/types';

export default function CheckinResultScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    locationId: string;
    locationName: string;
    latitude: string;
    longitude: string;
    accuracy: string;
    attendanceMode?: string;
    isMockLocation?: string;
    photoUri: string;
    capturedAt: string;
  }>();

  const [isSubmitting, setIsSubmitting] = useState(true);
  const [submissionResult, setSubmissionResult] = useState<Checkin | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    submitAttendance();
  }, []);

  const submitAttendance = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const formData = new FormData();
      formData.append('location_id', params.locationId);
      formData.append('latitude', params.latitude);
      formData.append('longitude', params.longitude);
      formData.append('accuracy_meters', params.accuracy);
      formData.append('captured_at', params.capturedAt);
      formData.append('attendance_mode', params.attendanceMode || 'OFFICE');
      formData.append('is_mock_location', params.isMockLocation || 'false');

      const filename = params.photoUri.split('/').pop() || 'selfie.jpg';
      const match = /\.(\w+)$/.exec(filename);
      const type = match ? `image/${match[1]}` : 'image/jpeg';

      formData.append('photo', {
        uri: params.photoUri,
        name: filename,
        type,
      } as any);

      const result = await apiRequest<Checkin>('/checkins', {
        method: 'POST',
        body: formData,
        requiresAuth: true,
      });

      setSubmissionResult(result);
    } catch (err: any) {
      setErrorMessage(err.message || 'Check-in submission failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'VERIFIED':
        return {
          emoji: '🎉',
          title: 'Check-in Verified!',
          desc: 'Your location, mode, and photo have been verified.',
          bg: 'rgba(34, 197, 94, 0.15)',
          border: '#22c55e',
          text: '#4ade80',
        };
      case 'REJECTED':
        return {
          emoji: '❌',
          title: 'Check-in Ineligible',
          desc: 'Your coordinates, mock GPS signal, or accuracy did not meet attendance rules.',
          bg: 'rgba(239, 68, 68, 0.15)',
          border: '#ef4444',
          text: '#f87171',
        };
      default:
        return {
          emoji: '⏳',
          title: 'Submitted for Review',
          desc: 'Your check-in has been recorded and flagged for supervisor review.',
          bg: 'rgba(234, 179, 8, 0.15)',
          border: '#eab308',
          text: '#fde047',
        };
    }
  };

  if (isSubmitting) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#38bdf8" />
          <Text style={styles.loadingTitle}>Securing Check-In...</Text>
          <Text style={styles.loadingSubtitle}>
            Uploading photograph and running authoritative geofence & identity checks
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (errorMessage || !submissionResult) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorEmoji}>⚠️</Text>
          <Text style={styles.errorTitle}>Submission Failed</Text>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={submitAttendance}>
            <Text style={styles.retryBtnText}>Retry Submission</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.homeBtn} onPress={() => router.replace('/(tabs)')}>
            <Text style={styles.homeBtnText}>Return Home</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const badge = getStatusBadge(submissionResult.verification_status);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={[styles.statusCard, { backgroundColor: badge.bg, borderColor: badge.border }]}>
          <Text style={styles.statusEmoji}>{badge.emoji}</Text>
          <Text style={[styles.statusTitle, { color: badge.text }]}>{badge.title}</Text>
          <Text style={styles.statusDesc}>{badge.desc}</Text>
        </View>

        <View style={styles.detailsCard}>
          <Text style={styles.sectionTitle}>Attendance Receipt</Text>
          <View style={styles.row}>
            <Text style={styles.label}>Site</Text>
            <Text style={styles.value}>{submissionResult.location_name || params.locationName}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Mode</Text>
            <Text style={styles.value}>{submissionResult.attendance_mode || 'OFFICE'}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Punctuality</Text>
            <Text style={[styles.value, submissionResult.is_late ? { color: '#fbbf24' } : { color: '#4ade80' }]}>
              {submissionResult.is_late ? `Late (${submissionResult.late_minutes} min)` : 'On Time'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>GPS Accuracy</Text>
            <Text style={styles.value}>±{submissionResult.accuracy_meters.toFixed(1)}m</Text>
          </View>
          {submissionResult.face_verification && (
            <View style={styles.row}>
              <Text style={styles.label}>Face Check</Text>
              <Text style={styles.value}>
                {submissionResult.face_verification.confidence_level} ({(submissionResult.face_verification.similarity_score * 100).toFixed(0)}%)
              </Text>
            </View>
          )}
          {submissionResult.review_notes && (
            <View style={styles.notesBox}>
              <Text style={styles.notesLabel}>Verification Notes:</Text>
              <Text style={styles.notesText}>{submissionResult.review_notes}</Text>
            </View>
          )}
        </View>

        <TouchableOpacity style={styles.doneBtn} onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.doneBtnText}>Back to Home</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#0f172a' },
  container: { padding: 20, gap: 16 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  loadingTitle: { color: '#ffffff', fontSize: 20, fontWeight: '800', marginTop: 18 },
  loadingSubtitle: { color: '#94a3b8', fontSize: 13, textAlign: 'center', marginTop: 8 },
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  errorEmoji: { fontSize: 48 },
  errorTitle: { color: '#f87171', fontSize: 22, fontWeight: '800', marginTop: 12 },
  errorText: { color: '#cbd5e1', fontSize: 14, textAlign: 'center', marginTop: 10 },
  retryBtn: {
    backgroundColor: '#38bdf8',
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 14,
    marginTop: 22,
  },
  retryBtnText: { color: '#0f172a', fontWeight: '800' },
  homeBtn: { marginTop: 14, padding: 10 },
  homeBtnText: { color: '#94a3b8', fontWeight: '600' },
  statusCard: { borderRadius: 20, padding: 22, borderWidth: 1, alignItems: 'center' },
  statusEmoji: { fontSize: 42 },
  statusTitle: { fontSize: 22, fontWeight: '800', marginTop: 10 },
  statusDesc: { color: '#e2e8f0', fontSize: 13, textAlign: 'center', marginTop: 6 },
  detailsCard: {
    backgroundColor: '#1e293b',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#334155',
    gap: 10,
  },
  sectionTitle: { color: '#ffffff', fontSize: 16, fontWeight: '800', marginBottom: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { color: '#94a3b8', fontSize: 13 },
  value: { color: '#f8fafc', fontSize: 13, fontWeight: '700' },
  notesBox: {
    marginTop: 8,
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  notesLabel: { color: '#38bdf8', fontSize: 11, fontWeight: '700', marginBottom: 4 },
  notesText: { color: '#cbd5e1', fontSize: 12, lineHeight: 18 },
  doneBtn: {
    backgroundColor: '#38bdf8',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  doneBtnText: { color: '#0f172a', fontWeight: '800', fontSize: 15 },
});
