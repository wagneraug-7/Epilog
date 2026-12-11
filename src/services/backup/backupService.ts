import type { SqlExecutor } from '@/database/executor';
import type { EpisodeRow, MediaRow, SeasonRow, WatchHistoryRow } from '@/database/rows';
import { mapMediaRow } from '@/database/rows';
import { insertEpisode, insertSeason, syncTotalSeasons } from '@/database/repositories/seriesRepository';
import { normalizeTitle } from '@/utils/format';
import { nowIso } from '@/utils/date';
import type { GeneratedSeason, MediaItem } from '@/types/models';
import {
  BACKUP_APP,
  BACKUP_FORMAT,
  BACKUP_VERSION,
  BackupValidationError,
} from './types';
import type {
  BackupFile,
  BackupMedia,
  BackupSeason,
  BackupWatchEntry,
  ImportSummary,
} from './types';
import { validateBackup } from './validation';

function toBackupWatchEntry(row: WatchHistoryRow): BackupWatchEntry {
  return { watchedAt: row.watched_at, createdAt: row.created_at };
}

export async function exportBackup(
  db: SqlExecutor,
  appVersion: string
): Promise<BackupFile> {
  const [mediaRows, seasonRows, episodeRows, watchRows] = await Promise.all([
    db.getAllAsync<MediaRow>('SELECT * FROM media_items ORDER BY id ASC'),
    db.getAllAsync<SeasonRow>(
      'SELECT * FROM seasons ORDER BY media_item_id ASC, season_number ASC'
    ),
    db.getAllAsync<EpisodeRow>(
      `SELECT e.*, s.season_number
         FROM episodes e
         JOIN seasons s ON s.id = e.season_id
        ORDER BY s.media_item_id ASC, s.season_number ASC, e.episode_number ASC`
    ),
    db.getAllAsync<WatchHistoryRow>(
      'SELECT * FROM watch_history ORDER BY watched_at ASC, id ASC'
    ),
  ]);

  const watchByEpisode = new Map<number, BackupWatchEntry[]>();
  const watchByMovie = new Map<number, BackupWatchEntry[]>();
  for (const row of watchRows) {
    const entry = toBackupWatchEntry(row);
    if (row.episode_id !== null) {
      const list = watchByEpisode.get(row.episode_id) ?? [];
      list.push(entry);
      watchByEpisode.set(row.episode_id, list);
    } else {
      const list = watchByMovie.get(row.media_item_id) ?? [];
      list.push(entry);
      watchByMovie.set(row.media_item_id, list);
    }
  }

  const episodesBySeason = new Map<number, EpisodeRow[]>();
  for (const episode of episodeRows) {
    const list = episodesBySeason.get(episode.season_id) ?? [];
    list.push(episode);
    episodesBySeason.set(episode.season_id, list);
  }

  const seasonsByMedia = new Map<number, SeasonRow[]>();
  for (const season of seasonRows) {
    const list = seasonsByMedia.get(season.media_item_id) ?? [];
    list.push(season);
    seasonsByMedia.set(season.media_item_id, list);
  }

  const items: BackupMedia[] = mediaRows.map((row) => {
    const media = mapMediaRow(row);
    const seasons: BackupSeason[] = (seasonsByMedia.get(row.id) ?? []).map((season) => ({
      seasonNumber: season.season_number,
      tmdbId: season.tmdb_id,
      name: season.name,
      overview: season.overview,
      airDate: season.air_date,
      posterPath: season.poster_path,
      episodes: (episodesBySeason.get(season.id) ?? []).map((episode) => ({
        episodeNumber: episode.episode_number,
        tmdbId: episode.tmdb_id,
        name: episode.name,
        overview: episode.overview,
        airDate: episode.air_date,
        runtime: episode.runtime,
        stillPath: episode.still_path,
        userRating: episode.user_rating,
        notes: episode.notes,
        imdbRating: episode.imdb_rating,
        watched: episode.watched === 1,
        watchedAt: episode.watched_at,
        watchHistory: watchByEpisode.get(episode.id) ?? [],
      })),
    }));

    return {
      tmdbId: media.tmdbId,
      mediaType: media.mediaType,
      title: media.title,
      originalTitle: media.originalTitle,
      overview: media.overview,
      posterPath: media.posterPath,
      releaseYear: media.releaseYear,
      genres: media.genres,
      runtime: media.runtime,
      status: media.status,
      productionStatus: media.productionStatus,
      totalSeasons: media.totalSeasons,
      isManual: media.isManual,
      dateAdded: media.dateAdded,
      completedAt: media.completedAt,
      lastActivityAt: media.lastActivityAt,
      lastWatchedAt: media.lastWatchedAt,
      metadataUpdatedAt: media.metadataUpdatedAt,
      userRating: media.userRating,
      notes: media.notes,
      imdbId: media.imdbId,
      imdbRating: media.imdbRating,
      seasons: media.mediaType === 'series' ? seasons : [],
      watchHistory:
        media.mediaType === 'movie' ? (watchByMovie.get(row.id) ?? []) : undefined,
    };
  });

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    app: BACKUP_APP,
    appVersion,
    exportedAt: nowIso(),
    items,
  };
}

