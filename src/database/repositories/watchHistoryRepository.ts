import type { SqlExecutor } from '../executor';
import type { WatchHistoryRow } from '../rows';
import { mapWatchHistoryRow, toMediaType } from '../rows';
import type { RecentWatchEvent, WatchHistoryEntry } from '@/types/models';
import { nowIso } from '@/utils/date';

export interface AddWatchEntryInput {
  mediaItemId: number;
  /** `null`/omitido para filmes; obrigatório para episódios. */
  episodeId?: number | null;
  /** Data da visualização. Padrão: agora. */
  watchedAt?: string;
}

interface MediaStateRow {
  id: number;
  media_type: string;
  status: string;
}

interface RecentWatchRow {
  id: number;
  media_item_id: number;
  media_type: string;
  title: string;
  poster_path: string | null;
  episode_id: number | null;
  season_id: number | null;
  season_number: number | null;
  episode_number: number | null;
  episode_name: string | null;
  watched_at: string;
}

async function getMediaState(
  db: SqlExecutor,
  mediaItemId: number
): Promise<MediaStateRow | null> {
  return db.getFirstAsync<MediaStateRow>(
    'SELECT id, media_type, status FROM media_items WHERE id = ?',
    [mediaItemId]
  );
}

/**
 * Sincroniza o estado do episódio a partir do histórico: `watched_at` passa a
 * ser a visualização mais recente e o episódio fica desmarcado quando não há
 * nenhuma entrada restante.
 */
async function syncEpisodeFromHistory(
  db: SqlExecutor,
  episodeId: number
): Promise<void> {
  const row = await db.getFirstAsync<{ latest: string | null }>(
    'SELECT MAX(watched_at) AS latest FROM watch_history WHERE episode_id = ?',
    [episodeId]
  );
  if (row?.latest) {
    await db.runAsync('UPDATE episodes SET watched = 1, watched_at = ? WHERE id = ?', [
      row.latest,
      episodeId,
    ]);
  } else {
    await db.runAsync('UPDATE episodes SET watched = 0, watched_at = NULL WHERE id = ?', [
      episodeId,
    ]);
  }
}

/**
 * Sincroniza `media_items.last_watched_at` a partir do estado real:
 * episódios assistidos para séries e histórico para filmes.
 *
 * `syncCompletedAt` também atualiza `completed_at` de filmes concluídos (usado
 * ao editar a data de uma visualização existente).
 */
async function syncMediaFromHistory(
  db: SqlExecutor,
  mediaItemId: number,
  options: { syncCompletedAt?: boolean } = {}
): Promise<void> {
  const media = await getMediaState(db, mediaItemId);
  if (!media) return;

  let latest: string | null;
  if (media.media_type === 'movie') {
    const row = await db.getFirstAsync<{ latest: string | null }>(
      'SELECT MAX(watched_at) AS latest FROM watch_history WHERE media_item_id = ?',
      [mediaItemId]
    );
    latest = row?.latest ?? null;
  } else {
    const row = await db.getFirstAsync<{ latest: string | null }>(
      `SELECT MAX(e.watched_at) AS latest
         FROM episodes e
         JOIN seasons s ON s.id = e.season_id
        WHERE s.media_item_id = ? AND e.watched = 1`,
      [mediaItemId]
    );
    latest = row?.latest ?? null;
  }

  const timestamp = nowIso();
  if (media.media_type === 'movie') {
    await db.runAsync(
      `UPDATE media_items
          SET last_watched_at = ?,
              completed_at = CASE
                WHEN ? = 1 AND status = 'COMPLETED' THEN ?
                ELSE completed_at
              END,
              last_activity_at = ?,
              updated_at = ?
        WHERE id = ?`,
      [
        latest,
        options.syncCompletedAt ? 1 : 0,
        latest,
        timestamp,
        timestamp,
        mediaItemId,
      ]
    );
  } else {
    await db.runAsync(
      `UPDATE media_items
          SET last_watched_at = ?,
              last_activity_at = ?,
              updated_at = ?
        WHERE id = ?`,
      [latest, timestamp, timestamp, mediaItemId]
    );
  }
}

