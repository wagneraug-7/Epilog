import { createMediaItem } from '@/database/repositories/mediaRepository';
import {
  getSeasonEpisodes,
  getSeasonsWithProgress,
  setEpisodeWatched,
} from '@/database/repositories/seriesRepository';
import { getLibraryStats } from '@/database/repositories/statsRepository';
import { startSeriesRewatch } from '@/database/repositories/rewatchRepository';
import { addWatchEntry } from '@/database/repositories/watchHistoryRepository';
import type { Episode, GeneratedSeason } from '@/types/models';
import { createMigratedDatabase } from './support/nodeDatabase';
import type { NodeTestDatabase } from './support/nodeDatabase';

const RUNTIME_SEASON: GeneratedSeason = {
  seasonNumber: 1,
  name: 'Temporada 1',
  episodes: [
    { episodeNumber: 1, name: 'Piloto', runtime: 40 },
    { episodeNumber: 2, name: 'Segundo', runtime: 45 },
    { episodeNumber: 3, name: 'Terceiro', runtime: null },
  ],
};

async function seasonEpisodes(
  db: NodeTestDatabase,
  mediaItemId: number
): Promise<Episode[]> {
  const [season] = await getSeasonsWithProgress(db, mediaItemId);
  return getSeasonEpisodes(db, season!.id);
}

