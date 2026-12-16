import type { SqlExecutor } from '@/database/executor';
import {
  getExternalRecommendationsEntry,
  saveExternalRecommendations,
  type ExternalRecommendationMediaType,
} from '@/database/repositories/recommendationsRepository';
import type { TmdbClient } from '@/services/tmdb/client';
import type { TmdbSearchItem } from '@/services/tmdb/types';
import type { MediaItemWithProgress, MediaType } from '@/types/models';
import {
  collectLibraryTmdbIds,
  filterUnsavedRecommendations,
  isExternalRecommendationCacheFresh,
  sanitizeExternalRecommendations,
  selectExternalRecommendationSource,
  type ExternalRecommendationSlider,
} from './domain/externalRecommendations';

export interface LoadExternalRecommendationSliderOptions {
  db: SqlExecutor;
  client: TmdbClient;
  items: readonly MediaItemWithProgress[];
  mediaType: MediaType;
  rotationSeed: number;
  nowMs: number;
}

export interface ExternalRecommendationSourceInput {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
}

export interface LoadRecommendationsForSourceOptions {
  db: SqlExecutor;
  client: TmdbClient;
  source: ExternalRecommendationSourceInput;
  nowMs: number;
}

function cacheMediaType(mediaType: MediaType): ExternalRecommendationMediaType {
  return mediaType === 'series' ? 'tv' : 'movie';
}

export async function loadExternalRecommendationsForSource({
  db,
  client,
  source,
  nowMs,
}: LoadRecommendationsForSourceOptions): Promise<TmdbSearchItem[]> {
  const cacheType = cacheMediaType(source.mediaType);
  let cached: TmdbSearchItem[] = [];
  let cacheFresh = false;

  try {
    const entry = await getExternalRecommendationsEntry<unknown>(
      db,
      cacheType,
      source.title
    );
    if (entry) {
      cached = sanitizeExternalRecommendations(entry.payload);
      cacheFresh = isExternalRecommendationCacheFresh(entry.updatedAt, nowMs);
    }
  } catch {
  }

  if (cacheFresh) return cached;

  let hasAccess = false;
  try {
    hasAccess = await client.hasTmdbAccess();
  } catch {
    hasAccess = false;
  }

  if (!hasAccess) return cached;

  try {
    const fetched = await client.getRecommendations(source.tmdbId, source.mediaType);
    const recommendations = sanitizeExternalRecommendations(fetched);
    try {
      await saveExternalRecommendations(
        db,
        cacheType,
        source.title,
        recommendations
      );
    } catch {
    }
    return recommendations;
  } catch {
    return cached;
  }
}

export async function loadExternalRecommendationSlider({
  db,
  client,
  items,
  mediaType,
  rotationSeed,
  nowMs,
}: LoadExternalRecommendationSliderOptions): Promise<ExternalRecommendationSlider | null> {
  const source = selectExternalRecommendationSource(items, mediaType, rotationSeed);
  if (!source) return null;

  const recommendations = await loadExternalRecommendationsForSource({
    db,
    client,
    source: {
      tmdbId: source.tmdbId,
      mediaType: source.mediaType,
      title: source.item.title,
    },
    nowMs,
  });

  const filtered = filterUnsavedRecommendations(
    recommendations,
    collectLibraryTmdbIds(items)
  );
  if (filtered.length === 0) return null;

  return {
    mediaType,
    sourceTitle: source.item.title,
    items: filtered,
  };
}