/** Histórico de um título, do mais recente para o mais antigo. */
export async function getMediaWatchHistory(
  db: SqlExecutor,
  mediaItemId: number
): Promise<WatchHistoryEntry[]> {
  const rows = await db.getAllAsync<WatchHistoryRow>(
    `SELECT * FROM watch_history
      WHERE media_item_id = ?
      ORDER BY watched_at DESC, id DESC`,
    [mediaItemId]
  );
  return rows.map(mapWatchHistoryRow);
}

/** Histórico de um episódio, do mais recente para o mais antigo. */
export async function getEpisodeWatchHistory(
  db: SqlExecutor,
  episodeId: number
): Promise<WatchHistoryEntry[]> {
  const rows = await db.getAllAsync<WatchHistoryRow>(
    `SELECT * FROM watch_history
      WHERE episode_id = ?
      ORDER BY watched_at DESC, id DESC`,
    [episodeId]
  );
  return rows.map(mapWatchHistoryRow);
}

/**
 * Contagem de visualizações de filmes (rewatches incluídos), agrupada por
 * título. Episódios ficam de fora porque usam `episode_id`.
 */
export async function getMovieWatchCounts(
  db: SqlExecutor
): Promise<Map<number, number>> {
  const rows = await db.getAllAsync<{ media_item_id: number; count: number }>(
    `SELECT media_item_id, COUNT(*) AS count
       FROM watch_history
      WHERE episode_id IS NULL
      GROUP BY media_item_id`
  );
  return new Map(rows.map((row) => [row.media_item_id, row.count]));
}

/**
 * Timeline global de visualizações (filmes e episódios), já com título,
 * temporada e episódio para exibição.
 */
export async function getRecentWatchHistory(
  db: SqlExecutor,
  limit = 50
): Promise<RecentWatchEvent[]> {
  const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 50;
  const rows = await db.getAllAsync<RecentWatchRow>(
    `SELECT w.id,
            w.media_item_id,
            w.episode_id,
            w.watched_at,
            m.media_type,
            m.title,
            m.poster_path,
            s.id AS season_id,
            s.season_number,
            e.episode_number,
            e.name AS episode_name
       FROM watch_history w
       JOIN media_items m ON m.id = w.media_item_id
       LEFT JOIN episodes e ON e.id = w.episode_id
       LEFT JOIN seasons s ON s.id = e.season_id
      ORDER BY w.watched_at DESC, w.id DESC
      LIMIT ?`,
    [safeLimit]
  );

  return rows.map((row) => ({
    id: row.id,
    mediaItemId: row.media_item_id,
    mediaType: toMediaType(row.media_type),
    title: row.title,
    posterPath: row.poster_path,
    episodeId: row.episode_id,
    seasonId: row.season_id,
    seasonNumber: row.season_number,
    episodeNumber: row.episode_number,
    episodeName: row.episode_name,
    watchedAt: row.watched_at,
  }));
}

/**
 * Registra uma visualização (primeira vez ou rewatch) e mantém o estado do
 * título/episódio coerente com o histórico.
 */
