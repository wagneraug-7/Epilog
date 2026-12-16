import type { MediaItemWithProgress, MediaType } from '@/types/models';
import type { TmdbSearchItem } from '@/services/tmdb/types';
import { isExternalRecommendationCandidate } from '@/features/home/domain/externalRecommendations';

export const RECOMMENDATION_SOURCE_LIMIT = 6;

export const RECOMMENDATION_PAGE_SIZE = 12;

export interface RecommendationSource {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  rating: number;
}

export interface RecommendationFeedEntry {
  item: TmdbSearchItem;
  sourceTitle: string;
  sourceTmdbId: number;
  sourceMediaType: MediaType;
  sourceRating: number;
}

export type RecommendationTypeFilter = 'all' | MediaType;

export function recommendationSourceKey(source: {
  tmdbId: number;
  mediaType: MediaType;
}): string {
  return `${source.mediaType}:${source.tmdbId}`;
}

export function recommendationEntryKey(entry: {
  item: { tmdbId: number; mediaType: MediaType };
}): string {
  return recommendationSourceKey(entry.item);
}

export function listRecommendationSources(
  items: readonly MediaItemWithProgress[],
  limit: number = RECOMMENDATION_SOURCE_LIMIT
): RecommendationSource[] {
  const sources: RecommendationSource[] = [];
  for (const item of items) {
    if (!isExternalRecommendationCandidate(item)) continue;
    sources.push({
      tmdbId: item.tmdbId as number,
      mediaType: item.mediaType,
      title: item.title,
      rating: item.userRating as number,
    });
  }

  return sources
    .sort((a, b) => {
      if (b.rating !== a.rating) return b.rating - a.rating;
      return a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' });
    })
    .slice(0, Math.max(0, limit));
}

export function buildRecommendationFeed(
  sources: readonly RecommendationSource[],
  resultsBySource: ReadonlyMap<string, readonly TmdbSearchItem[]>,
  libraryItems: readonly Pick<MediaItemWithProgress, 'tmdbId' | 'mediaType'>[]
): RecommendationFeedEntry[] {
  const owned = new Set<string>();
  for (const item of libraryItems) {
    if (item.tmdbId === null) continue;
    owned.add(recommendationSourceKey({ tmdbId: item.tmdbId, mediaType: item.mediaType }));
  }

  const seen = new Set<string>();
  const feed: RecommendationFeedEntry[] = [];

  for (const source of sources) {
    const results = resultsBySource.get(recommendationSourceKey(source));
    if (!results) continue;
    for (const item of results) {
      const key = recommendationSourceKey(item);
      if (owned.has(key) || seen.has(key)) continue;
      seen.add(key);
      feed.push({
        item,
        sourceTitle: source.title,
        sourceTmdbId: source.tmdbId,
        sourceMediaType: source.mediaType,
        sourceRating: source.rating,
      });
    }
  }

  return feed;
}

export function filterRecommendationFeed(
  feed: readonly RecommendationFeedEntry[],
  type: RecommendationTypeFilter,
  sourceKey: string | null
): RecommendationFeedEntry[] {
  return feed.filter((entry) => {
    if (type !== 'all' && entry.item.mediaType !== type) return false;
    if (sourceKey) {
      const key = recommendationSourceKey({
        tmdbId: entry.sourceTmdbId,
        mediaType: entry.sourceMediaType,
      });
      if (key !== sourceKey) return false;
    }
    return true;
  });
}

export function availableRecommendationSources(
  feed: readonly RecommendationFeedEntry[]
): { key: string; title: string; mediaType: MediaType }[] {
  const seen = new Set<string>();
  const sources: { key: string; title: string; mediaType: MediaType }[] = [];
  for (const entry of feed) {
    const key = recommendationSourceKey({
      tmdbId: entry.sourceTmdbId,
      mediaType: entry.sourceMediaType,
    });
    if (seen.has(key)) continue;
    seen.add(key);
    sources.push({
      key,
      title: entry.sourceTitle,
      mediaType: entry.sourceMediaType,
    });
  }
  return sources;
}

export function paginateRecommendationFeed(
  feed: readonly RecommendationFeedEntry[],
  visibleCount: number
): RecommendationFeedEntry[] {
  return feed.slice(0, Math.max(0, visibleCount));
}
