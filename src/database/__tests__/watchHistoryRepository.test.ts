import {
  addWatchEntry,
  deleteWatchEntry,
  getEpisodeWatchHistory,
  getMediaWatchHistory,
  getMovieWatchCounts,
  getRecentWatchHistory,
  updateWatchEntryDate,
} from '@/database/repositories/watchHistoryRepository';
import {
  createMediaItem,
  getMediaItem,
  updateMediaStatus,
} from '@/database/repositories/mediaRepository';
import {
  getEpisodeById,
  getSeasonEpisodes,
  getSeasonsWithProgress,
  setEpisodeWatched,
  setSeasonWatched,
} from '@/database/repositories/seriesRepository';
import {
  getUserVersion,
  LATEST_DB_VERSION,
  MIGRATIONS,
  migrate,
} from '@/database/migrations';
import { createMigratedDatabase, createNodeDatabase } from './support/nodeDatabase';
import type { NodeTestDatabase } from './support/nodeDatabase';
import type { GeneratedSeason } from '@/types/models';

const SEASON: GeneratedSeason = {
  seasonNumber: 1,
  name: 'Temporada 1',
  episodes: [
    { episodeNumber: 1, name: 'Piloto' },
    { episodeNumber: 2, name: 'Segundo' },
    { episodeNumber: 3, name: 'Terceiro' },
  ],
};

async function createSeries(db: NodeTestDatabase): Promise<number> {
  return createMediaItem(db, {
    mediaType: 'series',
    title: 'Breaking Bad',
    status: 'WATCHING',
    seasons: [SEASON],
  });
}

async function createMovie(db: NodeTestDatabase, title = 'Cidade de Deus'): Promise<number> {
  return createMediaItem(db, {
    mediaType: 'movie',
    title,
    releaseYear: 2002,
    status: 'PLANNED',
  });
}

async function firstEpisode(
  db: NodeTestDatabase,
  mediaId: number
): Promise<{ id: number; seasonId: number }> {
  const [season] = await getSeasonsWithProgress(db, mediaId);
  const [episode] = await getSeasonEpisodes(db, season!.id);
  return { id: episode!.id, seasonId: season!.id };
}

