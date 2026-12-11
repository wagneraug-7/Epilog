import type { SqlExecutor } from '../executor';
import type { MediaProgressRow, MediaRow } from '../rows';
import { mapMediaRow, mapMediaWithProgressRow } from '../rows';
import { insertSeasons } from './seriesRepository';
import { appendMovieWatchEntryTx } from './watchHistoryRepository';
import { normalizeTitle } from '@/utils/format';
import { nowIso, todayIsoDate } from '@/utils/date';
import type {
  CreateMediaInput,
  LibraryStatus,
  MediaFilter,
  MediaItem,
  MediaItemWithProgress,
  MediaType,
  NextEpisodeInfo,
  UpdateMediaMetadataInput,
  WatchProviders,
} from '@/types/models';

const MEDIA_WITH_PROGRESS_SELECT = `
  SELECT m.*,
         (SELECT COUNT(*)
            FROM episodes e
            JOIN seasons s ON s.id = e.season_id
           WHERE s.media_item_id = m.id AND s.season_number > 0) AS episode_count,
         (SELECT COUNT(*)
            FROM episodes e
            JOIN seasons s ON s.id = e.season_id
           WHERE s.media_item_id = m.id AND s.season_number > 0 AND e.watched = 1) AS watched_episode_count,
         (SELECT AVG(e.user_rating)
            FROM episodes e
            JOIN seasons s ON s.id = e.season_id
           WHERE s.media_item_id = m.id AND e.user_rating IS NOT NULL) AS episode_average_rating,
         (SELECT COUNT(e.user_rating)
            FROM episodes e
            JOIN seasons s ON s.id = e.season_id
           WHERE s.media_item_id = m.id AND e.user_rating IS NOT NULL) AS rated_episode_count
    FROM media_items m
`;

export class DuplicateMediaError extends Error {
  constructor(
    message: string,
    public readonly existingId: number | null = null
  ) {
    super(message);
    this.name = 'DuplicateMediaError';
  }
}

function sortMedia(items: MediaItemWithProgress[], sort: MediaFilter['sort']): void {
  switch (sort) {
    case 'added':
      items.sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));
      break;
    case 'recent':
      items.sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));
      break;
    case 'title':
    default:
      items.sort((a, b) =>
        a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base', numeric: true })
      );
      break;
  }
}

