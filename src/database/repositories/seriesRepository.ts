import type { SqlExecutor } from '../executor';
import type { EpisodeRow, SeasonProgressRow, SeasonRow } from '../rows';
import { mapEpisodeRow, mapSeasonRow, mapSeasonWithProgressRow } from '../rows';
import type {
  Episode,
  GeneratedEpisode,
  GeneratedSeason,
  Season,
  SeasonWithProgress,
  UpdateMediaMetadataInput,
} from '@/types/models';
import { nowIso } from '@/utils/date';

async function touchMediaAfterWatchChange(db: SqlExecutor, mediaItemId: number): Promise<void> {
  const timestamp = nowIso();
  await db.runAsync(
    `UPDATE media_items
       SET last_activity_at = ?,
           updated_at = ?,
           last_watched_at = (
             SELECT MAX(e.watched_at)
             FROM episodes e
             JOIN seasons s ON s.id = e.season_id
             WHERE s.media_item_id = media_items.id AND e.watched = 1
           )
     WHERE id = ?`,
    [timestamp, timestamp, mediaItemId]
  );
}

async function getMediaItemIdForEpisode(
  db: SqlExecutor,
  episodeId: number
): Promise<number | null> {
  const row = await db.getFirstAsync<{ media_item_id: number }>(
    `SELECT s.media_item_id
       FROM episodes e
       JOIN seasons s ON s.id = e.season_id
      WHERE e.id = ?`,
    [episodeId]
  );
  return row?.media_item_id ?? null;
}

export async function insertEpisode(
  db: SqlExecutor,
  seasonId: number,
  episode: GeneratedEpisode
): Promise<number> {
  const result = await db.runAsync(
    `INSERT INTO episodes
      (season_id, episode_number, tmdb_id, name, overview, air_date, runtime, still_path, watched, watched_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(season_id, episode_number) DO UPDATE SET
       tmdb_id = excluded.tmdb_id,
       name = excluded.name,
       overview = excluded.overview,
       air_date = excluded.air_date,
       runtime = excluded.runtime,
       still_path = excluded.still_path`,
    [
      seasonId,
      episode.episodeNumber,
      episode.tmdbId ?? null,
      episode.name ?? null,
      episode.overview ?? null,
      episode.airDate ?? null,
      episode.runtime ?? null,
      episode.stillPath ?? null,
      episode.watched ? 1 : 0,
      episode.watchedAt ?? null,
    ]
  );
  return result.lastInsertRowId;
}

export async function insertSeason(
  db: SqlExecutor,
  mediaItemId: number,
  season: GeneratedSeason
): Promise<number> {
  await db.runAsync(
    `INSERT INTO seasons
      (media_item_id, season_number, tmdb_id, name, overview, air_date, poster_path, total_episodes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(media_item_id, season_number) DO UPDATE SET
       tmdb_id = excluded.tmdb_id,
       name = excluded.name,
       overview = excluded.overview,
       air_date = excluded.air_date,
       poster_path = excluded.poster_path,
       total_episodes = excluded.total_episodes`,
    [
      mediaItemId,
      season.seasonNumber,
      season.tmdbId ?? null,
      season.name ?? null,
      season.overview ?? null,
      season.airDate ?? null,
      season.posterPath ?? null,
      season.episodes.length,
    ]
  );

  // `lastInsertRowId` não é confiável após um UPSERT que atualiza uma linha;
  // por isso o id é sempre consultado explicitamente.
  const row = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM seasons WHERE media_item_id = ? AND season_number = ?',
    [mediaItemId, season.seasonNumber]
  );
  if (!row) throw new Error('Não foi possível salvar a temporada.');

  for (const episode of season.episodes) {
    await insertEpisode(db, row.id, episode);
  }
  return row.id;
}

export async function insertSeasons(
  db: SqlExecutor,
  mediaItemId: number,
  seasons: GeneratedSeason[]
): Promise<void> {
  for (const season of seasons) {
    await insertSeason(db, mediaItemId, season);
  }
  await db.runAsync(
    `UPDATE media_items
        SET total_seasons = (SELECT COUNT(*) FROM seasons WHERE media_item_id = ?),
            updated_at = ?
      WHERE id = ?`,
    [mediaItemId, nowIso(), mediaItemId]
  );
}

export async function getSeasonsWithProgress(
  db: SqlExecutor,
  mediaItemId: number
): Promise<SeasonWithProgress[]> {
  const rows = await db.getAllAsync<SeasonProgressRow>(
    `SELECT s.*,
            COUNT(e.id) AS episode_count,
            COALESCE(SUM(CASE WHEN e.watched = 1 THEN 1 ELSE 0 END), 0) AS watched_episode_count
       FROM seasons s
       LEFT JOIN episodes e ON e.season_id = s.id
      WHERE s.media_item_id = ?
      GROUP BY s.id
      ORDER BY s.season_number ASC`,
    [mediaItemId]
  );
  return rows.map(mapSeasonWithProgressRow);
}

