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

function cacheMediaType(mediaType: MediaType): ExternalRecommendationMediaType {
  return mediaType === 'series' ? 'tv' : 'movie';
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

  const cacheType = cacheMediaType(mediaType);
  let cached: TmdbSearchItem[] = [];
  let cacheFresh = false;

  try {
    const entry = await getExternalRecommendationsEntry<unknown>(
      db,
      cacheType,
      source.item.title
    );
    if (entry) {
      cached = sanitizeExternalRecommendations(entry.payload);
      cacheFresh = isExternalRecommendationCacheFresh(entry.updatedAt, nowMs);
    }
  } catch {
  }

  let recommendations: TmdbSearchItem[] = cacheFresh ? cached : [];

  if (!cacheFresh) {
    let hasAccess = false;
    try {
      hasAccess = await client.hasTmdbAccess();
    } catch {
      hasAccess = false;
    }

    if (hasAccess) {
      try {
        const fetched = await client.getRecommendations(source.tmdbId, mediaType);
        recommendations = sanitizeExternalRecommendations(fetched);
        try {
          await saveExternalRecommendations(
            db,
            cacheType,
            source.item.title,
            recommendations
          );
        } catch {
        }
      } catch {
        recommendations = cached;
      }
    } else {
      recommendations = cached;
    }
  }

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