describe('repositório de histórico de visualizações', () => {
  let db: NodeTestDatabase;

  beforeEach(async () => {
    db = await createMigratedDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('faz backfill de episódios assistidos e filmes concluídos na migração v3', async () => {
    const legacy = createNodeDatabase();
    try {
      await legacy.execAsync(MIGRATIONS[0]!.statements);
      await legacy.execAsync(MIGRATIONS[1]!.statements);
      await legacy.execAsync('PRAGMA user_version = 2');

      const added = '2020-01-01T00:00:00.000Z';
      const series = await legacy.runAsync(
        `INSERT INTO media_items
           (media_type, title, date_added, last_activity_at, last_watched_at, created_at, updated_at)
         VALUES ('series', 'Série legada', ?, ?, ?, ?, ?)`,
        [added, added, '2022-05-01T00:00:00.000Z', added, added]
      );
      const season = await legacy.runAsync(
        'INSERT INTO seasons (media_item_id, season_number) VALUES (?, 1)',
        [series.lastInsertRowId]
      );
      await legacy.runAsync(
        `INSERT INTO episodes (season_id, episode_number, watched, watched_at)
         VALUES (?, 1, 1, ?)`,
        [season.lastInsertRowId, '2021-03-01T00:00:00.000Z']
      );
      await legacy.runAsync(
        `INSERT INTO episodes (season_id, episode_number, watched, watched_at)
         VALUES (?, 2, 1, NULL)`,
        [season.lastInsertRowId]
      );
      await legacy.runAsync(
        `INSERT INTO episodes (season_id, episode_number, watched, watched_at)
         VALUES (?, 3, 0, NULL)`,
        [season.lastInsertRowId]
      );

      const movie = await legacy.runAsync(
        `INSERT INTO media_items
           (media_type, title, status, date_added, completed_at, last_activity_at, created_at, updated_at)
         VALUES ('movie', 'Filme legado', 'COMPLETED', ?, ?, ?, ?, ?)`,
        [added, '2023-07-01T00:00:00.000Z', added, added, added]
      );

      expect(await migrate(legacy)).toBe(6);
      expect(await getUserVersion(legacy)).toBe(6);

      const history = await legacy.getAllAsync<{
        media_item_id: number;
        episode_id: number | null;
        watched_at: string;
      }>(
        `SELECT media_item_id, episode_id, watched_at
           FROM watch_history
          ORDER BY watched_at ASC`
      );

      expect(history).toHaveLength(3);
      expect(
        history
          .filter((entry) => entry.episode_id !== null)
          .map((entry) => entry.watched_at)
      ).toEqual(['2021-03-01T00:00:00.000Z', '2022-05-01T00:00:00.000Z']);

      const movieEntry = history.find((entry) => entry.episode_id === null);
      expect(movieEntry).toMatchObject({
        media_item_id: movie.lastInsertRowId,
        watched_at: '2023-07-01T00:00:00.000Z',
      });
    } finally {
      legacy.close();
    }
  });

  it('registra a primeira visualização ao marcar um episódio', async () => {
    const mediaId = await createSeries(db);
    const episode = await firstEpisode(db, mediaId);

    await setEpisodeWatched(db, episode.id, true, '2024-01-10T20:00:00.000Z');

    const history = await getEpisodeWatchHistory(db, episode.id);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      mediaItemId: mediaId,
      episodeId: episode.id,
      watchedAt: '2024-01-10T20:00:00.000Z',
    });

    const media = await getMediaItem(db, mediaId);
    expect(media?.lastWatchedAt).toBe('2024-01-10T20:00:00.000Z');
  });

  it('registra a primeira conclusão de um filme', async () => {
    const movieId = await createMovie(db);

    await updateMediaStatus(db, movieId, 'COMPLETED', {
      completedAt: '2024-02-02T00:00:00.000Z',
    });

    const history = await getMediaWatchHistory(db, movieId);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      mediaItemId: movieId,
      episodeId: null,
      watchedAt: '2024-02-02T00:00:00.000Z',
    });

    const movie = await getMediaItem(db, movieId);
    expect(movie?.status).toBe('COMPLETED');
    expect(movie?.lastWatchedAt).toBe('2024-02-02T00:00:00.000Z');
  });

  it('acumula rewatches de episódio e usa a visualização mais recente', async () => {
    const mediaId = await createSeries(db);
    const episode = await firstEpisode(db, mediaId);

    await setEpisodeWatched(db, episode.id, true, '2024-01-01T00:00:00.000Z');
    await addWatchEntry(db, {
      mediaItemId: mediaId,
      episodeId: episode.id,
      watchedAt: '2024-03-01T00:00:00.000Z',
    });
    await addWatchEntry(db, {
      mediaItemId: mediaId,
      episodeId: episode.id,
      watchedAt: '2024-02-01T00:00:00.000Z',
    });

    const history = await getEpisodeWatchHistory(db, episode.id);
    expect(history.map((entry) => entry.watchedAt)).toEqual([
      '2024-03-01T00:00:00.000Z',
      '2024-02-01T00:00:00.000Z',
      '2024-01-01T00:00:00.000Z',
    ]);

    const storedEpisode = await getEpisodeById(db, episode.id);
    expect(storedEpisode?.watched).toBe(true);
    expect(storedEpisode?.watchedAt).toBe('2024-03-01T00:00:00.000Z');
    expect((await getMediaItem(db, mediaId))?.lastWatchedAt).toBe(
      '2024-03-01T00:00:00.000Z'
    );
  });

  it('conta visualizações de filmes por título, ignorando episódios', async () => {
    const firstMovie = await createMovie(db, 'Filme A');
    const secondMovie = await createMovie(db, 'Filme B');
    const seriesId = await createSeries(db);
    const episode = await firstEpisode(db, seriesId);

    await addWatchEntry(db, {
      mediaItemId: firstMovie,
      watchedAt: '2024-01-01T00:00:00.000Z',
    });
    await addWatchEntry(db, {
      mediaItemId: firstMovie,
      watchedAt: '2024-02-01T00:00:00.000Z',
    });
    await addWatchEntry(db, {
      mediaItemId: secondMovie,
      watchedAt: '2024-03-01T00:00:00.000Z',
    });
    await setEpisodeWatched(db, episode.id, true);

    const counts = await getMovieWatchCounts(db);
    expect(counts.get(firstMovie)).toBe(2);
    expect(counts.get(secondMovie)).toBe(1);
    expect(counts.has(seriesId)).toBe(false);
  });

  it('mantém o filme concluído ao registrar um rewatch', async () => {
    const movieId = await createMovie(db);

    await updateMediaStatus(db, movieId, 'COMPLETED', {
      completedAt: '2024-01-01T00:00:00.000Z',
    });
    await addWatchEntry(db, {
      mediaItemId: movieId,
      watchedAt: '2024-04-01T00:00:00.000Z',
    });

    const history = await getMediaWatchHistory(db, movieId);
    expect(history).toHaveLength(2);

    const movie = await getMediaItem(db, movieId);
    expect(movie?.status).toBe('COMPLETED');
    expect(movie?.lastWatchedAt).toBe('2024-04-01T00:00:00.000Z');
    // A conclusão original é preservada no rewatch.
    expect(movie?.completedAt).toBe('2024-01-01T00:00:00.000Z');
  });

  it('mantém a visualização mais recente ao registrar um rewatch retroativo', async () => {
    const movieId = await createMovie(db);

    await updateMediaStatus(db, movieId, 'COMPLETED', {
      completedAt: '2024-05-01T00:00:00.000Z',
    });
    await addWatchEntry(db, {
      mediaItemId: movieId,
      watchedAt: '2024-01-01T00:00:00.000Z',
    });

    const movie = await getMediaItem(db, movieId);
    expect(movie?.lastWatchedAt).toBe('2024-05-01T00:00:00.000Z');
    expect(movie?.completedAt).toBe('2024-05-01T00:00:00.000Z');
  });

  it('edita retroativamente a data e ressincroniza a visualização mais recente', async () => {
    const mediaId = await createSeries(db);
    const episode = await firstEpisode(db, mediaId);

    await setEpisodeWatched(db, episode.id, true, '2024-02-01T00:00:00.000Z');
    await addWatchEntry(db, {
      mediaItemId: mediaId,
      episodeId: episode.id,
      watchedAt: '2024-05-01T00:00:00.000Z',
    });

    const [latest] = await getEpisodeWatchHistory(db, episode.id);
    await updateWatchEntryDate(db, latest!.id, '2024-01-01T00:00:00.000Z');

    const history = await getEpisodeWatchHistory(db, episode.id);
    expect(history.map((entry) => entry.watchedAt)).toEqual([
      '2024-02-01T00:00:00.000Z',
      '2024-01-01T00:00:00.000Z',
    ]);
    expect((await getEpisodeById(db, episode.id))?.watchedAt).toBe(
      '2024-02-01T00:00:00.000Z'
    );
    expect((await getMediaItem(db, mediaId))?.lastWatchedAt).toBe(
      '2024-02-01T00:00:00.000Z'
    );
  });

  it('ressincroniza last_watched_at e completed_at do filme ao editar a data', async () => {
    const movieId = await createMovie(db);

    await updateMediaStatus(db, movieId, 'COMPLETED', {
      completedAt: '2024-02-01T00:00:00.000Z',
    });
    await addWatchEntry(db, {
      mediaItemId: movieId,
      watchedAt: '2024-05-01T00:00:00.000Z',
    });

    const [latest] = await getMediaWatchHistory(db, movieId);
    await updateWatchEntryDate(db, latest!.id, '2024-01-01T00:00:00.000Z');

    const movie = await getMediaItem(db, movieId);
    expect(movie?.lastWatchedAt).toBe('2024-02-01T00:00:00.000Z');
    expect(movie?.completedAt).toBe('2024-02-01T00:00:00.000Z');
  });

  it('ressincroniza last_watched_at e completed_at do filme ao excluir a visualização', async () => {
    const movieId = await createMovie(db);

    await updateMediaStatus(db, movieId, 'COMPLETED', {
      completedAt: '2024-02-01T00:00:00.000Z',
    });
    await addWatchEntry(db, {
      mediaItemId: movieId,
      watchedAt: '2024-05-01T00:00:00.000Z',
    });

    const [latest] = await getMediaWatchHistory(db, movieId);
    await deleteWatchEntry(db, latest!.id);

    const movie = await getMediaItem(db, movieId);
    expect(movie?.lastWatchedAt).toBe('2024-02-01T00:00:00.000Z');
    expect(movie?.completedAt).toBe('2024-02-01T00:00:00.000Z');
  });

  it('limpa last_watched_at e completed_at ao excluir a única visualização do filme', async () => {
    const movieId = await createMovie(db);

    await updateMediaStatus(db, movieId, 'COMPLETED', {
      completedAt: '2024-02-01T00:00:00.000Z',
    });

    const [entry] = await getMediaWatchHistory(db, movieId);
    await deleteWatchEntry(db, entry!.id);

    expect(await getMediaWatchHistory(db, movieId)).toHaveLength(0);
    const movie = await getMediaItem(db, movieId);
    expect(movie?.lastWatchedAt).toBeNull();
    expect(movie?.completedAt).toBeNull();
    expect(movie?.status).toBe('PLANNED');
  });

  it('desmarca o episódio ao excluir sua última visualização', async () => {
    const mediaId = await createSeries(db);
    const episode = await firstEpisode(db, mediaId);

    await setEpisodeWatched(db, episode.id, true, '2024-01-01T00:00:00.000Z');
    const [entry] = await getEpisodeWatchHistory(db, episode.id);

    await deleteWatchEntry(db, entry!.id);

    expect(await getEpisodeWatchHistory(db, episode.id)).toHaveLength(0);
    const storedEpisode = await getEpisodeById(db, episode.id);
    expect(storedEpisode?.watched).toBe(false);
    expect(storedEpisode?.watchedAt).toBeNull();
    expect((await getMediaItem(db, mediaId))?.lastWatchedAt).toBeNull();
  });

  it('mantém o episódio assistido ao excluir apenas um rewatch', async () => {
    const mediaId = await createSeries(db);
    const episode = await firstEpisode(db, mediaId);

    await setEpisodeWatched(db, episode.id, true, '2024-01-01T00:00:00.000Z');
    await addWatchEntry(db, {
      mediaItemId: mediaId,
      episodeId: episode.id,
      watchedAt: '2024-06-01T00:00:00.000Z',
    });

    const [latest] = await getEpisodeWatchHistory(db, episode.id);
    await deleteWatchEntry(db, latest!.id);

    const storedEpisode = await getEpisodeById(db, episode.id);
    expect(storedEpisode?.watched).toBe(true);
    expect(storedEpisode?.watchedAt).toBe('2024-01-01T00:00:00.000Z');
    expect((await getMediaItem(db, mediaId))?.lastWatchedAt).toBe(
      '2024-01-01T00:00:00.000Z'
    );
  });

  it('marca a temporada inteira no histórico e limpa ao desmarcar', async () => {
    const mediaId = await createSeries(db);
    const [season] = await getSeasonsWithProgress(db, mediaId);

    await setSeasonWatched(db, season!.id, true, '2024-03-01T00:00:00.000Z');

    const history = await getMediaWatchHistory(db, mediaId);
    expect(history).toHaveLength(3);
    expect(history.every((entry) => entry.watchedAt === '2024-03-01T00:00:00.000Z')).toBe(
      true
    );

    await setSeasonWatched(db, season!.id, false);

    expect(await getMediaWatchHistory(db, mediaId)).toHaveLength(0);
    expect(
      (await getSeasonEpisodes(db, season!.id)).every((episode) => !episode.watched)
    ).toBe(true);
  });

  it('lista a timeline global com título, temporada e episódio', async () => {
    const mediaId = await createSeries(db);
    const movieId = await createMovie(db);
    const episode = await firstEpisode(db, mediaId);

    await setEpisodeWatched(db, episode.id, true, '2024-01-01T00:00:00.000Z');
    await updateMediaStatus(db, movieId, 'COMPLETED', {
      completedAt: '2024-02-01T00:00:00.000Z',
    });

    const recent = await getRecentWatchHistory(db);
    expect(recent).toHaveLength(2);
    expect(recent[0]).toMatchObject({
      mediaItemId: movieId,
      mediaType: 'movie',
      title: 'Cidade de Deus',
      episodeId: null,
      seasonNumber: null,
      episodeNumber: null,
    });
    expect(recent[1]).toMatchObject({
      mediaItemId: mediaId,
      mediaType: 'series',
      title: 'Breaking Bad',
      episodeId: episode.id,
      seasonId: episode.seasonId,
      seasonNumber: 1,
      episodeNumber: 1,
      episodeName: 'Piloto',
      watchedAt: '2024-01-01T00:00:00.000Z',
    });

    expect(await getRecentWatchHistory(db, 1)).toHaveLength(1);
  });

  it('rejeita visualização de episódio que não pertence ao título', async () => {
    const firstSeries = await createSeries(db);
    const secondSeries = await createMediaItem(db, {
      mediaType: 'series',
      title: 'Outra série',
      status: 'WATCHING',
      seasons: [SEASON],
    });
    const episode = await firstEpisode(db, firstSeries);
    expect(secondSeries).toBeGreaterThan(0);

    await expect(
      addWatchEntry(db, {
        mediaItemId: secondSeries,
        episodeId: episode.id,
        watchedAt: '2024-01-01T00:00:00.000Z',
      })
    ).rejects.toThrow(/não pertence/i);
  });

  it('mantém LATEST_DB_VERSION em 6', () => {
    expect(LATEST_DB_VERSION).toBe(6);
  });
});
