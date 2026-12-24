import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { useAuth } from '../../src/context/AuthContext';
import { authService } from '../../src/services/auth';
import { FaceProfileStatus, UserSession, NotificationItem } from '../../src/types';

export default function ProfileScreen() {
  const router = useRouter();
  const { user, logout, refreshUser } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [faceStatus, setFaceStatus] = useState<FaceProfileStatus | null>(null);
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [savingProfile, setSavingProfile] = useState(false);

  const loadExtras = useCallback(async () => {
    try {
      const [fp, sess, notifs] = await Promise.all([
        authService.getFaceProfile().catch(() => null),
        authService.getSessions().catch(() => [] as UserSession[]),
        authService.getNotifications().catch(() => [] as NotificationItem[]),
      ]);
      setFaceStatus(fp);
      setSessions(sess);
      setNotifications(notifs);
    } catch {
      // ignore
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadExtras();
    }, [loadExtras])
  );

  const handleSaveProfile = async () => {
    try {
      setSavingProfile(true);
      await authService.updateProfile({ name: name.trim(), phone: phone.trim() });
      await refreshUser();
      Alert.alert('Saved', 'Your profile details were updated.');
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleEnrollFace = () => {
    Alert.alert(
      'Biometric Consent',
      'Do you consent to storing a private reference selfie descriptor for optional attendance identity comparison? You can delete it anytime.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'I Consent & Capture',
          onPress: () =>
            router.push({
              pathname: '/checkin/camera',
              params: {
                purpose: 'face_enroll',
                locationName: 'Reference Face Enrollment',
              },
            }),
        },
      ]
    );
  };

  const handleDeleteFace = async () => {
    try {
      await authService.deleteFaceReference();
      Alert.alert('Deleted', 'Your biometric consent and reference face data have been deleted.');
      loadExtras();
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out of GeoAttend?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/(auth)/welcome');
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Employee Profile & Security</Text>

        {/* Profile Edit Card */}
        <View style={styles.card}>
          <Text style={styles.cardHeader}>Account Details</Text>
          <Text style={styles.subText}>{user?.email}</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Full Name"
            placeholderTextColor="#64748b"
          />
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            placeholder="Phone Number"
            placeholderTextColor="#64748b"
          />
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleSaveProfile}
            disabled={savingProfile}
          >
            <Text style={styles.primaryBtnText}>
              {savingProfile ? 'Saving...' : 'Update Profile'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Face Verification Consent & Enrollment Card */}
        <View style={styles.card}>
          <Text style={styles.cardHeader}>Face Verification (Optional)</Text>
          <Text style={styles.subText}>
            Status: {faceStatus?.has_reference_photo ? '✅ Enrolled (Consent Active)' : 'Not Enrolled'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
            <TouchableOpacity style={[styles.primaryBtn, { flex: 1 }]} onPress={handleEnrollFace}>
              <Text style={styles.primaryBtnText}>
                {faceStatus?.has_reference_photo ? 'Update Reference' : 'Enroll Reference Photo'}
              </Text>
            </TouchableOpacity>
            {faceStatus?.has_reference_photo && (
              <TouchableOpacity style={styles.dangerOutlineBtn} onPress={handleDeleteFace}>
                <Text style={styles.dangerText}>Revoke</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Notifications Card */}
        <View style={styles.card}>
          <Text style={styles.cardHeader}>Recent Notifications ({notifications.length})</Text>
          {notifications.slice(0, 5).map((n) => (
            <View key={n.id} style={styles.notifRow}>
              <Text style={styles.notifTitle}>{n.title}</Text>
              <Text style={styles.subText}>{n.message}</Text>
            </View>
          ))}
          {notifications.length === 0 && <Text style={styles.subText}>No notifications.</Text>}
        </View>

        {/* Active Sessions Card */}
        <View style={styles.card}>
          <Text style={styles.cardHeader}>Active Device Sessions ({sessions.filter((s) => !s.is_revoked).length})</Text>
          {sessions
            .filter((s) => !s.is_revoked)
            .slice(0, 5)
            .map((s) => (
              <View key={s.id} style={styles.sessionRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.notifTitle}>{s.device_name || s.device_platform || 'Device'}</Text>
                  <Text style={styles.subText}>{new Date(s.last_active_at).toLocaleString()}</Text>
                </View>
                <TouchableOpacity
                  onPress={async () => {
                    await authService.revokeSession(s.id);
                    loadExtras();
                  }}
                >
                  <Text style={styles.dangerText}>Revoke</Text>
                </TouchableOpacity>
              </View>
            ))}
        </View>

        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Text style={styles.logoutText}>Sign Out of GeoAttend</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F4F5FC' },
  container: { padding: 20, gap: 14 },
  title: { fontSize: 24, fontWeight: '800', color: '#14123A' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
    shadowColor: '#14123A',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: { color: '#14123A', fontSize: 15, fontWeight: '800' },
  subText: { color: '#64748B', fontSize: 12 },
  input: {
    backgroundColor: '#F4F5FC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    color: '#14123A',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  primaryBtn: {
    backgroundColor: '#4338CA',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  dangerOutlineBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#F43F5E',
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  dangerText: { color: '#E11D48', fontWeight: '700', fontSize: 12 },
  notifRow: { borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 8 },
  notifTitle: { color: '#14123A', fontSize: 13, fontWeight: '700' },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 8,
  },
  logoutButton: {
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  logoutText: { color: '#E11D48', fontWeight: '800', fontSize: 14 },
});
