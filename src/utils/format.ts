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
