import type { SqlExecutor } from '../executor';
import { nowIso } from '@/utils/date';

const REGULAR_SEASONS_FILTER = 'season_number > 0';

async function syncLastWatchedAt(db: SqlExecutor, mediaItemId: number): Promise<void> {
  await db.runAsync(
    `UPDATE media_items
        SET last_watched_at = (
              SELECT MAX(e.watched_at)
                FROM episodes e
                JOIN seasons s ON s.id = e.season_id
               WHERE s.media_item_id = media_items.id
                 AND s.season_number > 0
                 AND e.watched = 1
            )
      WHERE id = ?`,
    [mediaItemId]
  );
}

export interface RewatchProgressRow {
  status: string;
  rewatch_count: number;
  total_episodes: number | null;
  watched_episodes: number | null;
}

export async function getRewatchProgress(
  db: SqlExecutor,
  mediaItemId: number
): Promise<RewatchProgressRow | null> {
  return db.getFirstAsync<RewatchProgressRow>(
    `SELECT m.status,
            m.rewatch_count,
            (SELECT COUNT(*)
               FROM episodes e
               JOIN seasons s ON s.id = e.season_id
              WHERE s.media_item_id = m.id AND s.${REGULAR_SEASONS_FILTER}) AS total_episodes,
            (SELECT COUNT(*)
               FROM episodes e
               JOIN seasons s ON s.id = e.season_id
              WHERE s.media_item_id = m.id AND s.${REGULAR_SEASONS_FILTER} AND e.watched = 1) AS watched_episodes
       FROM media_items m
      WHERE m.id = ?`,
    [mediaItemId]
  );
}

export async function completeRewatchIfFinishedTx(
  db: SqlExecutor,
  mediaItemId: number
): Promise<boolean> {
  const progress = await getRewatchProgress(db, mediaItemId);
  if (!progress || progress.status !== 'REWATCHING') return false;

  const total = progress.total_episodes ?? 0;
  const watched = progress.watched_episodes ?? 0;
  if (total <= 0 || watched < total) return false;

  const timestamp = nowIso();
  await db.runAsync(
    `UPDATE media_items
        SET rewatch_count = rewatch_count + 1,
            status = 'COMPLETED',
            completed_at = ?,
            last_activity_at = ?,
            updated_at = ?
      WHERE id = ?`,
    [timestamp, timestamp, timestamp, mediaItemId]
  );
  await syncLastWatchedAt(db, mediaItemId);
  return true;
}

export async function startSeriesRewatch(
  db: SqlExecutor,
  mediaItemId: number
): Promise<void> {
  const timestamp = nowIso();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE episodes
          SET watched = 0
        WHERE watched = 1
          AND season_id IN (
            SELECT id FROM seasons
             WHERE media_item_id = ? AND ${REGULAR_SEASONS_FILTER}
          )`,
      [mediaItemId]
    );
    await db.runAsync(
      `UPDATE media_items
          SET status = 'REWATCHING',
              last_activity_at = ?,
              updated_at = ?
        WHERE id = ? AND media_type = 'series'`,
      [timestamp, timestamp, mediaItemId]
    );
  });
}

export async function cancelSeriesRewatch(
  db: SqlExecutor,
  mediaItemId: number
): Promise<void> {
  const timestamp = nowIso();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE episodes
          SET watched = 1,
              watched_at = COALESCE(watched_at, ?)
        WHERE season_id IN (
          SELECT id FROM seasons
           WHERE media_item_id = ? AND ${REGULAR_SEASONS_FILTER}
        )`,
      [timestamp, mediaItemId]
    );
    await db.runAsync(
      `UPDATE media_items
          SET status = 'COMPLETED',
              completed_at = COALESCE(completed_at, ?),
              last_activity_at = ?,
              updated_at = ?
        WHERE id = ? AND media_type = 'series'`,
      [timestamp, timestamp, timestamp, mediaItemId]
    );
    await syncLastWatchedAt(db, mediaItemId);
  });
}

export async function decrementRewatchCount(
  db: SqlExecutor,
  mediaItemId: number
): Promise<number> {
  await db.runAsync(
    `UPDATE media_items
        SET rewatch_count = MAX(rewatch_count - 1, 0),
            updated_at = ?
      WHERE id = ?`,
    [nowIso(), mediaItemId]
  );
  const row = await db.getFirstAsync<{ rewatch_count: number | null }>(
    'SELECT rewatch_count FROM media_items WHERE id = ?',
    [mediaItemId]
  );
  return row?.rewatch_count ?? 0;
}

export async function incrementRewatchCount(
  db: SqlExecutor,
  mediaItemId: number
): Promise<number> {
  await db.runAsync(
    `UPDATE media_items
        SET rewatch_count = rewatch_count + 1,
            updated_at = ?
      WHERE id = ?`,
    [nowIso(), mediaItemId]
  );
  const row = await db.getFirstAsync<{ rewatch_count: number | null }>(
    'SELECT rewatch_count FROM media_items WHERE id = ?',
    [mediaItemId]
  );
  return row?.rewatch_count ?? 0;
}
