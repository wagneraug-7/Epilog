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
  statusWatching: string;
  statusWatchingSoft: string;
  statusCompleted: string;
  statusCompletedSoft: string;
  statusPlanned: string;
  statusPlannedSoft: string;
  statusPaused: string;
  statusPausedSoft: string;
  statusDropped: string;
  statusDroppedSoft: string;
  statusRewatching: string;
  statusRewatchingSoft: string;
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
  background: '#0B0D10',
  surface: '#14171D',
  surfaceElevated: '#1C2029',
  surfaceMuted: '#1C2029',
  border: '#232834',
  borderStrong: '#323949',
  text: '#F4F6FA',
  textSecondary: '#9CA3AF',
  textMuted: '#6B7280',
  accent: '#8B5CF6',
  accentText: '#FFFFFF',
  accentSoft: 'rgba(139, 92, 246, 0.16)',
  statusWatching: '#38BDF8',
  statusWatchingSoft: 'rgba(56, 189, 248, 0.16)',
  statusCompleted: '#22C55E',
  statusCompletedSoft: 'rgba(34, 197, 94, 0.16)',
  statusPlanned: '#94A3B8',
  statusPlannedSoft: 'rgba(148, 163, 184, 0.16)',
  statusPaused: '#F59E0B',
  statusPausedSoft: 'rgba(245, 158, 11, 0.16)',
  statusDropped: '#EF4444',
  statusDroppedSoft: 'rgba(239, 68, 68, 0.16)',
  statusRewatching: '#2DD4BF',
  statusRewatchingSoft: 'rgba(45, 212, 191, 0.16)',
  star: '#A78BFA',
  starSoft: 'rgba(167, 139, 250, 0.16)',
  success: '#22C55E',
  successSoft: 'rgba(34, 197, 94, 0.16)',
  warning: '#F59E0B',
  warningSoft: 'rgba(245, 158, 11, 0.16)',
  danger: '#EF4444',
  dangerSoft: 'rgba(239, 68, 68, 0.16)',
  overlay: 'rgba(0, 0, 0, 0.68)',
  skeleton: '#1C2029',
  tabBar: '#0E1015',
  header: '#0B0D10',
};

const lightColors: ThemeColors = {
  background: '#F7F8FA',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#EEF0F4',
  border: '#E2E5EC',
  borderStrong: '#CBD2DE',
  text: '#101318',
  textSecondary: '#5B6472',
  textMuted: '#8A93A3',
  accent: '#7C3AED',
  accentText: '#FFFFFF',
  accentSoft: 'rgba(124, 58, 237, 0.10)',
  statusWatching: '#0284C7',
  statusWatchingSoft: 'rgba(2, 132, 199, 0.12)',
  statusCompleted: '#15803D',
  statusCompletedSoft: 'rgba(21, 128, 61, 0.12)',
  statusPlanned: '#64748B',
  statusPlannedSoft: 'rgba(100, 116, 139, 0.12)',
  statusPaused: '#B45309',
  statusPausedSoft: 'rgba(180, 83, 9, 0.12)',
  statusDropped: '#B91C1C',
  statusDroppedSoft: 'rgba(185, 28, 28, 0.12)',
  statusRewatching: '#0F766E',
  statusRewatchingSoft: 'rgba(15, 118, 110, 0.12)',
  star: '#7C3AED',
  starSoft: 'rgba(124, 58, 237, 0.10)',
  success: '#15803D',
  successSoft: 'rgba(21, 128, 61, 0.12)',
  warning: '#B45309',
  warningSoft: 'rgba(180, 83, 9, 0.12)',
  danger: '#B91C1C',
  dangerSoft: 'rgba(185, 28, 28, 0.10)',
  overlay: 'rgba(11, 13, 16, 0.45)',
  skeleton: '#E7EAF0',
  tabBar: '#FFFFFF',
  header: '#F7F8FA',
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
        return colors.statusWatching;
      case 'COMPLETED':
        return colors.statusCompleted;
      case 'PAUSED':
        return colors.statusPaused;
      case 'DROPPED':
        return colors.statusDropped;
      case 'REWATCHING':
        return colors.statusRewatching;
      case 'PLANNED':
      default:
        return colors.statusPlanned;
    }
  };
  const statusSoftColor = (status: LibraryStatus): string => {
    switch (status) {
      case 'WATCHING':
        return colors.statusWatchingSoft;
      case 'COMPLETED':
        return colors.statusCompletedSoft;
      case 'PAUSED':
        return colors.statusPausedSoft;
      case 'DROPPED':
        return colors.statusDroppedSoft;
      case 'REWATCHING':
        return colors.statusRewatchingSoft;
      case 'PLANNED':
      default:
        return colors.statusPlannedSoft;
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
