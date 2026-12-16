import type { SqlExecutor } from '../executor';
import { nowIso } from '@/utils/date';
import type { ExternalRecommendationCacheRow } from '../rows';

export type ExternalRecommendationMediaType = 'movie' | 'tv';

export interface ExternalRecommendationCacheEntry<T> {
  payload: T;
  updatedAt: string;
}

export async function getExternalRecommendations<T>(
  db: SqlExecutor,
  mediaType: ExternalRecommendationMediaType,
  sourceTitle: string
): Promise<T | null> {
  const entry = await getExternalRecommendationsEntry<T>(db, mediaType, sourceTitle);
  return entry ? entry.payload : null;
}

export async function getExternalRecommendationsEntry<T>(
  db: SqlExecutor,
  mediaType: ExternalRecommendationMediaType,
  sourceTitle: string
): Promise<ExternalRecommendationCacheEntry<T> | null> {
  const row = await db.getFirstAsync<ExternalRecommendationCacheRow>(
    `SELECT * FROM external_recommendations_cache
      WHERE media_type = ? AND source_title = ?`,
    [mediaType, sourceTitle.trim()]
  );
  if (!row) return null;
  try {
    return {
      payload: JSON.parse(row.payload_json) as T,
      updatedAt: row.updated_at,
    };
  } catch {
    return null;
  }
}

export async function saveExternalRecommendations(
  db: SqlExecutor,
  mediaType: ExternalRecommendationMediaType,
  sourceTitle: string,
  payload: unknown
): Promise<void> {
  const title = sourceTitle.trim();
  if (!title) throw new Error('O título de origem é obrigatório.');
  await db.runAsync(
    `INSERT INTO external_recommendations_cache
      (media_type, source_title, payload_json, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(media_type, source_title) DO UPDATE SET
       payload_json = excluded.payload_json,
       updated_at = excluded.updated_at`,
    [mediaType, title, JSON.stringify(payload), nowIso()]
  );
}

export async function clearExternalRecommendations(
  db: SqlExecutor,
  mediaType: ExternalRecommendationMediaType,
  sourceTitle: string
): Promise<void> {
  await db.runAsync(
    'DELETE FROM external_recommendations_cache WHERE media_type = ? AND source_title = ?',
    [mediaType, sourceTitle.trim()]
  );
}
