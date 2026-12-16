import { createMediaItem, getMediaItem } from '@/database/repositories/mediaRepository';
import {
  cancelSeriesRewatch,
  completeRewatchIfFinishedTx,
  decrementRewatchCount,
  getRewatchProgress,
  incrementRewatchCount,
  startSeriesRewatch,
} from '@/database/repositories/rewatchRepository';
import {
  getSeasonEpisodes,
  getSeasonsWithProgress,
  setEpisodeWatched,
  setSeasonWatched,
} from '@/database/repositories/seriesRepository';
import type { Episode, GeneratedSeason } from '@/types/models';
import { createMigratedDatabase } from './support/nodeDatabase';
import type { NodeTestDatabase } from './support/nodeDatabase';

const SEASON_ONE: GeneratedSeason = {
  seasonNumber: 1,
  name: 'Temporada 1',
  episodes: [
    { episodeNumber: 1, name: 'Piloto', runtime: 40 },
    { episodeNumber: 2, name: 'Segundo', runtime: 45 },
  ],
};

const SEASON_TWO: GeneratedSeason = {
  seasonNumber: 2,
  name: 'Temporada 2',
  episodes: [
    { episodeNumber: 1, name: 'Retorno', runtime: 42 },
    { episodeNumber: 2, name: 'Fim', runtime: 48 },
  ],
};

const SPECIALS: GeneratedSeason = {
  seasonNumber: 0,
  name: 'Especiais',
  episodes: [{ episodeNumber: 1, name: 'Bastidores', runtime: 20 }],
};

async function createSeries(
  db: NodeTestDatabase,
  status: 'WATCHING' | 'COMPLETED' = 'COMPLETED'
): Promise<number> {
  return createMediaItem(db, {
    mediaType: 'series',
    title: 'Breaking Bad',
    releaseYear: 2008,
    status,
    seasons: [SEASON_ONE, SEASON_TWO, SPECIALS],
  });
}

async function episodesOf(
  db: NodeTestDatabase,
  mediaItemId: number,
  seasonNumber?: number
): Promise<Episode[]> {
  const seasons = await getSeasonsWithProgress(db, mediaItemId);
  const target = seasons.filter((season) =>
    seasonNumber === undefined ? season.seasonNumber > 0 : season.seasonNumber === seasonNumber
  );
  const lists = await Promise.all(target.map((season) => getSeasonEpisodes(db, season.id)));
  return lists.flat();
}

async function markAllWatched(db: NodeTestDatabase, episodes: Episode[]): Promise<boolean> {
  let completed = false;
  for (const episode of episodes) {
    const result = await setEpisodeWatched(db, episode.id, true);
    completed = completed || result.rewatchCompleted;
  }
  return completed;
}

describe('repositório de rewatch', () => {
  let db: NodeTestDatabase;

  beforeEach(async () => {
    db = await createMigratedDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('inicia o rewatch desmarcando episódios regulares e preservando especiais', async () => {
    const seriesId = await createSeries(db);
    const regular = await episodesOf(db, seriesId);
    const specials = await episodesOf(db, seriesId, 0);

    for (const episode of [...regular, ...specials]) {
      await setEpisodeWatched(db, episode.id, true);
    }

    await startSeriesRewatch(db, seriesId);

    const item = await getMediaItem(db, seriesId);
    expect(item?.status).toBe('REWATCHING');
    expect(item?.rewatchCount).toBe(0);

    const afterRegular = await episodesOf(db, seriesId);
    expect(afterRegular.every((episode) => !episode.watched)).toBe(true);

    const afterSpecials = await episodesOf(db, seriesId, 0);
    expect(afterSpecials.every((episode) => episode.watched)).toBe(true);
  });

  it('conclui o ciclo ao marcar o último episódio e incrementa o contador', async () => {
    const seriesId = await createSeries(db);
    await startSeriesRewatch(db, seriesId);

    const episodes = await episodesOf(db, seriesId);
    expect(await markAllWatched(db, episodes.slice(0, -1))).toBe(false);

    const last = episodes[episodes.length - 1]!;
    const result = await setEpisodeWatched(db, last.id, true);
    expect(result.rewatchCompleted).toBe(true);

    const item = await getMediaItem(db, seriesId);
    expect(item?.status).toBe('COMPLETED');
    expect(item?.rewatchCount).toBe(1);
    expect(item?.completedAt).not.toBeNull();
  });

  it('não conclui o ciclo ao desmarcar episódios durante o rewatch', async () => {
    const seriesId = await createSeries(db);
    await startSeriesRewatch(db, seriesId);
    const [first] = await episodesOf(db, seriesId);

    const result = await setEpisodeWatched(db, first!.id, false);

    expect(result.rewatchCompleted).toBe(false);
    const item = await getMediaItem(db, seriesId);
    expect(item?.status).toBe('REWATCHING');
    expect(item?.rewatchCount).toBe(0);
  });

  it('conclui o ciclo ao marcar todas as temporadas via setSeasonWatched', async () => {
    const seriesId = await createSeries(db);
    await startSeriesRewatch(db, seriesId);

    const seasons = await getSeasonsWithProgress(db, seriesId);
    let completed = false;
    for (const season of seasons) {
      const result = await setSeasonWatched(db, season.id, true);
      completed = completed || result.rewatchCompleted;
    }

    expect(completed).toBe(true);
    const item = await getMediaItem(db, seriesId);
    expect(item?.status).toBe('COMPLETED');
    expect(item?.rewatchCount).toBe(1);
  });

  it('cancela o rewatch restaurando episódios sem incrementar o ciclo', async () => {
    const seriesId = await createSeries(db);
    await startSeriesRewatch(db, seriesId);

    const [first] = await episodesOf(db, seriesId);
    await setEpisodeWatched(db, first!.id, true);

    await cancelSeriesRewatch(db, seriesId);

    const item = await getMediaItem(db, seriesId);
    expect(item?.status).toBe('COMPLETED');
    expect(item?.rewatchCount).toBe(0);
    expect(item?.completedAt).not.toBeNull();

    const episodes = await episodesOf(db, seriesId);
    expect(episodes.every((episode) => episode.watched)).toBe(true);
  });

  it('expõe o progresso do ciclo e só conclui quando todos foram vistos', async () => {
    const seriesId = await createSeries(db);
    await startSeriesRewatch(db, seriesId);

    let progress = await getRewatchProgress(db, seriesId);
    expect(progress).toMatchObject({
      status: 'REWATCHING',
      rewatch_count: 0,
      total_episodes: 4,
      watched_episodes: 0,
    });

    const [first] = await episodesOf(db, seriesId);
    await setEpisodeWatched(db, first!.id, true);

    expect(await completeRewatchIfFinishedTx(db, seriesId)).toBe(false);

    progress = await getRewatchProgress(db, seriesId);
    expect(progress?.watched_episodes).toBe(1);
    expect((await getMediaItem(db, seriesId))?.status).toBe('REWATCHING');
  });

  it('decrementa o contador de ciclos sem ficar negativo', async () => {
    const seriesId = await createSeries(db);

    expect(await incrementRewatchCount(db, seriesId)).toBe(1);
    expect(await incrementRewatchCount(db, seriesId)).toBe(2);
    expect(await decrementRewatchCount(db, seriesId)).toBe(1);
    expect(await decrementRewatchCount(db, seriesId)).toBe(0);
    expect(await decrementRewatchCount(db, seriesId)).toBe(0);

    const item = await getMediaItem(db, seriesId);
    expect(item?.rewatchCount).toBe(0);
  });
});