export function serializeBackup(backup: BackupFile): string {
  return JSON.stringify(backup, null, 2);
}

function normalizeForMatch(title: string): string {
  return normalizeTitle(title).toLocaleLowerCase('pt-BR');
}

async function findExistingItem(
  db: SqlExecutor,
  item: BackupMedia
): Promise<MediaItem | null> {
  if (item.tmdbId !== null) {
    const row = await db.getFirstAsync<MediaRow>(
      'SELECT * FROM media_items WHERE media_type = ? AND tmdb_id = ?',
      [item.mediaType, item.tmdbId]
    );
    if (row) return mapMediaRow(row);
  }

  const rows = await db.getAllAsync<MediaRow>(
    'SELECT * FROM media_items WHERE media_type = ?',
    [item.mediaType]
  );
  const target = normalizeForMatch(item.title);
  for (const row of rows) {
    const existing = mapMediaRow(row);
    if (normalizeForMatch(existing.title) !== target) continue;
    if (
      item.releaseYear === null ||
      existing.releaseYear === null ||
      item.releaseYear === existing.releaseYear
    ) {
      return existing;
    }
  }
  return null;
}

function toGeneratedSeason(season: BackupSeason): GeneratedSeason {
  return {
    seasonNumber: season.seasonNumber,
    tmdbId: season.tmdbId,
    name: season.name,
    overview: season.overview,
    airDate: season.airDate,
    posterPath: season.posterPath,
    episodes: season.episodes.map((episode) => ({
      episodeNumber: episode.episodeNumber,
      tmdbId: episode.tmdbId,
      name: episode.name,
      overview: episode.overview,
      airDate: episode.airDate,
      runtime: episode.runtime,
      stillPath: episode.stillPath,
      userRating: episode.userRating,
      notes: episode.notes,
      imdbRating: episode.imdbRating,
      watched: episode.watched,
      watchedAt: episode.watchedAt,
    })),
  };
}

/**
 * Insere uma visualização apenas se ainda não existir uma idêntica para o
 * mesmo filme/episódio. Torna a importação idempotente mesmo com rewatches.
 */
async function insertWatchEntryIfMissing(
  db: SqlExecutor,
  mediaItemId: number,
  episodeId: number | null,
  watchedAt: string,
  createdAt: string | null
): Promise<void> {
  const existing = await db.getFirstAsync<{ id: number }>(
    `SELECT id FROM watch_history
      WHERE media_item_id = ? AND episode_id IS ? AND watched_at = ?
      LIMIT 1`,
    [mediaItemId, episodeId, watchedAt]
  );
  if (existing) return;

  await db.runAsync(
    `INSERT INTO watch_history (media_item_id, episode_id, watched_at, created_at)
     VALUES (?, ?, ?, ?)`,
    [mediaItemId, episodeId, watchedAt, createdAt ?? nowIso()]
  );
}

