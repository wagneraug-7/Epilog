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
  background: '#0E1014',
  surface: '#161A20',
  surfaceElevated: '#1C212A',
  surfaceMuted: '#232933',
  border: '#2A303B',
  borderStrong: '#3B4350',
  text: '#F3F5F8',
  textSecondary: '#C2C9D4',
  textMuted: '#8C95A3',
  accent: '#E7B45C',
  accentText: '#1B1408',
  accentSoft: 'rgba(231, 180, 92, 0.16)',
  success: '#68C99C',
  successSoft: 'rgba(104, 201, 156, 0.16)',
  warning: '#F0A55B',
  warningSoft: 'rgba(240, 165, 91, 0.16)',
  danger: '#F17878',
  dangerSoft: 'rgba(241, 120, 120, 0.16)',
  overlay: 'rgba(0, 0, 0, 0.62)',
  skeleton: '#242A34',
  tabBar: '#11141A',
  header: '#0E1014',
};

const lightColors: ThemeColors = {
  background: '#F6F5F2',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#ECEAE4',
  border: '#E0DDD6',
  borderStrong: '#C7C2B8',
  text: '#15171C',
  textSecondary: '#494F59',
  textMuted: '#767D89',
  accent: '#8A5B14',
  accentText: '#FFFFFF',
  accentSoft: 'rgba(138, 91, 20, 0.12)',
  success: '#1E7A52',
  successSoft: 'rgba(30, 122, 82, 0.12)',
  warning: '#9A5B12',
  warningSoft: 'rgba(154, 91, 18, 0.12)',
  danger: '#B3261E',
  dangerSoft: 'rgba(179, 38, 30, 0.10)',
  overlay: 'rgba(15, 17, 21, 0.45)',
  skeleton: '#E7E4DE',
  tabBar: '#FFFFFF',
  header: '#F6F5F2',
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