describe('repositório de estatísticas', () => {
  let db: NodeTestDatabase;

  beforeEach(async () => {
    db = await createMigratedDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('retorna zeros para uma biblioteca vazia', async () => {
    const stats = await getLibraryStats(db);

    expect(stats).toEqual({
      totalTitles: 0,
      completedMovies: 0,
      watchedEpisodes: 0,
      totalMovieWatches: 0,
      totalEpisodeWatches: 0,
      totalWatchMinutes: 0,
      rewatchCycles: 0,
      byStatus: {
        PLANNED: 0,
        WATCHING: 0,
        COMPLETED: 0,
        PAUSED: 0,
        DROPPED: 0,
        REWATCHING: 0,
      },
    });
  });

  it('conta títulos, filmes concluídos e episódios assistidos', async () => {
    const movieId = await createMediaItem(db, {
      mediaType: 'movie',
      title: 'Matrix',
      runtime: 120,
    });
    await addWatchEntry(db, { mediaItemId: movieId });

    await createMediaItem(db, {
      mediaType: 'movie',
      title: 'Interestelar',
      runtime: 169,
      status: 'COMPLETED',
    });

    const seriesId = await createMediaItem(db, {
      mediaType: 'series',
      title: 'Breaking Bad',
      runtime: 50,
      status: 'WATCHING',
      seasons: [RUNTIME_SEASON],
    });
    const [first, second] = await seasonEpisodes(db, seriesId);
    await setEpisodeWatched(db, first!.id, true);
    await setEpisodeWatched(db, second!.id, true);

    const stats = await getLibraryStats(db);

    expect(stats.totalTitles).toBe(3);
    expect(stats.completedMovies).toBe(2);
    expect(stats.watchedEpisodes).toBe(2);
    expect(stats.totalMovieWatches).toBe(1);
    expect(stats.totalEpisodeWatches).toBe(2);
    expect(stats.totalWatchMinutes).toBe(120 + 40 + 45);
    expect(stats.byStatus).toEqual({
      PLANNED: 0,
      WATCHING: 1,
      COMPLETED: 2,
      PAUSED: 0,
      DROPPED: 0,
      REWATCHING: 0,
    });
  });

  it('multiplica o tempo assistido a cada rewatch', async () => {
    const movieId = await createMediaItem(db, {
      mediaType: 'movie',
      title: 'Filme com rewatch',
      runtime: 120,
    });
    await addWatchEntry(db, {
      mediaItemId: movieId,
      watchedAt: '2024-01-01T00:00:00.000Z',
    });
    await addWatchEntry(db, {
      mediaItemId: movieId,
      watchedAt: '2024-02-01T00:00:00.000Z',
    });

    const seriesId = await createMediaItem(db, {
      mediaType: 'series',
      title: 'Série com rewatch',
      runtime: 50,
      status: 'WATCHING',
      seasons: [RUNTIME_SEASON],
    });
    const [episode] = await seasonEpisodes(db, seriesId);
    await setEpisodeWatched(db, episode!.id, true, '2024-03-01T00:00:00.000Z');
    await addWatchEntry(db, {
      mediaItemId: seriesId,
      episodeId: episode!.id,
      watchedAt: '2024-04-01T00:00:00.000Z',
    });

    const stats = await getLibraryStats(db);

    expect(stats.watchedEpisodes).toBe(1);
    expect(stats.totalMovieWatches).toBe(2);
    expect(stats.totalEpisodeWatches).toBe(2);
    expect(stats.totalWatchMinutes).toBe(120 * 2 + 40 * 2);
  });

  it('usa o runtime médio da série e ignora durações ausentes', async () => {
    const seriesWithFallback = await createMediaItem(db, {
      mediaType: 'series',
      title: 'Série com fallback',
      runtime: 50,
      status: 'WATCHING',
      seasons: [
        {
          seasonNumber: 1,
          episodes: [{ episodeNumber: 1, name: 'Sem runtime próprio' }],
        },
      ],
    });
    const [fallbackEpisode] = await seasonEpisodes(db, seriesWithFallback);
    await setEpisodeWatched(db, fallbackEpisode!.id, true);

    const seriesWithoutRuntime = await createMediaItem(db, {
      mediaType: 'series',
      title: 'Série sem durações',
      runtime: null,
      status: 'WATCHING',
      seasons: [
        {
          seasonNumber: 1,
          episodes: [{ episodeNumber: 1, name: 'Sem nada' }],
        },
      ],
    });
    const [unknownEpisode] = await seasonEpisodes(db, seriesWithoutRuntime);
    await setEpisodeWatched(db, unknownEpisode!.id, true);

    const movieId = await createMediaItem(db, {
      mediaType: 'movie',
      title: 'Filme sem duração',
      runtime: null,
    });
    await addWatchEntry(db, { mediaItemId: movieId });

    const stats = await getLibraryStats(db);

    expect(stats.totalMovieWatches).toBe(1);
    expect(stats.totalEpisodeWatches).toBe(2);
    expect(stats.totalWatchMinutes).toBe(50);
    expect(Number.isFinite(stats.totalWatchMinutes)).toBe(true);
  });

  it('soma os ciclos de rewatch ao tempo e aos episódios assistidos', async () => {
    const seriesId = await createMediaItem(db, {
      mediaType: 'series',
      title: 'Série reassistida',
      runtime: 50,
      status: 'COMPLETED',
      seasons: [RUNTIME_SEASON],
    });

    await startSeriesRewatch(db, seriesId);
    const episodes = await seasonEpisodes(db, seriesId);
    for (const episode of episodes) {
      await setEpisodeWatched(db, episode.id, true);
    }

    const stats = await getLibraryStats(db);

    expect(stats.rewatchCycles).toBe(1);
    expect(stats.watchedEpisodes).toBe(3);
    expect(stats.totalEpisodeWatches).toBe(3);
    expect(stats.totalWatchMinutes).toBe(135);
  });

  it('agrupa a contagem de títulos por status', async () => {    await createMediaItem(db, {
      mediaType: 'movie',
      title: 'Planejado',
      status: 'PLANNED',
    });
    await createMediaItem(db, {
      mediaType: 'movie',
      title: 'Concluído',
      status: 'COMPLETED',
    });
    await createMediaItem(db, {
      mediaType: 'series',
      title: 'Assistindo',
      status: 'WATCHING',
    });
    await createMediaItem(db, {
      mediaType: 'movie',
      title: 'Pausado',
      status: 'PAUSED',
    });
    await createMediaItem(db, {
      mediaType: 'series',
      title: 'Abandonado',
      status: 'DROPPED',
    });

    const stats = await getLibraryStats(db);

    expect(stats.totalTitles).toBe(5);
    expect(stats.completedMovies).toBe(1);
    expect(stats.byStatus).toEqual({
      PLANNED: 1,
      WATCHING: 1,
      COMPLETED: 1,
      PAUSED: 1,
      DROPPED: 1,
      REWATCHING: 0,
    });
  });
});