/**
 * Restaura o histórico depois que o título e seus episódios já estão no banco.
 *
 * - Backup v3: usa as entradas de `watchHistory`, sem duplicar datas já
 *   existentes para o mesmo filme/episódio.
 * - Backup v1/v2: gera a visualização inicial a partir de `watchedAt`
 *   (episódios assistidos) ou `completedAt` (filme concluído).
 */
async function restoreWatchHistoryForMedia(
  db: SqlExecutor,
  mediaItemId: number,
  item: BackupMedia,
  legacyWithoutHistory: boolean
): Promise<void> {
  if (item.mediaType === 'movie') {
    if (legacyWithoutHistory) {
      if (item.status !== 'COMPLETED') return;
      const watchedAt = item.completedAt ?? item.lastWatchedAt ?? item.dateAdded;
      await insertWatchEntryIfMissing(db, mediaItemId, null, watchedAt, item.completedAt);
      return;
    }

    for (const entry of item.watchHistory ?? []) {
      await insertWatchEntryIfMissing(
        db,
        mediaItemId,
        null,
        entry.watchedAt,
        entry.createdAt ?? null
      );
    }
    return;
  }

  const rows = await db.getAllAsync<{
    id: number;
    season_number: number;
    episode_number: number;
    watched_at: string | null;
  }>(
    `SELECT e.id, s.season_number, e.episode_number, e.watched_at
       FROM episodes e
       JOIN seasons s ON s.id = e.season_id
      WHERE s.media_item_id = ?`,
    [mediaItemId]
  );

  const episodesByKey = new Map<string, { id: number; watchedAt: string | null }>();
  for (const row of rows) {
    episodesByKey.set(`${row.season_number}x${row.episode_number}`, {
      id: row.id,
      watchedAt: row.watched_at,
    });
  }

  for (const season of item.seasons) {
    for (const episode of season.episodes) {
      const stored = episodesByKey.get(
        `${season.seasonNumber}x${episode.episodeNumber}`
      );
      if (!stored) continue;

      if (legacyWithoutHistory) {
        if (!episode.watched) continue;
        const watchedAt =
          episode.watchedAt ??
          stored.watchedAt ??
          item.lastWatchedAt ??
          item.dateAdded;
        await insertWatchEntryIfMissing(db, mediaItemId, stored.id, watchedAt, null);
      } else {
        for (const entry of episode.watchHistory ?? []) {
          await insertWatchEntryIfMissing(
            db,
            mediaItemId,
            stored.id,
            entry.watchedAt,
            entry.createdAt ?? null
          );
        }
      }
    }
  }
}

