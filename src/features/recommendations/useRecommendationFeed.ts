import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import { listMediaWithProgress } from '@/database/repositories/mediaRepository';
import { loadExternalRecommendationsForSource } from '@/features/home/externalRecommendations';
import {
  buildRecommendationFeed,
  listRecommendationSources,
  recommendationSourceKey,
  type RecommendationFeedEntry,
  type RecommendationSource,
} from '@/features/recommendations/domain/recommendationFeed';
import { useAsyncData } from '@/hooks/useAsyncData';
import { useTmdbClient } from '@/services/tmdb/useTmdbClient';

export interface RecommendationFeedData {
  sources: RecommendationSource[];
  entries: RecommendationFeedEntry[];
}

const EMPTY_SOURCES: RecommendationSource[] = [];

export function useRecommendationFeed() {
  const db = useDatabaseExecutor();
  const client = useTmdbClient();

  const result = useAsyncData<RecommendationFeedData>(async () => {
    const items = await listMediaWithProgress(db);
    const sources = listRecommendationSources(items);
    const nowMs = Date.now();

    const results = await Promise.all(
      sources.map((source) =>
        loadExternalRecommendationsForSource({
          db,
          client,
          source,
          nowMs,
        })
      )
    );

    const bySource = new Map<string, RecommendationFeedEntry['item'][]>();
    sources.forEach((source, index) => {
      bySource.set(recommendationSourceKey(source), results[index] ?? []);
    });

    return {
      sources,
      entries: buildRecommendationFeed(sources, bySource, items),
    };
  }, [db, client]);

  return {
    ...result,
    sources: result.data?.sources ?? EMPTY_SOURCES,
    entries: result.data?.entries ?? [],
  };
}
