import { Platform } from 'react-native';

// Support EXPO_PUBLIC_API_URL environment variable for production/preview/APK builds,
// with local development fallbacks (Android emulator loopback 10.0.2.2:8008).
export const DEFAULT_API_URL =
  (process.env.EXPO_PUBLIC_API_URL || '').trim() ||
  Platform.select({
    android: 'http://10.0.2.2:8008',
    ios: 'http://localhost:8008',
    default: 'http://localhost:8008',
  }) ||
  'http://localhost:8008';

export const STORAGE_KEYS = {
  AUTH_TOKEN: 'geoattend_auth_token',
  REFRESH_TOKEN: 'geoattend_refresh_token',
  USER_DATA: 'geoattend_user_data',
  API_URL_OVERRIDE: 'geoattend_api_url_override',
  TRACKING_ENABLED: 'geoattend_tracking_enabled',
};
