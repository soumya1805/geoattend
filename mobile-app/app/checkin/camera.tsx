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

  if (capturedPhotoUri) {
    return (
      <SafeAreaView style={styles.previewContainer}>
        <View style={styles.previewHeader}>
          <Text style={styles.previewHeaderTitle}>
            {purpose === 'face_enroll' ? 'Confirm Reference Face Photo' : 'Review Verification Photo'}
          </Text>
          <Text style={styles.previewHeaderSubtitle}>
            Ensure your face is clearly visible and well-lit
          </Text>
        </View>

        <View style={styles.imageWrapper}>
          <Image source={{ uri: capturedPhotoUri }} style={styles.previewImage} />
          <View style={styles.watermarkBadge}>
            <Text style={styles.watermarkLocation}>🏢 {params.locationName || 'GeoAttend Verification'}</Text>
            {params.latitude ? (
              <Text style={styles.watermarkMeta}>
                GPS: {parseFloat(params.latitude).toFixed(4)}°, {parseFloat(params.longitude || '0').toFixed(4)}° (±{parseFloat(params.accuracy || '10').toFixed(1)}m)
              </Text>
            ) : null}
            <Text style={styles.watermarkTime}>
              Captured: {new Date(capturedTimestamp || '').toLocaleTimeString()}
            </Text>
          </View>
        </View>

        <View style={styles.actionButtonsRow}>
          <TouchableOpacity
            style={styles.retakeButton}
            onPress={handleRetake}
            disabled={isSubmittingExtra}
            activeOpacity={0.8}
          >
            <Text style={styles.retakeButtonText}>🔄 Retake</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.confirmButton}
            onPress={handleConfirmAndProceed}
            disabled={isSubmittingExtra}
            activeOpacity={0.8}
          >
            {isSubmittingExtra ? (
              <ActivityIndicator color="#0f172a" />
            ) : (
              <Text style={styles.confirmButtonText}>✅ Confirm & Submit</Text>
            )}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.cameraContainer}>
      <View style={styles.cameraHeader}>
        <TouchableOpacity style={styles.closeBtn} onPress={() => router.back()}>
          <Text style={styles.closeBtnText}>✕</Text>
        </TouchableOpacity>
        <View style={styles.locBadge}>
          <Text style={styles.locBadgeText}>📍 {params.locationName || 'Selfie Verification'}</Text>
        </View>
        <TouchableOpacity
          style={styles.flipBtn}
          onPress={() => setFacing((curr) => (curr === 'front' ? 'back' : 'front'))}
        >
          <Text style={styles.flipBtnText}>🔄</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.viewfinderWrapper}>
        <CameraView ref={cameraRef} style={StyleSheet.absoluteFillObject} facing={facing} />
        <View style={styles.overlayGuide}>
          <View style={styles.faceOval} />
          <Text style={styles.guideHint}>Align your face inside the oval frame</Text>
        </View>
      </View>

      <View style={styles.cameraFooter}>
        <TouchableOpacity
          style={[styles.shutterOuter, isCapturing && { opacity: 0.6 }]}
          onPress={takePhoto}
          disabled={isCapturing}
          activeOpacity={0.7}
        >
          {isCapturing ? <ActivityIndicator color="#0f172a" /> : <View style={styles.shutterInner} />}
        </TouchableOpacity>
        <Text style={styles.shutterHint}>Tap to capture live verification photo</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  permissionContainer: {
    flex: 1,
    backgroundColor: '#0f172a',
    justifyContent: 'center',
    padding: 24,
  },
  permissionCard: {
    backgroundColor: '#1e293b',
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  permissionIcon: { fontSize: 44, marginBottom: 14 },
  permissionTitle: { fontSize: 20, fontWeight: '800', color: '#ffffff', textAlign: 'center' },
  permissionDesc: {
    fontSize: 13,
    color: '#cbd5e1',
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 20,
  },
  policyHighlight: {
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    borderRadius: 12,
    padding: 12,
    marginTop: 16,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  policyHighlightText: { color: '#bae6fd', fontSize: 12, lineHeight: 18 },
  grantButton: {
    backgroundColor: '#38bdf8',
    borderRadius: 12,
    paddingVertical: 14,
    width: '100%',
    alignItems: 'center',
    marginTop: 20,
  },
  grantButtonText: { color: '#0f172a', fontWeight: '800', fontSize: 15 },
  cancelButton: { marginTop: 14, paddingVertical: 8 },
  cancelButtonText: { color: '#94a3b8', fontSize: 13, fontWeight: '600' },
  cameraContainer: { flex: 1, backgroundColor: '#020617' },
  cameraHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#1e293b',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtnText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  locBadge: {
    backgroundColor: 'rgba(30, 41, 59, 0.9)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#334155',
  },
  locBadgeText: { color: '#f8fafc', fontSize: 12, fontWeight: '700' },
  flipBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#1e293b',
    justifyContent: 'center',
    alignItems: 'center',
  },
  flipBtnText: { fontSize: 18 },
  viewfinderWrapper: {
    flex: 1,
    marginHorizontal: 16,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#0f172a',
  },
  overlayGuide: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  faceOval: {
    width: 220,
    height: 290,
    borderRadius: 140,
    borderWidth: 3,
    borderColor: '#38bdf8',
    borderStyle: 'dashed',
  },
  guideHint: {
    marginTop: 18,
    color: '#ffffff',
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
    fontSize: 12,
    fontWeight: '600',
  },
  cameraFooter: { alignItems: 'center', paddingVertical: 20 },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#38bdf8',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#38bdf8' },
  shutterHint: { color: '#94a3b8', fontSize: 12, marginTop: 10 },
  previewContainer: { flex: 1, backgroundColor: '#0f172a', padding: 20 },
  previewHeader: { marginBottom: 14 },
  previewHeaderTitle: { fontSize: 22, fontWeight: '800', color: '#ffffff' },
  previewHeaderSubtitle: { fontSize: 13, color: '#94a3b8', marginTop: 4 },
  imageWrapper: {
    flex: 1,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
  },
  previewImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  watermarkBadge: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderRadius: 12,
    padding: 12,
  },
  watermarkLocation: { color: '#ffffff', fontWeight: '700', fontSize: 13 },
  watermarkMeta: { color: '#38bdf8', fontSize: 11, marginTop: 2 },
  watermarkTime: { color: '#94a3b8', fontSize: 11, marginTop: 2 },
  actionButtonsRow: { flexDirection: 'row', gap: 12, marginTop: 16 },
  retakeButton: {
    flex: 1,
    backgroundColor: '#1e293b',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  retakeButtonText: { color: '#e2e8f0', fontWeight: '700', fontSize: 15 },
  confirmButton: {
    flex: 2,
    backgroundColor: '#38bdf8',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  confirmButtonText: { color: '#0f172a', fontWeight: '800', fontSize: 15 },
});
