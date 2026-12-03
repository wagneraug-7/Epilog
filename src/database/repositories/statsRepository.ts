import type { SqlExecutor } from '../executor';
import {
  LIBRARY_STATUSES,
  type LibraryStats,
  type LibraryStatus,
  type LibraryStatusCounts,
} from '@/types/models';

interface CountRow {
  count: number;
}

interface WatchTotalsRow {
  movie_watches: number | null;
  episode_watches: number | null;
  total_minutes: number | null;
}

interface StatusCountRow {
  status: string;
  count: number;
}

function toCount(value: number | null | undefined): number {
  return Number.isFinite(value ?? NaN) ? Number(value) : 0;
}

function emptyStatusCounts(): LibraryStatusCounts {
  return LIBRARY_STATUSES.reduce((counts, status) => {
    counts[status] = 0;
    return counts;
  }, {} as LibraryStatusCounts);
}

/**
 * Agrega estatísticas reais da biblioteca e do histórico de visualizações.
 *
 * O tempo assistido considera cada evento de `watch_history` (incluindo
 * rewatches). Filmes usam `media_items.runtime`; episódios usam o runtime
 * próprio e, quando ausente, a duração média da série.
 */
export async function getLibraryStats(db: SqlExecutor): Promise<LibraryStats> {
  const [totals, completedMovies, watchedEpisodes, watchTotals, statusRows] =
    await Promise.all([
      db.getFirstAsync<CountRow>('SELECT COUNT(*) AS count FROM media_items'),
      db.getFirstAsync<CountRow>(
        `SELECT COUNT(*) AS count
           FROM media_items
          WHERE media_type = 'movie' AND status = 'COMPLETED'`
      ),
      db.getFirstAsync<CountRow>(
        'SELECT COUNT(*) AS count FROM episodes WHERE watched = 1'
      ),
      db.getFirstAsync<WatchTotalsRow>(
        `SELECT SUM(CASE WHEN w.episode_id IS NULL THEN 1 ELSE 0 END) AS movie_watches,
                SUM(CASE WHEN w.episode_id IS NOT NULL THEN 1 ELSE 0 END) AS episode_watches,
                COALESCE(
                  SUM(
                    CASE
                      WHEN w.episode_id IS NULL THEN COALESCE(m.runtime, 0)
                      ELSE COALESCE(e.runtime, m.runtime, 0)
                    END
                  ),
                  0
                ) AS total_minutes
           FROM watch_history w
           JOIN media_items m ON m.id = w.media_item_id
           LEFT JOIN episodes e ON e.id = w.episode_id`
      ),
      db.getAllAsync<StatusCountRow>(
        'SELECT status, COUNT(*) AS count FROM media_items GROUP BY status'
      ),
    ]);

  const byStatus = emptyStatusCounts();
  for (const row of statusRows) {
    const status = row.status as LibraryStatus;
    if (LIBRARY_STATUSES.includes(status)) {
      byStatus[status] = toCount(row.count);
    }
  }

  return {
    totalTitles: toCount(totals?.count),
    completedMovies: toCount(completedMovies?.count),
    watchedEpisodes: toCount(watchedEpisodes?.count),
    totalMovieWatches: toCount(watchTotals?.movie_watches),
    totalEpisodeWatches: toCount(watchTotals?.episode_watches),
    totalWatchMinutes: Math.max(0, Math.round(toCount(watchTotals?.total_minutes))),
    byStatus,
  };
}
