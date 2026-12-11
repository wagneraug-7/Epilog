import type { SqlExecutor } from '../executor';

export interface EpisodeRankingEntry {
  /** Posição no ranking, começando em 1. */
  rank: number;
  episodeId: number;
  mediaItemId: number;
  seriesTitle: string;
  posterPath: string | null;
  seasonId: number;
  seasonNumber: number;
  episodeNumber: number;
  episodeName: string | null;
  /** Nota pessoal do episódio, de 0.1 a 10.0. */
  rating: number;
  /** Primeira visualização registrada; `null` quando nunca assistido. */
  firstWatchedAt: string | null;
}

interface EpisodeRankingRow {
  episode_id: number;
  media_item_id: number;
  series_title: string;
  poster_path: string | null;
  season_id: number;
  season_number: number;
  episode_number: number;
  episode_name: string | null;
  rating: number;
  first_watched_at: string | null;
}

/**
 * Ranking de episódios com nota pessoal.
 *
 * A ordenação é feita inteiramente no SQLite, na ordem exigida:
 * 1. nota do episódio (maior primeiro);
 * 2. nota geral da série (maior primeiro, sem nota no fim do empate);
 * 3. primeira visualização registrada (mais antiga primeiro, nulos no fim);
 * 4. nome da série, temporada e episódio (crescente).
 */
export async function listEpisodeRanking(db: SqlExecutor): Promise<EpisodeRankingEntry[]> {
  const rows = await db.getAllAsync<EpisodeRankingRow>(
    `SELECT e.id AS episode_id,
            m.id AS media_item_id,
            m.title AS series_title,
            m.poster_path AS poster_path,
            s.id AS season_id,
            s.season_number AS season_number,
            e.episode_number AS episode_number,
            e.name AS episode_name,
            e.user_rating AS rating,
            (
              SELECT MIN(w.watched_at)
                FROM watch_history w
               WHERE w.episode_id = e.id
            ) AS first_watched_at
       FROM episodes e
       JOIN seasons s ON s.id = e.season_id
       JOIN media_items m ON m.id = s.media_item_id
      WHERE e.user_rating IS NOT NULL
        AND m.media_type = 'series'
      ORDER BY e.user_rating DESC,
               m.user_rating IS NULL ASC,
               m.user_rating DESC,
               first_watched_at IS NULL ASC,
               first_watched_at ASC,
               m.title COLLATE NOCASE ASC,
               s.season_number ASC,
               e.episode_number ASC`
  );

  return rows.map((row, index) => ({
    rank: index + 1,
    episodeId: row.episode_id,
    mediaItemId: row.media_item_id,
    seriesTitle: row.series_title,
    posterPath: row.poster_path,
    seasonId: row.season_id,
    seasonNumber: row.season_number,
    episodeNumber: row.episode_number,
    episodeName: row.episode_name,
    rating: row.rating,
    firstWatchedAt: row.first_watched_at,
  }));
}