async function insertBackupItem(db: SqlExecutor, item: BackupMedia): Promise<number> {
  const timestamp = nowIso();
  const completedAt = item.status === 'COMPLETED' ? (item.completedAt ?? timestamp) : null;
  const result = await db.runAsync(
    `INSERT INTO media_items
      (tmdb_id, media_type, title, original_title, overview, poster_path, release_year,
       genres, runtime, status, production_status, total_seasons, is_manual, date_added,
       completed_at, last_activity_at, last_watched_at, metadata_updated_at, created_at, updated_at,
       user_rating, notes, imdb_id, imdb_rating)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      item.tmdbId,
      item.mediaType,
      item.title,
      item.originalTitle,
      item.overview,
      item.posterPath,
      item.releaseYear,
      JSON.stringify(item.genres),
      item.runtime,
      item.status,
      item.productionStatus,
      item.totalSeasons,
      item.isManual ? 1 : 0,
      item.dateAdded,
      completedAt,
      item.lastActivityAt,
      item.mediaType === 'movie' ? (item.lastWatchedAt ?? completedAt) : item.lastWatchedAt,
      item.metadataUpdatedAt,
      timestamp,
      timestamp,
      item.userRating,
      item.notes,
      item.imdbId,
      item.imdbRating,
    ]
  );

  const mediaId = result.lastInsertRowId;
  for (const season of item.seasons) {
    await insertSeason(db, mediaId, toGeneratedSeason(season));
  }
  if (item.mediaType === 'series') {
    await syncTotalSeasons(db, mediaId);
  }
  return mediaId;
}

async function mergeBackupItem(
  db: SqlExecutor,
  existing: MediaItem,
  item: BackupMedia
): Promise<{ restoredEpisodes: number; restoredSeasons: number }> {
  const timestamp = nowIso();
  let restoredEpisodes = 0;
  let restoredSeasons = 0;

  await db.runAsync(
    `UPDATE media_items
        SET overview = COALESCE(overview, ?),
            poster_path = COALESCE(poster_path, ?),
            original_title = COALESCE(original_title, ?),
            release_year = COALESCE(release_year, ?),
            genres = CASE WHEN genres = '[]' OR genres IS NULL THEN ? ELSE genres END,
            runtime = COALESCE(runtime, ?),
            production_status = COALESCE(production_status, ?),
            metadata_updated_at = COALESCE(metadata_updated_at, ?),
            user_rating = COALESCE(user_rating, ?),
            notes = COALESCE(notes, ?),
            imdb_id = COALESCE(imdb_id, ?),
            imdb_rating = COALESCE(imdb_rating, ?),
            updated_at = ?
      WHERE id = ?`,
    [
      item.overview,
      item.posterPath,
      item.originalTitle,
      item.releaseYear,
      JSON.stringify(item.genres),
      item.runtime,
      item.productionStatus,
      item.metadataUpdatedAt,
      item.userRating,
      item.notes,
      item.imdbId,
      item.imdbRating,
      timestamp,
      existing.id,
    ]
  );

  if (existing.mediaType === 'movie') {
    if (
      existing.status === 'COMPLETED' &&
      !existing.completedAt &&
      item.completedAt
    ) {
      await db.runAsync(
        `UPDATE media_items
            SET completed_at = ?,
                last_watched_at = ?,
                last_activity_at = ?
          WHERE id = ?`,
        [item.completedAt, item.completedAt, timestamp, existing.id]
      );
    }
    return { restoredEpisodes, restoredSeasons };
  }

  for (const season of item.seasons) {
    const seasonRow = await db.getFirstAsync<SeasonRow>(
      'SELECT * FROM seasons WHERE media_item_id = ? AND season_number = ?',
      [existing.id, season.seasonNumber]
    );

    let seasonId: number;
    if (!seasonRow) {
      seasonId = await insertSeason(db, existing.id, toGeneratedSeason(season));
      restoredSeasons += 1;
      restoredEpisodes += season.episodes.filter((episode) => episode.watched).length;
      continue;
    }

    seasonId = seasonRow.id;
    for (const episode of season.episodes) {
      const existingEpisode = await db.getFirstAsync<{
        id: number;
        watched: number;
        watched_at: string | null;
        user_rating: number | null;
        notes: string | null;
        imdb_rating: number | null;
      }>(
        `SELECT id, watched, watched_at, user_rating, notes, imdb_rating
           FROM episodes
          WHERE season_id = ? AND episode_number = ?`,
        [seasonId, episode.episodeNumber]
      );

      if (!existingEpisode) {
        await insertEpisode(db, seasonId, {
          episodeNumber: episode.episodeNumber,
          tmdbId: episode.tmdbId,
          name: episode.name,
          overview: episode.overview,
          airDate: episode.airDate,
          runtime: episode.runtime,
          stillPath: episode.stillPath,
          userRating: episode.userRating,
          notes: episode.notes,
          imdbRating: episode.imdbRating,
          watched: episode.watched,
          watchedAt: episode.watchedAt,
        });
        if (episode.watched) restoredEpisodes += 1;
        continue;
      }

      // Nunca desmarca um episódio. Dados pessoais locais já preenchidos
      // prevalecem: o backup só completa campos que estão vazios no aparelho.
      const assignments: string[] = [];
      const params: (string | number | null)[] = [];

      if (episode.watched && existingEpisode.watched === 0) {
        assignments.push('watched = 1', 'watched_at = COALESCE(watched_at, ?, ?)');
        params.push(episode.watchedAt, timestamp);
        restoredEpisodes += 1;
      }
      if (episode.userRating !== null && existingEpisode.user_rating === null) {
        assignments.push('user_rating = ?');
        params.push(episode.userRating);
      }
      if (episode.notes !== null && existingEpisode.notes === null) {
        assignments.push('notes = ?');
        params.push(episode.notes);
      }
      if (episode.imdbRating !== null && existingEpisode.imdb_rating === null) {
        assignments.push('imdb_rating = ?');
        params.push(episode.imdbRating);
      }

      if (assignments.length > 0) {
        await db.runAsync(`UPDATE episodes SET ${assignments.join(', ')} WHERE id = ?`, [
          ...params,
          existingEpisode.id,
        ]);
      }
    }
  }

  await db.runAsync(
    `UPDATE seasons
        SET total_episodes = (SELECT COUNT(*) FROM episodes WHERE season_id = seasons.id)
      WHERE media_item_id = ?`,
    [existing.id]
  );

  await syncTotalSeasons(db, existing.id);

  await db.runAsync(
    `UPDATE media_items
        SET last_watched_at = (
              SELECT MAX(e.watched_at)
                FROM episodes e
                JOIN seasons s ON s.id = e.season_id
               WHERE s.media_item_id = media_items.id AND e.watched = 1
            )
      WHERE id = ?`,
    [existing.id]
  );

  return { restoredEpisodes, restoredSeasons };
}

/**
 * Importa um backup validado em uma única transação.
 *
 * - Títulos inexistentes são criados preservando datas e histórico.
 * - Títulos existentes são enriquecidos e têm episódios assistidos restaurados,
 *   sem nunca desmarcar episódios ou sobrescrever o status atual do usuário.
 * - Qualquer erro durante a importação desfaz tudo (rollback).
 */
export async function importBackup(
  db: SqlExecutor,
  backup: BackupFile
): Promise<ImportSummary> {
  if (
    backup.format !== BACKUP_FORMAT ||
    !Number.isInteger(backup.version) ||
    backup.version < 1 ||
    backup.version > BACKUP_VERSION
  ) {
    throw new BackupValidationError('Backup inválido para esta versão do Epilog.');
  }

  const legacyWithoutHistory = backup.version < 3;
  const summary: ImportSummary = {
    importedItems: 0,
    mergedItems: 0,
    restoredEpisodes: 0,
    restoredSeasons: 0,
    warnings: [],
  };

  await db.withTransactionAsync(async () => {
    for (const item of backup.items) {
      const existing = await findExistingItem(db, item);
      if (!existing) {
        const mediaId = await insertBackupItem(db, item);
        await restoreWatchHistoryForMedia(
          db,
          mediaId,
          item,
          legacyWithoutHistory
        );
        summary.importedItems += 1;
        continue;
      }

      const merged = await mergeBackupItem(db, existing, item);
      await restoreWatchHistoryForMedia(
        db,
        existing.id,
        item,
        legacyWithoutHistory
      );
      summary.mergedItems += 1;
      summary.restoredEpisodes += merged.restoredEpisodes;
      summary.restoredSeasons += merged.restoredSeasons;

      if (
        existing.mediaType === 'movie' &&
        existing.status !== item.status &&
        item.status === 'COMPLETED'
      ) {
        summary.warnings.push(
          `"${existing.title}" já existia com outro status e foi mantido como está.`
        );
      }
    }
  });

  return summary;
}

export async function importBackupFromJson(
  db: SqlExecutor,
  json: string
): Promise<ImportSummary> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new BackupValidationError('O arquivo selecionado não é um JSON válido.');
  }
  const backup = validateBackup(parsed);
  return importBackup(db, backup);
}
