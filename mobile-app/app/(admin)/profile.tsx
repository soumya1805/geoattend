import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ShieldCheck,
  Mail,
  Building2,
  BellRing,
  LogOut,
  CheckCircle2,
  Smartphone,
} from 'lucide-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { apiRequest } from '../../src/services/api';
import { NotificationItem } from '../../src/types';

export default function AdminProfileScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const loadAlertCount = useCallback(async () => {
    try {
      const data = await apiRequest<NotificationItem[]>('/notifications');
      setUnreadAlerts((data || []).filter((n: NotificationItem) => !n.is_read).length);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadAlertCount();
  }, [loadAlertCount]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadAlertCount();
    setRefreshing(false);
  };

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out from Super Admin?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#4338CA" />}
      >
        <LinearGradient colors={['#14123A', '#4338CA']} style={styles.heroCard}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>
              {(user?.name || 'SA')
                .split(' ')
                .map((p: string) => p[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </Text>
          </View>
          <Text style={styles.heroName}>{user?.name || 'Super Admin'}</Text>
          <View style={styles.rolePill}>
            <ShieldCheck size={14} color="#34D399" />
            <Text style={styles.roleText}>SUPER ADMIN PORTAL</Text>
          </View>
        </LinearGradient>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Account Details</Text>
          <View style={styles.infoRow}>
            <View style={styles.iconBox}>
              <Mail size={18} color="#4338CA" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.infoLabel}>Email Address</Text>
              <Text style={styles.infoValue}>{user?.email || '—'}</Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <View style={styles.iconBox}>
              <Building2 size={18} color="#4338CA" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.infoLabel}>Department / Role</Text>
              <Text style={styles.infoValue}>
                {user?.department || 'Administration'} · {user?.role || 'ADMIN'}
              </Text>
            </View>
          </View>

          <View style={[styles.infoRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
            <View style={styles.iconBox}>
              <BellRing size={18} color="#D97706" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.infoLabel}>Geofence Exit Alerts</Text>
              <Text style={styles.infoValue}>
                {unreadAlerts > 0 ? `${unreadAlerts} unread alert(s)` : 'All caught up'}
              </Text>
            </View>
            <CheckCircle2 size={18} color="#10B981" />
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.statusRow}>
            <Smartphone size={18} color="#4338CA" />
            <Text style={styles.statusText}>GeoAttend Mobile Super Admin v2.0</Text>
          </View>
          <Text style={styles.statusSub}>
            Full parity with the web dashboard: Overview, Live Map, Attendance, Field Visits, Analytics, Locations, Employees, Leaves, and Audit Logs.
          </Text>
        </View>

        <TouchableOpacity style={styles.signOutBtn} onPress={handleSignOut} activeOpacity={0.85}>
          <LogOut size={18} color="#FFFFFF" />
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F4F5FC' },
  container: { padding: 16, paddingBottom: 32, gap: 16 },
  heroCard: {
    borderRadius: 22,
    padding: 24,
    alignItems: 'center',
  },
  avatarCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.35)',
    marginBottom: 12,
  },
  avatarText: { fontSize: 24, fontWeight: '800', color: '#FFFFFF' },
  heroName: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(16,185,129,0.16)',
  },
  roleText: { fontSize: 11, fontWeight: '800', color: '#34D399', letterSpacing: 0.6 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#14123A', marginBottom: 12 },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoLabel: { fontSize: 11, fontWeight: '600', color: '#64748B' },
  infoValue: { fontSize: 14, fontWeight: '700', color: '#14123A', marginTop: 1 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  statusText: { fontSize: 14, fontWeight: '700', color: '#14123A' },
  statusSub: { fontSize: 12, color: '#64748B', lineHeight: 18 },
  signOutBtn: {
    backgroundColor: '#E11D48',
    borderRadius: 16,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  signOutText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
