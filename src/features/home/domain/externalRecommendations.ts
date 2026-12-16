import type { MediaItemWithProgress, MediaType } from '@/types/models';
import type { TmdbSearchItem } from '@/services/tmdb/types';

export const EXTERNAL_RECOMMENDATION_MIN_RATING = 7.0;

export const EXTERNAL_RECOMMENDATION_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export const EXTERNAL_RECOMMENDATION_ROTATION_WINDOW = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ExternalRecommendationBase {
  item: MediaItemWithProgress;
  tmdbId: number;
  mediaType: MediaType;
  rating: number;
}

export interface ExternalRecommendationSlider {
  mediaType: MediaType;
  sourceTitle: string;
  items: TmdbSearchItem[];
}

export function isExternalRecommendationCandidate(
  item: MediaItemWithProgress
): boolean {
  return (
    item.status === 'COMPLETED' &&
    item.tmdbId !== null &&
    item.userRating !== null &&
    item.userRating >= EXTERNAL_RECOMMENDATION_MIN_RATING
  );
}

function compareCandidates(
  a: ExternalRecommendationBase,
  b: ExternalRecommendationBase
): number {
  if (b.rating !== a.rating) return b.rating - a.rating;
  const dateA = a.item.lastWatchedAt ?? a.item.completedAt ?? a.item.lastActivityAt;
  const dateB = b.item.lastWatchedAt ?? b.item.completedAt ?? b.item.lastActivityAt;
  const byDate = dateB.localeCompare(dateA);
  return byDate !== 0 ? byDate : a.item.id - b.item.id;
}

export function listExternalRecommendationCandidates(
  items: readonly MediaItemWithProgress[],
  mediaType: MediaType
): ExternalRecommendationBase[] {
  const candidates: ExternalRecommendationBase[] = [];
  for (const item of items) {
    if (item.mediaType !== mediaType) continue;
    if (!isExternalRecommendationCandidate(item)) continue;
    candidates.push({
      item,
      tmdbId: item.tmdbId as number,
      mediaType,
      rating: item.userRating as number,
    });
  }
  return candidates.sort(compareCandidates);
}

export function dailyRotationSeed(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / DAY_MS);
}

export function selectExternalRecommendationSource(
  items: readonly MediaItemWithProgress[],
  mediaType: MediaType,
  rotationSeed: number
): ExternalRecommendationBase | null {
  const candidates = listExternalRecommendationCandidates(items, mediaType);
  if (candidates.length === 0) return null;

  const window = candidates.slice(0, EXTERNAL_RECOMMENDATION_ROTATION_WINDOW);
  const normalizedSeed = Math.trunc(rotationSeed);
  const index =
    ((normalizedSeed % window.length) + window.length) % window.length;
  return window[index] ?? null;
}

export function collectLibraryTmdbIds(
  items: readonly MediaItemWithProgress[]
): Set<number> {
  const ids = new Set<number>();
  for (const item of items) {
    if (item.tmdbId !== null) ids.add(item.tmdbId);
  }
  return ids;
}

export function filterUnsavedRecommendations(
  recommendations: readonly TmdbSearchItem[],
  ownedTmdbIds: ReadonlySet<number>
): TmdbSearchItem[] {
  const seen = new Set<number>();
  const filtered: TmdbSearchItem[] = [];
  for (const recommendation of recommendations) {
    if (ownedTmdbIds.has(recommendation.tmdbId)) continue;
    if (seen.has(recommendation.tmdbId)) continue;
    seen.add(recommendation.tmdbId);
    filtered.push(recommendation);
  }
  return filtered;
}

export function isExternalRecommendationCacheFresh(
  updatedAt: string,
  nowMs: number,
  ttlMs: number = EXTERNAL_RECOMMENDATION_CACHE_TTL_MS
): boolean {
  const timestamp = Date.parse(updatedAt);
  if (!Number.isFinite(timestamp)) return false;
  const age = nowMs - timestamp;
  return age >= 0 && age < ttlMs;
}

export function sanitizeExternalRecommendations(value: unknown): TmdbSearchItem[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<number>();
  const items: TmdbSearchItem[] = [];

  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) continue;
    const record = entry as Record<string, unknown>;
    const tmdbId = record.tmdbId;
    const mediaType = record.mediaType;
    const title = typeof record.title === 'string' ? record.title.trim() : '';
    if (
      typeof tmdbId !== 'number' ||
      !Number.isInteger(tmdbId) ||
      tmdbId <= 0 ||
      (mediaType !== 'movie' && mediaType !== 'series') ||
      !title ||
      seen.has(tmdbId)
    ) {
      continue;
    }

    seen.add(tmdbId);
    items.push({
      tmdbId,
      mediaType,
      title,
      originalTitle:
        typeof record.originalTitle === 'string' ? record.originalTitle : null,
      overview: typeof record.overview === 'string' ? record.overview : null,
      posterPath: typeof record.posterPath === 'string' ? record.posterPath : null,
      releaseYear:
        typeof record.releaseYear === 'number' && Number.isFinite(record.releaseYear)
          ? record.releaseYear
          : null,
      popularity:
        typeof record.popularity === 'number' && Number.isFinite(record.popularity)
          ? record.popularity
          : 0,
    });
  }

  return items;
}
