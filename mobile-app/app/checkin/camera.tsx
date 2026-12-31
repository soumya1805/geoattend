import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { CameraView, useCameraPermissions, CameraType } from 'expo-camera';
import { authService } from '../../src/services/auth';
import { Ionicons } from '@expo/vector-icons';
import { formatLocalTime } from '../../src/utils/date';

export default function CameraCheckinScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    purpose?: string; // 'checkin' | 'field_visit_start' | 'face_enroll'
    locationId?: string;
    locationName?: string;
    latitude?: string;
    longitude?: string;
    accuracy?: string;
    attendanceMode?: string;
    isMockLocation?: string;
    visitId?: string;
    durationText?: string;
    notes?: string;
  }>();

  const purpose = params.purpose || 'checkin';
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('front');
  const [capturedPhotoUri, setCapturedPhotoUri] = useState<string | null>(null);
  const [capturedTimestamp, setCapturedTimestamp] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isSubmittingExtra, setIsSubmittingExtra] = useState(false);
  const cameraRef = useRef<any>(null);

  if (!permission) {
    return (
      <SafeAreaView style={styles.permissionContainer}>
        <ActivityIndicator color="#38bdf8" size="large" />
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.permissionContainer}>
        <View style={styles.permissionCard}>
          <Text style={styles.permissionIcon}>📸</Text>
          <Text style={styles.permissionTitle}>Camera Access Required</Text>
          <Text style={styles.permissionDesc}>
            GeoAttend requires camera access to capture a real-time verification photograph for your attendance check-in.
          </Text>
          <View style={styles.policyHighlight}>
            <Text style={styles.policyHighlightText}>
              🛡️ GeoAttend never activates the camera silently or runs background facial surveillance. You are always in control of the shutter.
            </Text>
          </View>

          <TouchableOpacity
            style={styles.grantButton}
            onPress={async () => {
              const res = await requestPermission();
              if (!res.granted && !res.canAskAgain) {
                Alert.alert(
                  'Permission Blocked',
                  'Camera permission was permanently denied. Please enable Camera in Android Settings.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Open Settings', onPress: () => Linking.openSettings() },
                  ]
                );
              }
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.grantButtonText}>Grant Camera Permission</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cancelButton}
            onPress={() => router.back()}
            activeOpacity={0.8}
          >
            <Text style={styles.cancelButtonText}>Cancel & Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const takePhoto = async () => {
    if (!cameraRef.current || isCapturing) return;

    try {
      setIsCapturing(true);
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.75,
        skipProcessing: false,
      });

      if (photo && photo.uri) {
        setCapturedPhotoUri(photo.uri);
        setCapturedTimestamp(new Date().toISOString());
      }
    } catch (err: any) {
      Alert.alert('Capture Failed', err.message || 'Could not take photo. Please retry.');
    } finally {
      setIsCapturing(false);
    }
  };

  const handleRetake = () => {
    setCapturedPhotoUri(null);
    setCapturedTimestamp(null);
  };

  const handleConfirmAndProceed = async () => {
    if (!capturedPhotoUri || !capturedTimestamp) return;

    if (purpose === 'face_enroll') {
      try {
        setIsSubmittingExtra(true);
        await authService.enrollFaceReference(capturedPhotoUri, true);
        Alert.alert('Reference Enrolled', 'Your face verification reference photo has been saved securely.', [
          { text: 'OK', onPress: () => router.back() },
        ]);
      } catch (err: any) {
        Alert.alert('Enrollment Failed', err.message || 'Please capture a clearer front-facing photo.');
      } finally {
        setIsSubmittingExtra(false);
      }
      return;
    }

    if (purpose === 'field_visit_self') {
      try {
        setIsSubmittingExtra(true);
        await authService.selfLogFieldVisit({
          site_name: params.locationName || 'Field Site',
          duration_text: params.durationText || 'Field Visit',
          latitude: parseFloat(params.latitude || '0'),
          longitude: parseFloat(params.longitude || '0'),
          accuracy_meters: parseFloat(params.accuracy || '15'),
          is_mock_location: params.isMockLocation === 'true',
          location_id: params.locationId ? Number(params.locationId) : undefined,
          notes: params.notes,
          photoUri: capturedPhotoUri,
        });
        Alert.alert('Field Visit Logged', 'Site, duration, GPS & photo saved!', [
          { text: 'OK', onPress: () => router.back() },
        ]);
      } catch (err: any) {
        Alert.alert('Field Log Failed', err.message || 'Could not log field site visit.');
      } finally {
        setIsSubmittingExtra(false);
      }
      return;
    }

    if (purpose === 'field_visit_start' && params.visitId) {
      try {
        setIsSubmittingExtra(true);
        await authService.startFieldVisit(Number(params.visitId), {
          latitude: parseFloat(params.latitude || '0'),
          longitude: parseFloat(params.longitude || '0'),
          accuracy_meters: parseFloat(params.accuracy || '15'),
          is_mock_location: params.isMockLocation === 'true',
          photoUri: capturedPhotoUri,
        });
        Alert.alert('Field Visit Started', 'Arrival GPS & photo recorded!', [
          { text: 'OK', onPress: () => router.back() },
        ]);
      } catch (err: any) {
        Alert.alert('Visit Check-in Failed', err.message || 'Could not start field visit.');
      } finally {
        setIsSubmittingExtra(false);
      }
      return;
    }

    router.push({
      pathname: '/checkin/result',
      params: {
        locationId: params.locationId || '',
        locationName: params.locationName || '',
        latitude: params.latitude || '',
        longitude: params.longitude || '',
        accuracy: params.accuracy || '10.0',
        attendanceMode: params.attendanceMode || 'OFFICE',
        isMockLocation: params.isMockLocation || 'false',
        photoUri: capturedPhotoUri,
        capturedAt: capturedTimestamp,
      },
    });
  };

  const isMock = params.isMockLocation === 'true';

  if (capturedPhotoUri) {
    return (
      <SafeAreaView style={styles.darkScreen}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backBtn} onPress={handleRetake}>
            <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.topTitle}>Verify it's you</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.cameraFrame}>
          <Image source={{ uri: capturedPhotoUri }} style={styles.cameraPreview} />
          <View style={styles.ovalGuideCaptured} />
        </View>

        <Text style={styles.hintText}>Review your selfie before submitting</Text>

        <View style={styles.checklistCard}>
          <View style={styles.checkRow}>
            <Ionicons name="checkmark-circle" size={18} color="#34D399" />
            <Text style={styles.checkText}>Location inside geofence</Text>
          </View>
          <View style={styles.checkRow}>
            <Ionicons name={isMock ? 'alert-circle' : 'checkmark-circle'} size={18} color={isMock ? '#F59E0B' : '#34D399'} />
            <Text style={styles.checkText}>{isMock ? 'Mock GPS flag detected' : 'No mock GPS detected'}</Text>
          </View>
          <View style={styles.checkRow}>
            <Ionicons name="checkmark-circle" size={18} color="#34D399" />
            <Text style={styles.checkText}>
              Selfie captured ({capturedTimestamp ? formatLocalTime(capturedTimestamp) : 'now'})
            </Text>
          </View>
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity style={styles.retakeBtn} onPress={handleRetake} disabled={isSubmittingExtra}>
            <Ionicons name="refresh-outline" size={18} color="#FFFFFF" />
            <Text style={styles.retakeText}>Retake</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirmAndProceed} disabled={isSubmittingExtra}>
            {isSubmittingExtra ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                <Text style={styles.confirmText}>Confirm & Check in</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.darkScreen}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Verify it's you</Text>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))}
        >
          <Ionicons name="camera-reverse-outline" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <View style={styles.cameraFrame}>
        <CameraView ref={cameraRef} style={styles.cameraPreview} facing={facing} />
        <View style={styles.cornerTL} />
        <View style={styles.cornerTR} />
        <View style={styles.cornerBL} />
        <View style={styles.cornerBR} />
        <View style={styles.ovalGuide} />
      </View>

      <Text style={styles.hintText}>Hold still and keep your face inside the frame</Text>

      <View style={styles.checklistCard}>
        <View style={styles.checkRow}>
          <Ionicons name="checkmark-circle" size={18} color="#34D399" />
          <Text style={styles.checkText}>Location inside geofence</Text>
        </View>
        <View style={styles.checkRow}>
          <Ionicons name={isMock ? 'alert-circle' : 'checkmark-circle'} size={18} color={isMock ? '#F59E0B' : '#34D399'} />
          <Text style={styles.checkText}>{isMock ? 'Mock GPS flag detected' : 'No mock GPS detected'}</Text>
        </View>
        <View style={styles.checkRow}>
          <Ionicons name="time-outline" size={18} color="#FBBF24" />
          <Text style={styles.checkText}>Selfie not captured yet</Text>
        </View>
      </View>

      <View style={styles.captureWrap}>
        <TouchableOpacity
          style={styles.captureOuter}
          onPress={takePhoto}
          disabled={isCapturing}
          activeOpacity={0.85}
        >
          <View style={styles.captureInner}>
            {isCapturing ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Ionicons name="camera-outline" size={28} color="#FFFFFF" />
            )}
          </View>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  permissionContainer: {
    flex: 1,
    backgroundColor: '#14123A',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  permissionCard: {
    width: '100%',
    backgroundColor: '#1E1B4B',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
  },
  permissionIcon: { fontSize: 36, marginBottom: 12 },
  permissionTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800', marginBottom: 8 },
  permissionDesc: { color: '#CBD5E1', fontSize: 13, textAlign: 'center', marginBottom: 16 },
  policyHighlight: {
    backgroundColor: 'rgba(52, 211, 153, 0.12)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 18,
  },
  policyHighlightText: { color: '#34D399', fontSize: 12, textAlign: 'center' },
  permissionSubtitle: { color: '#CBD5E1', fontSize: 13, textAlign: 'center', marginBottom: 20 },
  grantButton: { backgroundColor: '#4338CA', paddingHorizontal: 22, paddingVertical: 12, borderRadius: 14 },
  grantButtonText: { color: '#FFFFFF', fontWeight: '700' },
  cancelButton: { marginTop: 14 },
  cancelButtonText: { color: '#94A3B8', fontSize: 13 },
  darkScreen: { flex: 1, backgroundColor: '#14123A', paddingHorizontal: 20, paddingBottom: 20 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#1E1B4B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  cameraFrame: {
    flex: 1,
    maxHeight: 360,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#1E1B4B',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  cameraPreview: { width: '100%', height: '100%' },
  ovalGuide: {
    position: 'absolute',
    width: 210,
    height: 270,
    borderRadius: 135,
    borderWidth: 2.5,
    borderStyle: 'dashed',
    borderColor: '#34D399',
  },
  ovalGuideCaptured: {
    position: 'absolute',
    width: 210,
    height: 270,
    borderRadius: 135,
    borderWidth: 2.5,
    borderColor: '#34D399',
  },
  cornerTL: { position: 'absolute', top: 18, left: 18, width: 28, height: 28, borderTopWidth: 3, borderLeftWidth: 3, borderColor: '#FFFFFF', borderTopLeftRadius: 10 },
  cornerTR: { position: 'absolute', top: 18, right: 18, width: 28, height: 28, borderTopWidth: 3, borderRightWidth: 3, borderColor: '#FFFFFF', borderTopRightRadius: 10 },
  cornerBL: { position: 'absolute', bottom: 18, left: 18, width: 28, height: 28, borderBottomWidth: 3, borderLeftWidth: 3, borderColor: '#FFFFFF', borderBottomLeftRadius: 10 },
  cornerBR: { position: 'absolute', bottom: 18, right: 18, width: 28, height: 28, borderBottomWidth: 3, borderRightWidth: 3, borderColor: '#FFFFFF', borderBottomRightRadius: 10 },
  hintText: { color: '#CBD5E1', fontSize: 13, textAlign: 'center', marginVertical: 14 },
  checklistCard: {
    backgroundColor: '#1E1B4B',
    borderRadius: 18,
    padding: 16,
    gap: 10,
    marginBottom: 18,
  },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkText: { color: '#F1F5F9', fontSize: 13, fontWeight: '600' },
  captureWrap: { alignItems: 'center', justifyContent: 'center' },
  captureOuter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  captureInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#4338CA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionRow: { flexDirection: 'row', gap: 12 },
  retakeBtn: {
    flex: 1,
    minHeight: 50,
    borderRadius: 16,
    backgroundColor: '#1E1B4B',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  retakeText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  confirmBtn: {
    flex: 2,
    minHeight: 50,
    borderRadius: 16,
    backgroundColor: '#4338CA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  confirmText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