export async function addWatchEntry(
  db: SqlExecutor,
  input: AddWatchEntryInput
): Promise<number> {
  return db.withTransactionAsync(async () => {
    const watchedAt = input.watchedAt ?? nowIso();
    const media = await getMediaState(db, input.mediaItemId);
    if (!media) throw new Error('Título não encontrado para registrar a visualização.');

    const episodeId = input.episodeId ?? null;
    if (episodeId !== null) {
      if (media.media_type !== 'series') {
        throw new Error('Somente séries possuem episódios.');
      }
      const episode = await db.getFirstAsync<{ media_item_id: number }>(
        `SELECT s.media_item_id
           FROM episodes e
           JOIN seasons s ON s.id = e.season_id
          WHERE e.id = ?`,
        [episodeId]
      );
      if (!episode || episode.media_item_id !== input.mediaItemId) {
        throw new Error('O episódio informado não pertence a este título.');
      }
    } else if (media.media_type !== 'movie') {
      throw new Error('Informe o episódio para registrar uma visualização de série.');
    }

    const result = await db.runAsync(
      `INSERT INTO watch_history (media_item_id, episode_id, watched_at, created_at)
       VALUES (?, ?, ?, ?)`,
      [input.mediaItemId, episodeId, watchedAt, nowIso()]
    );

    if (episodeId !== null) {
      await syncEpisodeFromHistory(db, episodeId);
      await syncMediaFromHistory(db, input.mediaItemId);
    } else {
      const timestamp = nowIso();
      // `last_watched_at` acompanha a visualização mais recente, mesmo quando a
      // nova entrada é retroativa. `completed_at` preserva a conclusão original.
      const row = await db.getFirstAsync<{ latest: string | null }>(
        'SELECT MAX(watched_at) AS latest FROM watch_history WHERE media_item_id = ?',
        [input.mediaItemId]
      );
      const latest = row?.latest ?? watchedAt;
      await db.runAsync(
        `UPDATE media_items
            SET status = 'COMPLETED',
                completed_at = COALESCE(completed_at, ?),
                last_watched_at = ?,
                last_activity_at = ?,
                updated_at = ?
          WHERE id = ?`,
        [watchedAt, latest, timestamp, timestamp, input.mediaItemId]
      );
    }

    return result.lastInsertRowId;
  });
}

/**
 * Altera a data de uma visualização existente e ressincroniza os campos
 * derivados (episódio e título) com a entrada mais recente restante.
 */
export async function updateWatchEntryDate(
  db: SqlExecutor,
  entryId: number,
  watchedAt: string
): Promise<void> {
  await db.withTransactionAsync(async () => {
    const entry = await db.getFirstAsync<WatchHistoryRow>(
      'SELECT * FROM watch_history WHERE id = ?',
      [entryId]
    );
    if (!entry) return;

    await db.runAsync('UPDATE watch_history SET watched_at = ? WHERE id = ?', [
      watchedAt,
      entryId,
    ]);

    if (entry.episode_id !== null) {
      await syncEpisodeFromHistory(db, entry.episode_id);
      await syncMediaFromHistory(db, entry.media_item_id);
    } else {
      await syncMediaFromHistory(db, entry.media_item_id, { syncCompletedAt: true });
    }
  });
}

/**
 * Remove uma visualização. Se era a última de um episódio, o episódio volta a
 * ser "não assistido"; caso contrário, `watched_at` passa a ser o máximo
 * restante. Para filmes, `completed_at`/`last_watched_at` são ressincronizados e
 * o título deixa de ser "concluído" quando não resta nenhuma visualização.
 */
export async function deleteWatchEntry(
  db: SqlExecutor,
  entryId: number
): Promise<void> {
  await db.withTransactionAsync(async () => {
    const entry = await db.getFirstAsync<WatchHistoryRow>(
      'SELECT * FROM watch_history WHERE id = ?',
      [entryId]
    );
    if (!entry) return;

    await db.runAsync('DELETE FROM watch_history WHERE id = ?', [entryId]);

    if (entry.episode_id !== null) {
      await syncEpisodeFromHistory(db, entry.episode_id);
      await syncMediaFromHistory(db, entry.media_item_id);
    } else {
      // Filmes: ao excluir a visualização mais recente, `completed_at` passa a
      // refletir a entrada restante (ou fica vazio quando não há nenhuma).
      await syncMediaFromHistory(db, entry.media_item_id, { syncCompletedAt: true });

      // Sem nenhuma visualização restante o filme deixa de ser "concluído".
      const remaining = await db.getFirstAsync<{ count: number }>(
        'SELECT COUNT(*) AS count FROM watch_history WHERE media_item_id = ?',
        [entry.media_item_id]
      );
      if ((remaining?.count ?? 0) === 0) {
        await db.runAsync(
          `UPDATE media_items
              SET status = CASE WHEN status = 'COMPLETED' THEN 'PLANNED' ELSE status END,
                  completed_at = NULL,
                  last_watched_at = NULL
            WHERE id = ?`,
          [entry.media_item_id]
        );
      }
    }
  });
}

