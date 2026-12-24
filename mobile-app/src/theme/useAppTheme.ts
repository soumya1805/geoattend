import { useColorScheme } from 'react-native';

export function useAppTheme() {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';

  return {
    isDark,
    bg: isDark ? '#0B1020' : '#F4F7FB',
    card: isDark ? '#141B2F' : '#FFFFFF',
    border: isDark ? '#243049' : '#E2E8F0',
    text: isDark ? '#F1F5F9' : '#0F172A',
    muted: isDark ? '#94A3B8' : '#475569',
    primaryGradient: ['#4F46E5', '#2563EB'] as const,
    success: '#10B981',
    warning: '#F59E0B',
    danger: '#F43F5E',
  };
}
