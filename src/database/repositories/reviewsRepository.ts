import type { SqlExecutor } from '../executor';
import type { EpisodeRow } from '../rows';
import { mapEpisodeRow } from '../rows';
import type { Episode } from '@/types/models';

export interface CommentedEpisode {
  episode: Episode;
  seasonNumber: number;
}

const COMMENTED_EPISODE_CONDITION = `TRIM(COALESCE(e.notes, '')) <> ''`;

/** Conta, por série, quantos episódios possuem anotação escrita. */
export async function getCommentedEpisodeCounts(
  db: SqlExecutor
): Promise<Map<number, number>> {
  const rows = await db.getAllAsync<{ media_item_id: number; count: number }>(
    `SELECT s.media_item_id AS media_item_id,
            COUNT(*) AS count
       FROM episodes e
       JOIN seasons s ON s.id = e.season_id
      WHERE ${COMMENTED_EPISODE_CONDITION}
      GROUP BY s.media_item_id`
  );
  return new Map(rows.map((row) => [row.media_item_id, row.count]));
}

/**
 * Episódios comentados de uma série, em ordem de temporada e episódio.
 *
 * Somente anotações realmente escritas entram (`TRIM` descarta espaços).
 */
export async function getCommentedEpisodes(
  db: SqlExecutor,
  mediaItemId: number
): Promise<CommentedEpisode[]> {
  const rows = await db.getAllAsync<EpisodeRow>(
    `SELECT e.*, s.season_number AS season_number
       FROM episodes e
       JOIN seasons s ON s.id = e.season_id
      WHERE s.media_item_id = ?
        AND ${COMMENTED_EPISODE_CONDITION}
      ORDER BY s.season_number ASC, e.episode_number ASC`,
    [mediaItemId]
  );

  return rows.map((row) => ({
    episode: mapEpisodeRow(row),
    seasonNumber: row.season_number,
  }));
}