/* -------------------------------------------------------------------------- *
 * Helpers transacionais usados pelos repositórios de séries e de filmes.
 * Nunca iniciam transações: devem ser chamados dentro de uma já existente.
 * -------------------------------------------------------------------------- */

/** Insere uma nova visualização de episódio (rewatch incluído). */
export async function appendEpisodeWatchEntryTx(
  db: SqlExecutor,
  episodeId: number,
  watchedAt: string
): Promise<void> {
  const row = await db.getFirstAsync<{ media_item_id: number }>(
    `SELECT s.media_item_id
       FROM episodes e
       JOIN seasons s ON s.id = e.season_id
      WHERE e.id = ?`,
    [episodeId]
  );
  if (!row) return;

  await db.runAsync(
    `INSERT INTO watch_history (media_item_id, episode_id, watched_at, created_at)
     VALUES (?, ?, ?, ?)`,
    [row.media_item_id, episodeId, watchedAt, nowIso()]
  );
  await syncEpisodeFromHistory(db, episodeId);
}

/** Insere uma visualização de filme (usado ao concluir o título). */
export async function appendMovieWatchEntryTx(
  db: SqlExecutor,
  mediaItemId: number,
  watchedAt: string
): Promise<void> {
  const media = await getMediaState(db, mediaItemId);
  if (!media || media.media_type !== 'movie') return;

  await db.runAsync(
    `INSERT INTO watch_history (media_item_id, episode_id, watched_at, created_at)
     VALUES (?, NULL, ?, ?)`,
    [mediaItemId, watchedAt, nowIso()]
  );
}

/**
 * Cria entradas retroativas para episódios já assistidos que ainda não têm
 * histórico (dados legados, importações ou marcação em massa).
 */
export async function ensureMediaEpisodeWatchHistoryTx(
  db: SqlExecutor,
  mediaItemId: number
): Promise<void> {
  const timestamp = nowIso();
  await db.runAsync(
    `INSERT INTO watch_history (media_item_id, episode_id, watched_at, created_at)
     SELECT s.media_item_id,
            e.id,
            COALESCE(e.watched_at, ?),
            ?
       FROM episodes e
       JOIN seasons s ON s.id = e.season_id
      WHERE s.media_item_id = ?
        AND e.watched = 1
        AND NOT EXISTS (
          SELECT 1 FROM watch_history w WHERE w.episode_id = e.id
        )`,
    [timestamp, timestamp, mediaItemId]
  );
}

/** Remove todo o histórico de um episódio (usado ao desmarcá-lo). */
export async function clearEpisodeWatchHistoryTx(
  db: SqlExecutor,
  episodeId: number
): Promise<void> {
  await db.runAsync('DELETE FROM watch_history WHERE episode_id = ?', [episodeId]);
}

/** Remove o histórico de todos os episódios de uma temporada. */
export async function clearSeasonWatchHistoryTx(
  db: SqlExecutor,
  seasonId: number
): Promise<void> {
  await db.runAsync(
    `DELETE FROM watch_history
      WHERE episode_id IN (SELECT id FROM episodes WHERE season_id = ?)`,
    [seasonId]
  );
}

/** Remove o histórico dos episódios anteriores ao alvo informado. */
export async function clearPreviousEpisodesWatchHistoryTx(
  db: SqlExecutor,
  mediaItemId: number,
  seasonNumber: number,
  episodeNumber: number
): Promise<void> {
  await db.runAsync(
    `DELETE FROM watch_history
      WHERE episode_id IN (
        SELECT e.id
          FROM episodes e
          JOIN seasons s ON s.id = e.season_id
         WHERE s.media_item_id = ?
           AND s.season_number > 0
           AND (
             s.season_number < ?
             OR (s.season_number = ? AND e.episode_number < ?)
           )
      )`,
    [mediaItemId, seasonNumber, seasonNumber, episodeNumber]
  );
}
