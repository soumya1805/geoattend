import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Mail, Lock, Eye, EyeOff, ArrowRight, ShieldCheck, AlertCircle, Building2, X } from 'lucide-react-native';
import { Modal } from 'react-native';
import { useAuth } from '../../src/context/AuthContext';
import { secureStorage } from '../../src/services/storage';
import { STORAGE_KEYS, DEFAULT_API_URL } from '../../src/constants/config';
import { IsometricCitySvg } from '../../src/components/Illustrations';

export default function LoginScreen() {
  const router = useRouter();
  const { login, registerCompany } = useAuth();

  const [loginMode, setLoginMode] = useState<'EMPLOYEE' | 'ADMIN'>('EMPLOYEE');
  const [showCompanySignup, setShowCompanySignup] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [adminName, setAdminName] = useState('');
  const [companyEmail, setCompanyEmail] = useState('');
  const [companyPass, setCompanyPass] = useState('');
  const [companyConfirm, setCompanyConfirm] = useState('');
  const [companyLoading, setCompanyLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrl, setServerUrl] = useState(DEFAULT_API_URL);

  const validate = (): boolean => {
    setErrorMessage(null);
    if (!email.trim()) {
      setErrorMessage('Please enter your work email address');
      return false;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setErrorMessage('Please provide a valid email address (e.g. name@company.com)');
      return false;
    }
    if (!password) {
      setErrorMessage('Please enter your account password');
      return false;
    }
    return true;
  };

  const handleLogin = async () => {
    if (!validate()) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res: any = await login(email.trim().toLowerCase(), password);
      const role = res?.user?.role;
      if (loginMode === 'ADMIN' && role !== 'ADMIN') {
        setErrorMessage('This account does not have Super Admin privileges.');
        return;
      }
      if (role === 'ADMIN') {
        router.replace('/(admin)' as any);
      } else {
        router.replace('/(tabs)');
      }
    } catch (error: any) {
      setErrorMessage(error?.message || 'Unable to sign in. Please check your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveServerUrl = async () => {
    const cleaned = serverUrl.trim().replace(/\/+$/, '');
    if (!cleaned.startsWith('http://') && !cleaned.startsWith('https://')) {
      Alert.alert('Invalid URL', 'Server URL must start with http:// or https://');
      return;
    }
    await secureStorage.setItem(STORAGE_KEYS.API_URL_OVERRIDE, cleaned);
    setServerUrl(cleaned);
    setShowServerConfig(false);
    Alert.alert('Saved', `Server URL updated to ${cleaned}`);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Deep Navy Hero with Isometric City */}
          <View style={styles.hero}>
            <IsometricCitySvg width={270} height={165} />
            <Text style={styles.brandTitle}>GeoAttend</Text>
            <Text style={styles.brandTagline}>Right place. Right person. Right time.</Text>
          </View>

          {/* White Bottom Sheet */}
          <View style={styles.sheet}>
            <View style={styles.modeSwitchRow}>
              <TouchableOpacity
                style={[styles.modeTab, loginMode === 'EMPLOYEE' && styles.modeTabActive]}
                onPress={() => setLoginMode('EMPLOYEE')}
              >
                <Text style={[styles.modeTabText, loginMode === 'EMPLOYEE' && styles.modeTabTextActive]}>
                  Employee Login
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modeTab, loginMode === 'ADMIN' && styles.modeTabActive]}
                onPress={() => setLoginMode('ADMIN')}
              >
                <Text style={[styles.modeTabText, loginMode === 'ADMIN' && styles.modeTabTextActive]}>
                  Super Admin Login
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.welcomeTitle}>
              {loginMode === 'ADMIN' ? 'Super Admin Portal' : 'Welcome back'}
            </Text>

            {errorMessage && (
              <View style={styles.errorBox}>
                <AlertCircle size={18} color="#DC2626" />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            )}

            <Text style={styles.label}>Work email</Text>
            <View style={styles.inputRow}>
              <Mail size={18} color="#4338CA" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="you@company.com"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>

            <Text style={styles.label}>Password</Text>
            <View style={styles.inputRow}>
              <Lock size={18} color="#4338CA" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="Your password"
                placeholderTextColor="#94A3B8"
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                {showPassword ? <EyeOff size={18} color="#64748B" /> : <Eye size={18} color="#64748B" />}
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.signInBtn, isLoading && styles.signInBtnDisabled]}
              onPress={handleLogin}
              disabled={isLoading}
              activeOpacity={0.85}
            >
              {isLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <View style={styles.signInInner}>
                  <Text style={styles.signInText}>Sign in</Text>
                  <ArrowRight size={18} color="#FFFFFF" />
                </View>
              )}
            </TouchableOpacity>

            <View style={styles.linksRow}>
              <TouchableOpacity onPress={() => router.push('/(auth)/forgot-password')}>
                <Text style={styles.linkText}>Forgot password?</Text>
              </TouchableOpacity>
              {loginMode === 'ADMIN' ? (
                <TouchableOpacity onPress={() => setShowCompanySignup(true)}>
                  <Text style={styles.linkText}>Register Company (Free)</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity onPress={() => router.push('/(auth)/register')}>
                  <Text style={styles.linkText}>Create account</Text>
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              onPress={() => setShowServerConfig(!showServerConfig)}
              style={styles.serverToggle}
            >
              <Text style={styles.serverToggleText}>
                {showServerConfig ? 'Hide server settings' : 'Configure Backend Server URL'}
              </Text>
            </TouchableOpacity>

            {showServerConfig && (
              <View style={styles.serverBox}>
                <TextInput
                  style={styles.serverInput}
                  value={serverUrl}
                  onChangeText={setServerUrl}
                  autoCapitalize="none"
                  placeholder="https://geoattend-api-fa56.onrender.com"
                />
                <TouchableOpacity style={styles.saveServerBtn} onPress={handleSaveServerUrl}>
                  <Text style={styles.saveServerText}>Save</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.footerBadge}>
              <ShieldCheck size={15} color="#059669" />
              <Text style={styles.footerText}>Protected by GPS and selfie verification</Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={showCompanySignup} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Building2 size={20} color="#4338CA" />
                <Text style={styles.modalTitle}>Register Company (Free)</Text>
              </View>
              <TouchableOpacity onPress={() => setShowCompanySignup(false)}>
                <X size={20} color="#14123A" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>
              Create your Super Admin account for free and start adding employees & geofences.
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Company Name (e.g. Acme Services)"
              value={companyName}
              onChangeText={setCompanyName}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Your Full Name (Super Admin)"
              value={adminName}
              onChangeText={setAdminName}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Work Email"
              autoCapitalize="none"
              keyboardType="email-address"
              value={companyEmail}
              onChangeText={setCompanyEmail}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Password (min 8 chars)"
              secureTextEntry
              value={companyPass}
              onChangeText={setCompanyPass}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Confirm Password"
              secureTextEntry
              value={companyConfirm}
              onChangeText={setCompanyConfirm}
            />
            <TouchableOpacity
              style={styles.modalSubmitBtn}
              disabled={companyLoading}
              onPress={async () => {
                if (!companyName.trim() || !adminName.trim() || !companyEmail.trim() || companyPass.length < 8) {
                  Alert.alert('Invalid Details', 'Please fill company name, full name, email, and 8+ char password.');
                  return;
                }
                if (companyPass !== companyConfirm) {
                  Alert.alert('Password Mismatch', 'Passwords do not match.');
                  return;
                }
                try {
                  setCompanyLoading(true);
                  await registerCompany({
                    company_name: companyName.trim(),
                    name: adminName.trim(),
                    email: companyEmail.trim().toLowerCase(),
                    password: companyPass,
                    confirm_password: companyConfirm,
                  });
                  setShowCompanySignup(false);
                  router.replace('/(admin)' as any);
                } catch (err: any) {
                  Alert.alert('Registration Failed', err?.message || 'Could not register company.');
                } finally {
                  setCompanyLoading(false);
                }
              }}
            >
              {companyLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.modalSubmitText}>Create Free Super Admin Account</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#14123A' },
  scrollContent: { flexGrow: 1, backgroundColor: '#14123A' },
  hero: {
    alignItems: 'center',
    paddingTop: 18,
    paddingBottom: 24,
    paddingHorizontal: 20,
    backgroundColor: '#14123A',
  },
  brandTitle: { fontSize: 30, fontWeight: '800', color: '#FFFFFF', marginTop: 4, letterSpacing: -0.5 },
  brandTagline: { fontSize: 13, color: '#CBD5E1', marginTop: 4 },
  sheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 24,
  },
  welcomeTitle: { fontSize: 22, fontWeight: '800', color: '#14123A', marginBottom: 18 },
  modeSwitchRow: {
    flexDirection: 'row',
    backgroundColor: '#F4F5FC',
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
  },
  modeTab: { flex: 1, paddingVertical: 10, borderRadius: 11, alignItems: 'center' },
  modeTabActive: { backgroundColor: '#4338CA' },
  modeTabText: { fontSize: 12, fontWeight: '700', color: '#64748B' },
  modeTabTextActive: { color: '#FFFFFF' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: '#14123A' },
  modalSub: { fontSize: 12, color: '#64748B', marginBottom: 2 },
  modalInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#14123A',
    backgroundColor: '#F8FAFC',
  },
  modalSubmitBtn: {
    backgroundColor: '#4338CA',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  modalSubmitText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  errorText: { color: '#DC2626', fontSize: 12, flex: 1 },
  label: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6, marginTop: 8 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4F5FC',
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 48,
    marginBottom: 8,
  },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, fontSize: 14, color: '#14123A', paddingVertical: 10 },
  eyeBtn: { padding: 6 },
  signInBtn: {
    backgroundColor: '#4338CA',
    borderRadius: 16,
    minHeight: 52,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
  },
  signInBtnDisabled: { opacity: 0.7 },
  signInInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  signInText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  linksRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  linkText: { fontSize: 12, fontWeight: '600', color: '#4338CA' },
  serverToggle: { alignItems: 'center', marginTop: 14 },
  serverToggleText: { fontSize: 11, color: '#94A3B8' },
  serverBox: { flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center' },
  serverInput: {
    flex: 1,
    backgroundColor: '#F4F5FC',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    color: '#14123A',
  },
  saveServerBtn: { backgroundColor: '#14123A', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10 },
  saveServerText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  footerBadge: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 28 },
  footerText: { fontSize: 11, color: '#64748B' },
});