export async function getSeasonById(
  db: SqlExecutor,
  seasonId: number
): Promise<Season | null> {
  const row = await db.getFirstAsync<SeasonRow>('SELECT * FROM seasons WHERE id = ?', [
    seasonId,
  ]);
  return row ? mapSeasonRow(row) : null;
}

export async function getSeasonEpisodes(
  db: SqlExecutor,
  seasonId: number
): Promise<Episode[]> {
  const rows = await db.getAllAsync<EpisodeRow>(
    `SELECT e.*, s.season_number
       FROM episodes e
       JOIN seasons s ON s.id = e.season_id
      WHERE e.season_id = ?
      ORDER BY e.episode_number ASC`,
    [seasonId]
  );
  return rows.map(mapEpisodeRow);
}

export async function getSeriesEpisodes(
  db: SqlExecutor,
  mediaItemId: number
): Promise<Episode[]> {
  const rows = await db.getAllAsync<EpisodeRow>(
    `SELECT e.*, s.season_number
       FROM episodes e
       JOIN seasons s ON s.id = e.season_id
      WHERE s.media_item_id = ?
      ORDER BY s.season_number ASC, e.episode_number ASC`,
    [mediaItemId]
  );
  return rows.map(mapEpisodeRow);
}

export async function getEpisodeById(
  db: SqlExecutor,
  episodeId: number
): Promise<Episode | null> {
  const row = await db.getFirstAsync<EpisodeRow>(
    `SELECT e.*, s.season_number
       FROM episodes e
       JOIN seasons s ON s.id = e.season_id
      WHERE e.id = ?`,
    [episodeId]
  );
  return row ? mapEpisodeRow(row) : null;
}

export async function setEpisodeWatched(
  db: SqlExecutor,
  episodeId: number,
  watched: boolean,
  watchedAt?: string
): Promise<void> {
  const mediaItemId = await getMediaItemIdForEpisode(db, episodeId);
  if (!mediaItemId) return;

  await db.withTransactionAsync(async () => {
    if (watched) {
      await db.runAsync(
        `UPDATE episodes
            SET watched = 1,
                watched_at = COALESCE(?, ?)
          WHERE id = ?`,
        [watchedAt ?? null, nowIso(), episodeId]
      );
    } else {
      await db.runAsync(
        'UPDATE episodes SET watched = 0, watched_at = NULL WHERE id = ?',
        [episodeId]
      );
    }
    await touchMediaAfterWatchChange(db, mediaItemId);
  });
}

export async function setSeasonWatched(
  db: SqlExecutor,
  seasonId: number,
  watched: boolean,
  watchedAt?: string
): Promise<void> {
  const season = await getSeasonById(db, seasonId);
  if (!season) return;
  const timestamp = watched ? (watchedAt ?? nowIso()) : null;

  await db.withTransactionAsync(async () => {
    if (watched) {
      await db.runAsync(
        `UPDATE episodes
            SET watched = 1,
                watched_at = COALESCE(watched_at, ?)
          WHERE season_id = ?`,
        [timestamp, seasonId]
      );
    } else {
      await db.runAsync(
        'UPDATE episodes SET watched = 0, watched_at = NULL WHERE season_id = ?',
        [seasonId]
      );
    }
    await touchMediaAfterWatchChange(db, season.mediaItemId);
  });
}

/**
 * Marca (ou desmarca) todos os episódios anteriores ao episódio informado,
 * incluindo temporadas anteriores completas. O episódio alvo não é alterado.
 */
export async function setPreviousEpisodesWatched(
  db: SqlExecutor,
  mediaItemId: number,
  seasonNumber: number,
  episodeNumber: number,
  watched: boolean
): Promise<number> {
  const timestamp = watched ? nowIso() : null;
  let changes = 0;

  await db.withTransactionAsync(async () => {
    if (watched) {
      const result = await db.runAsync(
        `UPDATE episodes
            SET watched = 1,
                watched_at = COALESCE(watched_at, ?)
          WHERE watched = 0
            AND season_id IN (
              SELECT id FROM seasons
               WHERE media_item_id = ? AND season_number = ?
            )
            AND episode_number < ?`,
        [timestamp, mediaItemId, seasonNumber, episodeNumber]
      );
      const previousSeasons = await db.runAsync(
        `UPDATE episodes
            SET watched = 1,
                watched_at = COALESCE(watched_at, ?)
          WHERE watched = 0
            AND season_id IN (
              SELECT id FROM seasons
               WHERE media_item_id = ? AND season_number < ?
            )`,
        [timestamp, mediaItemId, seasonNumber]
      );
      changes = result.changes + previousSeasons.changes;
    } else {
      const result = await db.runAsync(
        `UPDATE episodes
            SET watched = 0, watched_at = NULL
          WHERE watched = 1
            AND season_id IN (
              SELECT id FROM seasons
               WHERE media_item_id = ?
                 AND (season_number < ? OR (season_number = ? AND episode_number < ?))
            )`,
        [mediaItemId, seasonNumber, seasonNumber, episodeNumber]
      );
      changes = result.changes;
    }
    await touchMediaAfterWatchChange(db, mediaItemId);
  });

  return changes;
}

