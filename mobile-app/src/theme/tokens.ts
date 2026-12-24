import { useColorScheme } from 'react-native';

export const MOBILE_WARM_TOKENS = {
  light: {
    bg: '#FBF8F4',
    card: '#FFFFFF',
    border: '#EFE8DF',
    text: '#2B2623',
    muted: '#7A6F68',
    activeBg: '#FDE8E0',
    activeText: '#D9593D',
    primary: '#E8684A',
    status: {
      green: { bg: '#DDF3E4', text: '#1F7A45' },
      amber: { bg: '#FCEFC7', text: '#8A5A00' },
      red: { bg: '#FBDDDD', text: '#A12D2D' },
      blue: { bg: '#DCEBFB', text: '#1F5FA8' },
      purple: { bg: '#E9E1FA', text: '#5B3FA6' },
    },
  },
  dark: {
    bg: '#1A1614',
    card: '#252019',
    border: '#3A322B',
    text: '#F6EFE8',
    muted: '#B5A89C',
    activeBg: 'rgba(232, 104, 74, 0.2)',
    activeText: '#FF9A82',
    primary: '#E8684A',
    status: {
      green: { bg: 'rgba(31, 122, 69, 0.28)', text: '#86EFAC' },
      amber: { bg: 'rgba(138, 90, 0, 0.30)', text: '#FDE68A' },
      red: { bg: 'rgba(161, 45, 45, 0.30)', text: '#FCA5A5' },
      blue: { bg: 'rgba(31, 95, 168, 0.30)', text: '#93C5FD' },
      purple: { bg: 'rgba(91, 63, 166, 0.30)', text: '#C4B5FD' },
    },
  },
} as const;

export function useWarmTheme() {
  const scheme = useColorScheme();
  return scheme === 'dark' ? MOBILE_WARM_TOKENS.dark : MOBILE_WARM_TOKENS.light;
}
