import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ShieldCheck, Camera, Lock } from 'lucide-react-native';
import { IsometricCitySvg } from '../../src/components/Illustrations';

export default function WelcomeScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Isometric City Hero */}
        <View style={styles.brandContainer}>
          <IsometricCitySvg width={250} height={155} />
          <Text style={styles.title}>GeoAttend</Text>
          <Text style={styles.subtitle}>Right place. Right person. Right time.</Text>
        </View>

        {/* Feature Highlights (no emojis) */}
        <View style={styles.card}>
          <View style={styles.featureRow}>
            <View style={styles.iconTile}>
              <ShieldCheck size={20} color="#34D399" />
            </View>
            <View style={styles.featureTextContainer}>
              <Text style={styles.featureTitle}>Geofence Precision</Text>
              <Text style={styles.featureDesc}>
                Validate your arrival within authorized office and field boundaries.
              </Text>
            </View>
          </View>

          <View style={styles.featureRow}>
            <View style={styles.iconTile}>
              <Camera size={20} color="#818CF8" />
            </View>
            <View style={styles.featureTextContainer}>
              <Text style={styles.featureTitle}>Instant Photo Verification</Text>
              <Text style={styles.featureDesc}>
                Live selfie verification ensures authentic check-ins every shift.
              </Text>
            </View>
          </View>

          <View style={styles.featureRow}>
            <View style={styles.iconTile}>
              <Lock size={20} color="#FBBF24" />
            </View>
            <View style={styles.featureTextContainer}>
              <Text style={styles.featureTitle}>Privacy First</Text>
              <Text style={styles.featureDesc}>
                Location is shared only for authorized attendance and active shifts.
              </Text>
            </View>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => router.push('/(auth)/login')}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryButtonText}>Sign In to Account</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => router.push('/(auth)/register')}
            activeOpacity={0.85}
          >
            <Text style={styles.secondaryButtonText}>Register as New Employee</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.footerText}>Version 2.0.0 • Enterprise Attendance Platform</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#14123A' },
  container: { padding: 24, flexGrow: 1, justifyContent: 'space-between' },
  brandContainer: { alignItems: 'center', marginTop: 10, marginBottom: 20 },
  title: { fontSize: 30, fontWeight: '800', color: '#FFFFFF', marginTop: 6, letterSpacing: -0.5 },
  subtitle: { fontSize: 13, color: '#CBD5E1', marginTop: 4, textAlign: 'center' },
  card: {
    backgroundColor: '#1E1B4B',
    borderRadius: 22,
    padding: 20,
    gap: 16,
    borderWidth: 1,
    borderColor: '#312E81',
    marginBottom: 20,
  },
  featureRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  iconTile: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#14123A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureTextContainer: { flex: 1 },
  featureTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', marginBottom: 2 },
  featureDesc: { color: '#CBD5E1', fontSize: 12, lineHeight: 17 },
  buttonContainer: { gap: 12, marginBottom: 14 },
  primaryButton: {
    backgroundColor: '#4338CA',
    borderRadius: 16,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  secondaryButton: {
    backgroundColor: 'transparent',
    borderRadius: 16,
    minHeight: 52,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  footerText: { color: '#94A3B8', fontSize: 11, textAlign: 'center' },
});