export async function addSeason(
  db: SqlExecutor,
  mediaItemId: number,
  input: {
    seasonNumber?: number;
    name?: string | null;
    overview?: string | null;
    airDate?: string | null;
    episodes?: GeneratedEpisode[];
  }
): Promise<number> {
  const nextRow = await db.getFirstAsync<{ next: number | null }>(
    'SELECT MAX(season_number) + 1 AS next FROM seasons WHERE media_item_id = ?',
    [mediaItemId]
  );
  const seasonNumber = input.seasonNumber ?? nextRow?.next ?? 1;
  const seasonId = await db.withTransactionAsync(async () => {
    const id = await insertSeason(db, mediaItemId, {
      seasonNumber,
      name: input.name ?? `Temporada ${seasonNumber}`,
      overview: input.overview ?? null,
      airDate: input.airDate ?? null,
      episodes: input.episodes ?? [],
    });
    await db.runAsync(
      `UPDATE media_items
          SET total_seasons = (SELECT COUNT(*) FROM seasons WHERE media_item_id = ?),
              updated_at = ?
        WHERE id = ?`,
      [mediaItemId, nowIso(), mediaItemId]
    );
    return id;
  });
  return seasonId;
}

export async function updateSeason(
  db: SqlExecutor,
  seasonId: number,
  patch: { name?: string | null; overview?: string | null; airDate?: string | null }
): Promise<void> {
  const assignments: string[] = [];
  const params: (string | null)[] = [];
  if (patch.name !== undefined) {
    assignments.push('name = ?');
    params.push(patch.name);
  }
  if (patch.overview !== undefined) {
    assignments.push('overview = ?');
    params.push(patch.overview);
  }
  if (patch.airDate !== undefined) {
    assignments.push('air_date = ?');
    params.push(patch.airDate);
  }
  if (assignments.length === 0) return;
  await db.runAsync(`UPDATE seasons SET ${assignments.join(', ')} WHERE id = ?`, [
    ...params,
    seasonId,
  ]);
}

export async function deleteSeason(db: SqlExecutor, seasonId: number): Promise<void> {
  const season = await getSeasonById(db, seasonId);
  if (!season) return;
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM seasons WHERE id = ?', [seasonId]);
    await db.runAsync(
      `UPDATE media_items
          SET total_seasons = (SELECT COUNT(*) FROM seasons WHERE media_item_id = ?),
              updated_at = ?
        WHERE id = ?`,
      [season.mediaItemId, nowIso(), season.mediaItemId]
    );
    await touchMediaAfterWatchChange(db, season.mediaItemId);
  });
}

export class DuplicateEpisodeError extends Error {
  constructor(public readonly episodeNumber: number) {
    super(`O episódio ${episodeNumber} já existe nesta temporada.`);
    this.name = 'DuplicateEpisodeError';
  }
}

export async function addEpisode(
  db: SqlExecutor,
  seasonId: number,
  input: GeneratedEpisode
): Promise<number> {
  const season = await getSeasonById(db, seasonId);
  if (!season) throw new Error('Temporada não encontrada.');

  let episodeNumber = input.episodeNumber;
  if (!episodeNumber || episodeNumber < 1) {
    const row = await db.getFirstAsync<{ next: number | null }>(
      'SELECT MAX(episode_number) + 1 AS next FROM episodes WHERE season_id = ?',
      [seasonId]
    );
    episodeNumber = row?.next ?? 1;
  }

  const existing = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM episodes WHERE season_id = ? AND episode_number = ?',
    [seasonId, episodeNumber]
  );
  if (existing) throw new DuplicateEpisodeError(episodeNumber);

  const id = await db.withTransactionAsync(async () => {
    const episodeId = await insertEpisode(db, seasonId, { ...input, episodeNumber });
    await db.runAsync(
      `UPDATE seasons
          SET total_episodes = (SELECT COUNT(*) FROM episodes WHERE season_id = ?)
        WHERE id = ?`,
      [seasonId, seasonId]
    );
    return episodeId;
  });
  return id;
}

