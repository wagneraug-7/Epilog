import type { MediaType } from '@/types/models';

export function tmdbPosterUrl(
  posterPath: string | null | undefined,
  size: 'w185' | 'w342' | 'w500' | 'original' = 'w342'
): string | null {
  if (!posterPath) return null;
  if (posterPath.startsWith('http://') || posterPath.startsWith('https://')) {
    return posterPath;
  }
  return `https://image.tmdb.org/t/p/${size}${posterPath.startsWith('/') ? '' : '/'}${posterPath}`;
}

export type TmdbStillSize = 'w300' | 'w780' | 'original';

export function tmdbStillUrl(
  stillPath: string | null | undefined,
  size: TmdbStillSize = 'w300'
): string | null {
  if (!stillPath) return null;
  if (stillPath.startsWith('http://') || stillPath.startsWith('https://')) {
    return stillPath;
  }
  return `https://image.tmdb.org/t/p/${size}${stillPath.startsWith('/') ? '' : '/'}${stillPath}`;
}

export type TmdbLogoSize = 'w45' | 'w92' | 'original';

export function tmdbLogoUrl(
  logoPath: string | null | undefined,
  size: TmdbLogoSize = 'w45'
): string | null {
  if (!logoPath) return null;
  if (logoPath.startsWith('http://') || logoPath.startsWith('https://')) {
    return logoPath;
  }
  return `https://image.tmdb.org/t/p/${size}${logoPath.startsWith('/') ? '' : '/'}${logoPath}`;
}

export function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function mediaTypeLabel(type: MediaType): string {
  return type === 'movie' ? 'Filme' : 'Série';
}

export function mediaTypePlural(type: MediaType): string {
  return type === 'movie' ? 'Filmes' : 'Séries';
}

export function formatPercent(value: number): string {
  return `${Math.round(value)}%`;
}

export function formatUserRating(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return value.toFixed(1).replace('.', ',');
}

export function formatWatchDuration(totalMinutes: number): string {
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) return '0 min';

  const minutes = Math.round(totalMinutes);
  if (minutes <= 0) return '0 min';
  if (minutes < 60) return `${minutes} min`;

  const totalHours = Math.floor(minutes / 60);
  if (totalHours < 24) {
    const rest = minutes % 60;
    return rest === 0 ? `${totalHours}h` : `${totalHours}h ${rest}min`;
  }

  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return hours === 0 ? `${days}d` : `${days}d ${hours}h`;
}

export function initials(title: string): string {
  const words = title
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return (words[0] ?? '').slice(0, 2).toUpperCase();
  return `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}`.toUpperCase();
}

export function normalizeTitle(title: string): string {
  return title.trim().replace(/\s+/g, ' ');
}

export function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}