export async function listMediaWithProgress(
  db: SqlExecutor,
  filter: MediaFilter = {}
): Promise<MediaItemWithProgress[]> {
  const conditions: string[] = [];
  const params: string[] = [];

  if (filter.mediaTypes && filter.mediaTypes.length > 0) {
    conditions.push(`m.media_type IN (${filter.mediaTypes.map(() => '?').join(', ')})`);
    params.push(...filter.mediaTypes);
  }
  if (filter.statuses && filter.statuses.length > 0) {
    conditions.push(`m.status IN (${filter.statuses.map(() => '?').join(', ')})`);
    params.push(...filter.statuses);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await db.getAllAsync<MediaProgressRow>(
    `${MEDIA_WITH_PROGRESS_SELECT} ${where}`,
    params
  );

  let items = rows.map(mapMediaWithProgressRow);

  const term = filter.search?.trim().toLocaleLowerCase('pt-BR');
  if (term) {
    items = items.filter(
      (item) =>
        item.title.toLocaleLowerCase('pt-BR').includes(term) ||
        (item.originalTitle ?? '').toLocaleLowerCase('pt-BR').includes(term)
    );
  }

  sortMedia(items, filter.sort);

  if (filter.limit && filter.limit > 0) {
    items = items.slice(0, filter.limit);
  }
  return items;
}

export async function getMediaItem(db: SqlExecutor, id: number): Promise<MediaItem | null> {
  const row = await db.getFirstAsync<MediaRow>('SELECT * FROM media_items WHERE id = ?', [
    id,
  ]);
  return row ? mapMediaRow(row) : null;
}

export async function getMediaItemWithProgress(
  db: SqlExecutor,
  id: number
): Promise<MediaItemWithProgress | null> {
  const row = await db.getFirstAsync<MediaProgressRow>(
    `${MEDIA_WITH_PROGRESS_SELECT} WHERE m.id = ?`,
    [id]
  );
  return row ? mapMediaWithProgressRow(row) : null;
}

export async function findMediaByTmdbId(
  db: SqlExecutor,
  mediaType: MediaType,
  tmdbId: number
): Promise<MediaItem | null> {
  const row = await db.getFirstAsync<MediaRow>(
    'SELECT * FROM media_items WHERE media_type = ? AND tmdb_id = ?',
    [mediaType, tmdbId]
  );
  return row ? mapMediaRow(row) : null;
}

async function findDuplicateMedia(
  db: SqlExecutor,
  input: CreateMediaInput
): Promise<MediaItem | null> {
  if (input.tmdbId !== null && input.tmdbId !== undefined) {
    const existing = await findMediaByTmdbId(db, input.mediaType, input.tmdbId);
    if (existing) return existing;
  }

  const rows = await db.getAllAsync<MediaRow>(
    'SELECT * FROM media_items WHERE media_type = ?',
    [input.mediaType]
  );
  const normalizedTitle = normalizeTitle(input.title).toLocaleLowerCase('pt-BR');
  const year = input.releaseYear ?? null;

  for (const row of rows) {
    const item = mapMediaRow(row);
    if (normalizeTitle(item.title).toLocaleLowerCase('pt-BR') !== normalizedTitle) continue;
    if (year === null || item.releaseYear === null || item.releaseYear === year) {
      return item;
    }
  }
  return null;
}

export async function assertNotDuplicate(
  db: SqlExecutor,
  input: CreateMediaInput
): Promise<void> {
  const existing = await findDuplicateMedia(db, input);
  if (existing) {
    throw new DuplicateMediaError(
      `"${existing.title}" já está na sua biblioteca.`,
      existing.id
    );
  }
}

export async function createMediaItem(
  db: SqlExecutor,
  input: CreateMediaInput
): Promise<number> {
  const title = normalizeTitle(input.title);
  if (!title) {
    throw new Error('O título é obrigatório.');
  }

  await assertNotDuplicate(db, { ...input, title });

  const timestamp = nowIso();
  const status: LibraryStatus = input.status ?? 'PLANNED';
  const completedAt =
    status === 'COMPLETED' ? (input.completedAt ?? timestamp) : null;
  const dateAdded = input.dateAdded ?? timestamp;

  try {
    const id = await db.withTransactionAsync(async () => {
      const result = await db.runAsync(
        `INSERT INTO media_items
          (tmdb_id, media_type, title, original_title, overview, poster_path, release_year,
           genres, runtime, status, production_status, total_seasons, is_manual, date_added,
           completed_at, last_activity_at, last_watched_at, metadata_updated_at, created_at, updated_at,
           imdb_id, imdb_rating, watch_providers_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.tmdbId ?? null,
          input.mediaType,
          title,
          input.originalTitle ?? null,
          input.overview ?? null,
          input.posterPath ?? null,
          input.releaseYear ?? null,
          JSON.stringify(input.genres ?? []),
          input.runtime ?? null,
          status,
          input.productionStatus ?? null,
          input.totalSeasons ?? null,
          input.isManual ? 1 : 0,
          dateAdded,
          completedAt,
          timestamp,
          input.mediaType === 'movie' ? completedAt : null,
          input.metadataUpdatedAt ?? null,
          timestamp,
          timestamp,
          input.imdbId ?? null,
          input.imdbRating ?? null,
          input.watchProviders ? JSON.stringify(input.watchProviders) : null,
        ]
      );

      const mediaId = result.lastInsertRowId;
      if (input.mediaType === 'series' && input.seasons && input.seasons.length > 0) {
        await insertSeasons(db, mediaId, input.seasons);
      }
      return mediaId;
    });
    return id;
  } catch (error) {
    if (error instanceof DuplicateMediaError) throw error;
    const message = error instanceof Error ? error.message : '';
    if (message.includes('UNIQUE constraint failed')) {
      throw new DuplicateMediaError('Este título já está na sua biblioteca.');
    }
    throw error;
  }
}

export async function updateMediaStatus(
  db: SqlExecutor,
  id: number,
  status: LibraryStatus,
  options: { completedAt?: string | null } = {}
): Promise<void> {
  const timestamp = nowIso();
  const completedAt =
    status === 'COMPLETED' ? (options.completedAt ?? timestamp) : null;

  await db.withTransactionAsync(async () => {
    const previous = await db.getFirstAsync<{ media_type: string; status: string }>(
      'SELECT media_type, status FROM media_items WHERE id = ?',
      [id]
    );

    await db.runAsync(
      `UPDATE media_items
          SET status = ?,
              completed_at = ?,
              last_watched_at = CASE
                WHEN media_type = 'movie' THEN ?
                ELSE last_watched_at
              END,
              last_activity_at = ?,
              updated_at = ?
        WHERE id = ?`,
      [status, completedAt, completedAt, timestamp, timestamp, id]
    );

    // Primeira conclusão de um filme vira uma visualização no histórico.
    if (
      completedAt &&
      status === 'COMPLETED' &&
      previous?.media_type === 'movie' &&
      previous.status !== 'COMPLETED'
    ) {
      await appendMovieWatchEntryTx(db, id, completedAt);
    }
  });
}

/**
 * Salva a avaliação pessoal (0.1–10.0) e as anotações gerais de um título.
 * Campos omitidos permanecem como estão; `null` limpa o valor.
 */
export async function updateMediaReview(
  db: SqlExecutor,
  mediaItemId: number,
  review: { userRating?: number | null; notes?: string | null }
): Promise<void> {
  const { userRating, notes } = review;
  if (userRating === undefined && notes === undefined) return;

  let normalizedRating: number | null | undefined;
  if (userRating === undefined) {
    normalizedRating = undefined;
  } else if (userRating === null) {
    normalizedRating = null;
  } else {
    if (!Number.isFinite(userRating) || userRating < 0.1 || userRating > 10) {
      throw new Error('A nota deve estar entre 0,1 e 10,0.');
    }
    normalizedRating = Math.round(userRating * 10) / 10;
  }

  const normalizedNotes =
    notes === undefined ? undefined : notes === null ? null : notes.trim() || null;

  const assignments: string[] = [];
  const params: (string | number | null)[] = [];
  if (normalizedRating !== undefined) {
    assignments.push('user_rating = ?');
    params.push(normalizedRating);
  }
  if (normalizedNotes !== undefined) {
    assignments.push('notes = ?');
    params.push(normalizedNotes);
  }

  assignments.push('updated_at = ?');
  params.push(nowIso());

  await db.runAsync(
    `UPDATE media_items SET ${assignments.join(', ')} WHERE id = ?`,
    [...params, mediaItemId]
  );
}

export async function setCompletedAt(
  db: SqlExecutor,
  id: number,
  completedAt: string | null
): Promise<void> {
  const timestamp = nowIso();
  await db.runAsync(
    `UPDATE media_items
        SET completed_at = ?,
            last_watched_at = CASE WHEN media_type = 'movie' THEN ? ELSE last_watched_at END,
            last_activity_at = ?,
            updated_at = ?
      WHERE id = ?`,
    [completedAt, completedAt, timestamp, timestamp, id]
  );
}

export async function deleteMediaItem(db: SqlExecutor, id: number): Promise<void> {
  await db.runAsync('DELETE FROM media_items WHERE id = ?', [id]);
}

/** Atualiza apenas o cache de provedores (Onde assistir) de um título. */
export async function updateMediaWatchProviders(
  db: SqlExecutor,
  mediaItemId: number,
  providers: WatchProviders | null
): Promise<void> {
  await db.runAsync(
    `UPDATE media_items
        SET watch_providers_json = ?,
            updated_at = ?
      WHERE id = ?`,
    [providers ? JSON.stringify(providers) : null, nowIso(), mediaItemId]
  );
}

/**
 * Atualiza os metadados de um filme vindos do TMDB.
 *
 * Usa `COALESCE` para nunca apagar dados já existentes quando a fonte não
 * trouxer um campo (por exemplo, nota IMDb indisponível no momento).
 */
export async function refreshMovieMetadata(
  db: SqlExecutor,
  mediaItemId: number,
  input: UpdateMediaMetadataInput
): Promise<void> {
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
            imdb_id = COALESCE(?, imdb_id),
            imdb_rating = COALESCE(?, imdb_rating),
            watch_providers_json = COALESCE(?, watch_providers_json),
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
      input.imdbId ?? null,
      input.imdbRating ?? null,
      input.watchProviders ? JSON.stringify(input.watchProviders) : null,
      timestamp,
      timestamp,
      mediaItemId,
    ]
  );
}

/** Campos de IMDb/provedores aceitos pela atualização parcial. */
export interface UpdateMediaImdbInput {
  imdbId?: string | null;
  imdbRating?: number | null;
  watchProviders?: WatchProviders | null;
}

/**
 * Atualiza apenas `imdb_id`, `imdb_rating` e o cache de provedores.
 *
 * Diferente de `refreshMovieMetadata`, não mexe em `metadata_updated_at` nem em
 * sinopse/gêneros: é o caminho do preenchimento silencioso de IMDb feito ao
 * abrir a tela de detalhes. `COALESCE` impede que um `null` apague dados já
 * salvos.
 */
export async function updateMediaImdbMetadata(
  db: SqlExecutor,
  mediaItemId: number,
  input: UpdateMediaImdbInput
): Promise<void> {
  await db.runAsync(
    `UPDATE media_items
        SET imdb_id = COALESCE(?, imdb_id),
            imdb_rating = COALESCE(?, imdb_rating),
            watch_providers_json = COALESCE(?, watch_providers_json),
            updated_at = ?
      WHERE id = ?`,
    [
      input.imdbId ?? null,
      input.imdbRating ?? null,
      input.watchProviders ? JSON.stringify(input.watchProviders) : null,
      nowIso(),
      mediaItemId,
    ]
  );
}

/** Título candidato à sincronização de notas do IMDb. */
export interface MediaImdbCandidate {
  id: number;
  mediaType: MediaType;
  title: string;
  tmdbId: number | null;
  imdbId: string | null;
}

/**
 * Lista os títulos sem nota IMDb que ainda podem ser consultados.
 *
 * Cadastros manuais sem `tmdb_id` e sem `imdb_id` ficam de fora: não há como
 * descobrir a nota deles.
 */
export async function listMediaMissingImdbRating(
  db: SqlExecutor
): Promise<MediaImdbCandidate[]> {
  const rows = await db.getAllAsync<{
    id: number;
    media_type: string;
    title: string;
    tmdb_id: number | null;
    imdb_id: string | null;
  }>(
    `SELECT id, media_type, title, tmdb_id, imdb_id
       FROM media_items
      WHERE imdb_rating IS NULL
        AND (tmdb_id IS NOT NULL OR imdb_id IS NOT NULL)
      ORDER BY title COLLATE NOCASE ASC`
  );

  return rows.map((row) => ({
    id: row.id,
    mediaType: row.media_type === 'series' ? 'series' : 'movie',
    title: row.title,
    tmdbId: row.tmdb_id,
    imdbId: row.imdb_id,
  }));
}

export async function getRecentlyAdded(
  db: SqlExecutor,
  limit = 12
): Promise<MediaItemWithProgress[]> {
  const rows = await db.getAllAsync<MediaProgressRow>(
    `${MEDIA_WITH_PROGRESS_SELECT} ORDER BY m.date_added DESC LIMIT ?`,
    [limit]
  );
  return rows.map(mapMediaWithProgressRow);
}

export async function getRecentlyWatched(
  db: SqlExecutor,
  limit = 12
): Promise<MediaItemWithProgress[]> {
  const rows = await db.getAllAsync<MediaProgressRow>(
    `${MEDIA_WITH_PROGRESS_SELECT}
      WHERE (m.media_type = 'movie' AND m.completed_at IS NOT NULL)
         OR (m.media_type = 'series' AND m.last_watched_at IS NOT NULL)
      ORDER BY COALESCE(m.completed_at, m.last_watched_at) DESC
      LIMIT ?`,
    [limit]
  );
  return rows.map(mapMediaWithProgressRow);
}

/**
 * Próximo episódio já exibido de cada série em andamento. Séries com todos os
 * episódios exibidos assistidos não aparecem nesta lista (estão "Em dia").
 *
 * Temporada 0 (especiais) nunca é escolhida: a lista considera apenas
 * episódios de temporadas regulares (`season_number > 0`), para não competir
 * com o fluxo principal da série.
 */
export async function getNextEpisodes(
  db: SqlExecutor,
  limit = 12,
  statuses: LibraryStatus[] = ['WATCHING']
): Promise<NextEpisodeInfo[]> {
  const statusPlaceholders = statuses.map(() => '?').join(', ');
  const rows = await db.getAllAsync<{
    media_item_id: number;
    media_type: string;
    title: string;
    poster_path: string | null;
    season_number: number;
    episode_number: number;
    episode_name: string | null;
    air_date: string | null;
    watched_episodes: number | null;
    total_episodes: number | null;
  }>(
    `WITH unwatched AS (
       SELECT e.id,
              e.episode_number,
              e.name,
              e.air_date,
              s.season_number,
              s.media_item_id,
              ROW_NUMBER() OVER (
                PARTITION BY s.media_item_id
                ORDER BY s.season_number ASC, e.episode_number ASC
              ) AS rn
         FROM episodes e
         JOIN seasons s ON s.id = e.season_id
         JOIN media_items m ON m.id = s.media_item_id
        WHERE e.watched = 0
          AND s.season_number > 0
          AND m.media_type = 'series'
          AND m.status IN (${statusPlaceholders})
          AND (e.air_date IS NULL OR substr(e.air_date, 1, 10) <= ?)
     )
     SELECT u.media_item_id,
            m.media_type,
            m.title,
            m.poster_path,
            u.season_number,
            u.episode_number,
            u.name AS episode_name,
            u.air_date,
            (SELECT COUNT(*)
               FROM episodes e2
               JOIN seasons s2 ON s2.id = e2.season_id
              WHERE s2.media_item_id = u.media_item_id
                AND s2.season_number > 0
                AND e2.watched = 1) AS watched_episodes,
            (SELECT COUNT(*)
               FROM episodes e3
               JOIN seasons s3 ON s3.id = e3.season_id
              WHERE s3.media_item_id = u.media_item_id
                AND s3.season_number > 0) AS total_episodes
       FROM unwatched u
       JOIN media_items m ON m.id = u.media_item_id
      WHERE u.rn = 1
      ORDER BY m.last_activity_at DESC
      LIMIT ?`,
    [...statuses, todayIsoDate(), limit]
  );

  return rows.map((row) => ({
    mediaItemId: row.media_item_id,
    mediaType: 'series',
    title: row.title,
    posterPath: row.poster_path,
    seasonNumber: row.season_number,
    episodeNumber: row.episode_number,
    episodeName: row.episode_name,
    airDate: row.air_date,
    watchedEpisodes: row.watched_episodes ?? 0,
    totalEpisodes: row.total_episodes ?? 0,
  }));
}

export async function getContinueWatching(
  db: SqlExecutor,
  limit = 8
): Promise<MediaItemWithProgress[]> {
  return listMediaWithProgress(db, {
    mediaTypes: ['series'],
    statuses: ['WATCHING'],
    sort: 'recent',
    limit,
  });
}

export async function getLibraryCounts(
  db: SqlExecutor
): Promise<{
  total: number;
  movies: number;
  series: number;
  byStatus: Record<LibraryStatus, number>;
}> {
  const rows = await db.getAllAsync<{ media_type: string; status: string; count: number }>(
    'SELECT media_type, status, COUNT(*) AS count FROM media_items GROUP BY media_type, status'
  );

  const byStatus: Record<LibraryStatus, number> = {
    PLANNED: 0,
    WATCHING: 0,
    COMPLETED: 0,
    PAUSED: 0,
    DROPPED: 0,
  };
  let movies = 0;
  let series = 0;

  for (const row of rows) {
    if (row.media_type === 'movie') movies += row.count;
    if (row.media_type === 'series') series += row.count;
    if (row.status in byStatus) {
      byStatus[row.status as LibraryStatus] += row.count;
    }
  }

  return { total: movies + series, movies, series, byStatus };
}

export async function touchMediaActivity(
  db: SqlExecutor,
  mediaId: number
): Promise<void> {
  await db.runAsync('UPDATE media_items SET last_activity_at = ?, updated_at = ? WHERE id = ?', [
    nowIso(),
    nowIso(),
    mediaId,
  ]);
}