export async function updateEpisode(
  db: SqlExecutor,
  episodeId: number,
  patch: { name?: string | null; overview?: string | null; airDate?: string | null }
): Promise<void> {
  const assignments: string[] = [];
  const params: (string | null)[] = [];
  if (patch.name !== undefined) {
    assignments.push('name = ?');
    params.push(patch.name);
  }
  if (patch.overview !== undefined) {
    assignments.push('overview = ?');
    params.push(patch.overview);
  }
  if (patch.airDate !== undefined) {
    assignments.push('air_date = ?');
    params.push(patch.airDate);
  }
  if (assignments.length === 0) return;
  await db.runAsync(`UPDATE episodes SET ${assignments.join(', ')} WHERE id = ?`, [
    ...params,
    episodeId,
  ]);
}

export async function deleteEpisode(db: SqlExecutor, episodeId: number): Promise<void> {
  const mediaItemId = await getMediaItemIdForEpisode(db, episodeId);
  if (!mediaItemId) return;
  const episode = await getEpisodeById(db, episodeId);
  if (!episode) return;

  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM episodes WHERE id = ?', [episodeId]);
    await db.runAsync(
      `UPDATE seasons
          SET total_episodes = (SELECT COUNT(*) FROM episodes WHERE season_id = ?)
        WHERE id = ?`,
      [episode.seasonId, episode.seasonId]
    );
    await touchMediaAfterWatchChange(db, mediaItemId);
  });
}

/**
 * Atualiza os metadados de uma série vindos do TMDB.
 *
 * - Nunca altera status pessoal, data de adição ou datas de conclusão.
 * - Preserva `watched`/`watched_at` de episódios existentes.
 * - Remove apenas episódios não assistidos que deixaram de existir na fonte.
 * - Mantém temporadas antigas que ainda possuam episódios assistidos.
 */
export async function refreshSeriesMetadata(
  db: SqlExecutor,
  mediaItemId: number,
  input: UpdateMediaMetadataInput
): Promise<void> {
  await db.withTransactionAsync(async () => {
    const timestamp = nowIso();
    await db.runAsync(
      `UPDATE media_items
          SET title = COALESCE(?, title),
              original_title = COALESCE(?, original_title),
              overview = COALESCE(?, overview),
              poster_path = COALESCE(?, poster_path),
              release_year = COALESCE(?, release_year),
              genres = COALESCE(?, genres),
              runtime = COALESCE(?, runtime),
              production_status = COALESCE(?, production_status),
              total_seasons = COALESCE(?, total_seasons),
              metadata_updated_at = ?,
              updated_at = ?
        WHERE id = ?`,
      [
        input.title ?? null,
        input.originalTitle ?? null,
        input.overview ?? null,
        input.posterPath ?? null,
        input.releaseYear ?? null,
        input.genres ? JSON.stringify(input.genres) : null,
        input.runtime ?? null,
        input.productionStatus ?? null,
        input.totalSeasons ?? null,
        timestamp,
        timestamp,
        mediaItemId,
      ]
    );

    if (!input.seasons) return;

    const existingSeasons = await getSeasonsWithProgress(db, mediaItemId);
    const incomingNumbers = new Set(input.seasons.map((s) => s.seasonNumber));

    for (const season of input.seasons) {
      const seasonId = await insertSeason(db, mediaItemId, season);
      const episodeNumbers = season.episodes.map((episode) => episode.episodeNumber);
      if (episodeNumbers.length > 0) {
        const placeholders = episodeNumbers.map(() => '?').join(', ');
        await db.runAsync(
          `DELETE FROM episodes
            WHERE season_id = ?
              AND watched = 0
              AND episode_number NOT IN (${placeholders})`,
          [seasonId, ...episodeNumbers]
        );
      } else {
        await db.runAsync('DELETE FROM episodes WHERE season_id = ? AND watched = 0', [
          seasonId,
        ]);
      }
    }

    for (const season of existingSeasons) {
      if (incomingNumbers.has(season.seasonNumber)) continue;
      if (season.watchedEpisodeCount === 0) {
        await db.runAsync('DELETE FROM seasons WHERE id = ?', [season.id]);
      }
    }

    await db.runAsync(
      `UPDATE media_items
          SET total_seasons = (SELECT COUNT(*) FROM seasons WHERE media_item_id = ?)
        WHERE id = ?`,
      [mediaItemId, mediaItemId]
    );
  });
}

export async function countEpisodesForSeries(
  db: SqlExecutor,
  mediaItemId: number
): Promise<{ total: number; watched: number }> {
  const row = await db.getFirstAsync<{ total: number | null; watched: number | null }>(
    `SELECT COUNT(e.id) AS total,
            COALESCE(SUM(CASE WHEN e.watched = 1 THEN 1 ELSE 0 END), 0) AS watched
       FROM episodes e
       JOIN seasons s ON s.id = e.season_id
      WHERE s.media_item_id = ?`,
    [mediaItemId]
  );
  return { total: row?.total ?? 0, watched: row?.watched ?? 0 };
}
