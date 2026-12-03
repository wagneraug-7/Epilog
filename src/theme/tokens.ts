import type { LibraryStatus } from '@/types/models';

export type ThemeMode = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  star: string;
  starSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  overlay: string;
  skeleton: string;
  tabBar: string;
  header: string;
}

const darkColors: ThemeColors = {
  background: '#032225',
  surface: '#073136',
  surfaceElevated: '#0B3F46',
  surfaceMuted: '#0B3F46',
  border: '#114E56',
  borderStrong: '#1A6570',
  text: '#F1F5F9',
  textSecondary: '#94B4B8',
  textMuted: '#6F9296',
  accent: '#2DD4BF',
  accentText: '#032225',
  accentSoft: 'rgba(45, 212, 191, 0.16)',
  star: '#2DD4BF',
  starSoft: 'rgba(45, 212, 191, 0.16)',
  success: '#34D399',
  successSoft: 'rgba(52, 211, 153, 0.16)',
  warning: '#FB923C',
  warningSoft: 'rgba(251, 146, 60, 0.16)',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.16)',
  overlay: 'rgba(0, 0, 0, 0.66)',
  skeleton: '#0B3F46',
  tabBar: '#052B2F',
  header: '#032225',
};

const lightColors: ThemeColors = {
  background: '#F2F7F6',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#E3EFEE',
  border: '#CBE0DE',
  borderStrong: '#A7C9C6',
  text: '#08282B',
  textSecondary: '#2F5A5D',
  textMuted: '#5E8386',
  accent: '#0F766E',
  accentText: '#FFFFFF',
  accentSoft: 'rgba(15, 118, 110, 0.12)',
  star: '#0F766E',
  starSoft: 'rgba(15, 118, 110, 0.12)',
  success: '#15805C',
  successSoft: 'rgba(21, 128, 92, 0.12)',
  warning: '#C2410C',
  warningSoft: 'rgba(194, 65, 12, 0.12)',
  danger: '#B3261E',
  dangerSoft: 'rgba(179, 38, 30, 0.10)',
  overlay: 'rgba(3, 34, 37, 0.45)',
  skeleton: '#DCEAE8',
  tabBar: '#FFFFFF',
  header: '#F2F7F6',
};

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  round: 999,
} as const;

export const fontSize = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 17,
  xl: 20,
  xxl: 24,
  display: 30,
} as const;

export const fontWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export const POSTER_WIDTH = 108;
export const POSTER_HEIGHT = 162;

export interface AppTheme {
  mode: ResolvedTheme;
  colors: ThemeColors;
  spacing: typeof spacing;
  radius: typeof radius;
  fontSize: typeof fontSize;
  fontWeight: typeof fontWeight;
  statusColor: (status: LibraryStatus) => string;
  statusSoftColor: (status: LibraryStatus) => string;
}

export function createTheme(mode: ResolvedTheme): AppTheme {
  const colors = mode === 'dark' ? darkColors : lightColors;
  const statusColor = (status: LibraryStatus): string => {
    switch (status) {
      case 'WATCHING':
        return colors.accent;
      case 'COMPLETED':
        return colors.success;
      case 'PAUSED':
        return colors.warning;
      case 'DROPPED':
        return colors.danger;
      case 'PLANNED':
      default:
        return colors.textMuted;
    }
  };
  const statusSoftColor = (status: LibraryStatus): string => {
    switch (status) {
      case 'WATCHING':
        return colors.accentSoft;
      case 'COMPLETED':
        return colors.successSoft;
      case 'PAUSED':
        return colors.warningSoft;
      case 'DROPPED':
        return colors.dangerSoft;
      case 'PLANNED':
      default:
        return colors.surfaceMuted;
    }
  };

  return {
    mode,
    colors,
    spacing,
    radius,
    fontSize,
    fontWeight,
    statusColor,
    statusSoftColor,
  };
}
